import { post } from './api.ts';

async function send(project: string, to: 'references' | 'analysis', name: string, body: Blob) {
  const response = await fetch(`/p/${project}/api/upload?to=${to}&name=${encodeURIComponent(name)}`, { method: 'POST', body });
  if (!response.ok) throw new Error((await response.json()).error ?? 'upload failed');
}

export interface Posting { platforms: string[]; closing: boolean }
export const isVideo = (f: File) => /^video\//.test(f.type) || /\.(mp4|mov|webm|m4v|mkv)$/i.test(f.name);

/** A video to remake: measured here in the browser, nothing leaves this computer. Resolves to the new project's name. */
export async function remakeVideo(file: File, topic: string, posting: Posting, stage: (text: string, share: number) => void, wanted = ''): Promise<string> {
  stage('Finding the cuts', 0);
  const { analyzeVideo } = await import('../editor/analyze.ts');
  const sheets: [string, Blob][] = [];
  const measured = await analyzeVideo('reference.mp4', (share) => stage(share < 0.6 ? 'Finding the cuts' : 'Sampling frames and colours', share), file,
    async (path, body) => { if (typeof body !== 'string') sheets.push([path.split('/').pop()!, body]); });
  stage('Building your project', 1);
  const { name } = await post<{ name: string }>('/api/projects', { action: 'remake', topic, name: wanted, source: file.name, measured, ...posting });
  await send(name, 'references', `reference.${/\.(mp4|mov|webm|m4v|mkv)$/i.exec(file.name)?.[1].toLowerCase() ?? 'mp4'}`, file);
  for (const [sheet, blob] of sheets) await send(name, 'analysis', sheet, blob);
  // The reference's own sound becomes the project's soundtrack.
  await post('/api/projects', { action: 'remake-finish', name }).catch(() => {});
  return name;
}


export interface Footage { talk: File[]; support: { file: File; shows: string }[]; music?: File }

/** Makes a project from everything chosen: talking clips in order, supporting files and music. */
export async function cutVideo(footage: Footage, brief: string, posting: Posting, stage: (text: string, share: number) => void, style = ''): Promise<string> {
  let name = '';
  const files = [...footage.talk, ...footage.support.map((s) => s.file), ...(footage.music ? [footage.music] : [])];
  let sent = 0;
  const send = async (file: File) => {
    stage(`Copying file ${++sent} of ${files.length}`, (sent / files.length) * 0.4);
    const response = await fetch(`/p/${name}/api/upload?to=assets&name=${encodeURIComponent(file.name)}`, { method: 'POST', body: file });
    const data = await response.json();
    if (!response.ok) throw new Error(`${file.name}: ${data.error}`);
    return data.src as string;
  };
  try {
    ({ name } = await post<{ name: string }>('/api/projects', { action: 'take', hook: '', source: footage.talk[0].name }));
    const clips: string[] = [], support: { src: string; shows: string }[] = [];
    for (const file of footage.talk) clips.push(await send(file));
    for (const s of footage.support) support.push({ src: await send(s.file), shows: s.shows });
    const music = footage.music ? await send(footage.music) : '';
    stage('Listening, cutting and adding captions', 0.6);
    await post('/api/projects', { action: 'autocut', name, clips, support, music, hook: '', brief, style, ...posting });
    return name;
  } catch (error) {
    // Nothing was edited, so the empty project goes straight back out.
    if (name) await post('/api/projects', { action: 'delete', name }).catch(() => {});
    throw error;
  }
}

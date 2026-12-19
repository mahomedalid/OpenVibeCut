import { Select } from './Select.tsx';
import { useEffect, useRef, useState } from 'react';
import type { useStyles } from './CloneStyle.tsx';
import { slugOf } from './format.ts';
import { Icon } from './icons.tsx';
import { isVideo, remakeVideo } from './Remake.tsx';
import { StyleThumb } from './StyleShow.tsx';
import { PROMPT_LIMIT } from '../core/limits.ts';

interface Props { taken: string[]; cloned: ReturnType<typeof useStyles>; style: string; onStyle(id: string): void; onStyles(): void; fail(message: string): void }

/** Making a video belongs to the homepage server, so these never take an open project's address in front. */
async function post<T = unknown>(path: string, body: unknown): Promise<T> {
  const response = await fetch(path, { method: 'POST', body: JSON.stringify(body) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? response.statusText);
  return data as T;
}

const FORMATS = [['9:16', 'Reels'], ['4:5', 'Feed'], ['1:1', 'Square'], ['16:9', 'YouTube']] as const;
const TRY = ['Cut the dead air and caption it', 'Hook first, under 30 seconds', 'Show proof for every number'];
interface Picked { file: File; url: string; video: boolean }

/** A few choices side by side, so nothing hides in a menu. */
function Chips({ label, value, onChange, options }: { label: string; value: string; onChange(v: string): void; options: [string, string][] }) {
  return <div className="chips" role="radiogroup" aria-label={label}>
    <span className="chips__label">{label}</span>
    <div>{options.map(([v, text]) => <button type="button" key={v} role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{text}</button>)}</div>
  </div>;
}

/** One box takes the clips, the words and the style. Everything in it is optional: empty, it makes a blank video. */
export function Create({ taken, cloned, style, onStyle, onStyles, fail }: Props) {
  const [motion, setMotion] = useState(false);
  // Clip a long video: a link, and what the person would like back. Every wish is optional.
  const [clipping, setClipping] = useState(false);
  const [clipLink, setClipLink] = useState('');
  const [clipCount, setClipCount] = useState('');
  const [clipLength, setClipLength] = useState('');
  const [productUrl, setProductUrl] = useState('');
  const [film, setFilm] = useState('Clone a video');
  const [duration, setDuration] = useState('30');
  const [name, setName] = useState('');
  const [ask, setAsk] = useState('');
  const [files, setFiles] = useState<Picked[]>([]);
  const [ratio, setRatio] = useState<string>('9:16');
  const [busy, setBusy] = useState('');
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const askInput = useRef<HTMLTextAreaElement>(null);
  const everyone = [...cloned.styles.filter((s) => s.status === 'ready'), ...cloned.presets];
  const all = everyone.filter((s) => s.kind !== 'motion'), motionStyles = everyone.filter((s) => s.kind === 'motion');
  const [motionStyle, setMotionStyle] = useState('');
  // A motion style picked on the Styles page opens the motion workflow with it chosen.
  useEffect(() => { if (motionStyles.some((s) => s.id === style)) { setMotion(true); setMotionStyle(style); } }, [style, motionStyles.length]);
  const chosen = all.find((s) => s.id === style);
  // A clone takes its length, shape and scenes from the video being copied.
  const clone = motion && film === 'Clone a video';
  const source = files.find((f) => f.video);
  const link = URL.parse(clipLink.trim());
  const linkOk = !!link && link.protocol === 'https:' && !link.username && !link.password;
  const short = clipping ? !linkOk : clone ? !source : motion && !productUrl.trim() && !ask.trim();
  let n = 1;
  while (taken.includes(`untitled-${n}`)) n++;

  const add = (list: FileList | null) => {
    const wanted = [...(list ?? [])].filter((f) => isVideo(f) || /^(image|audio)\//.test(f.type) || (motion && /\.(pdf|txt|md|csv|json|woff2?|otf|ttf)$/i.test(f.name)));
    if (list?.length && !wanted.length) return fail(motion ? 'Add media, fonts, or product documents.' : 'Add video, image or audio files.');
    setFiles((now) => [...now, ...wanted.map((file) => ({ file, url: URL.createObjectURL(file), video: isVideo(file) }))]);
  };
  const drop = (at: number) => setFiles((now) => now.filter((f, i) => { if (i === at) URL.revokeObjectURL(f.url); return i !== at; }));

  async function go() {
    if (busy || short) return;
    if (motion && !clone && productUrl.trim()) {
      const link = URL.parse(productUrl.trim());
      if (!link || !['https:', 'http:'].includes(link.protocol) || link.username || link.password) {
        fail('Enter a valid HTTP or HTTPS product link.');
        return;
      }
    }
    let made = '';
    if (clipping) {
      try {
        setBusy('Starting');
        const [least, most] = clipLength ? clipLength.split('-').map(Number) : [undefined, undefined];
        made = (await post<{ name: string }>('/api/projects', { action: 'clip', url: clipLink.trim(), clips: clipCount ? Number(clipCount) : undefined, least, most, brief: ask, name: name.replace(/-+$/, '') })).name;
        location.href = `/p/${made}/#agent`;
      } catch (error) { setBusy(''); fail((error as Error).message); }
      return;
    }
    try {
      setBusy('Creating');
      made = clone
        ? await remakeVideo(source!.file, ask, { platforms: [], closing: false }, (text) => setBusy(text), name.replace(/-+$/, ''))
        : (await post<{ name: string }>('/api/projects', { action: 'blank', ratio, style: motion ? (clone ? '' : motionStyle) : chosen?.id ?? '', name: name.replace(/-+$/, '') })).name;
      for (const [i, f] of files.filter((x) => !clone || x !== source).entries()) {
        setBusy(`Adding file ${i + 1} of ${files.length}`);
        const destination = motion && /\.(pdf|txt|md|csv|json|woff2?|otf|ttf)$/i.test(f.file.name) ? 'references' : 'assets';
        const response = await fetch(`/p/${made}/api/upload?to=${destination}&name=${encodeURIComponent(f.file.name)}`, { method: 'POST', body: f.file });
        if (!response.ok) throw new Error((await response.json()).error);
      }
      // With a clip there is something to edit now; with only words, they wait for the clips.
      if (clone) { location.href = `/p/${made}/#agent`; return; }
      if (motion) await post(`/p/${made}/api/motion`, { url: productUrl, format: film, duration, brief: ask });
      else if (ask.trim() && files.some((f) => f.video)) await post(`/p/${made}/api/edit`, { passes: [], brief: ask });
      else if (ask.trim()) await post(`/p/${made}/api/ask`, { message: ask, at: 0 });
      location.href = `/p/${made}/`;
    } catch (error) { setBusy(''); fail(`${(error as Error).message}${made ? `. The video was made as ${made}: open it below.` : ''}`); }
  }

  return (
    <section className="start">
      <header className="start__head"><div><h1>Create a video</h1><p>Add footage or start with an idea. Your agent can take it from there.</p></div>
      <div className="create-mode" role="group" aria-label="Production workflow">
        <button type="button" aria-pressed={!motion && !clipping} disabled={!!busy} onClick={() => { setMotion(false); setClipping(false); }}><Icon name="cut" />Edit footage</button>
        <button type="button" aria-pressed={motion && !clipping} disabled={!!busy} onClick={() => { setMotion(true); setClipping(false); }}><Icon name="sparkles" />Motion graphics</button>
        <button type="button" aria-pressed={clipping} disabled={!!busy} onClick={() => { setMotion(false); setClipping(true); }}><Icon name="video" />Clipping</button>
      </div></header>
      <form className={`composer${over ? ' over' : ''}${clipping ? ' solo' : ''}`} onSubmit={(e) => { e.preventDefault(); void go(); }}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }}
        onDrop={(e) => { e.preventDefault(); setOver(false); add(e.dataTransfer.files); }}>
        <div className="composer__main">
        <label className="composer__label" htmlFor="video-name">Video name</label>
        <input id="video-name" className="video-name" aria-label="Video name" placeholder={`untitled-${n}`} maxLength={40} autoComplete="off" spellCheck={false} value={name} onChange={(e) => setName(slugOf(e.target.value))} />
        {clipping && <div className="clip-intake">
          <p>Paste a podcast, interview or talk. Your agent finds the best moments and makes a vertical video of each, without downloading the whole thing, and tells you how well the video fits your wishes before it starts.</p>
          <div className={`clip-link${clipLink.trim() && !linkOk ? ' bad' : ''}${linkOk ? ' good' : ''}`}>
            <Icon name={linkOk ? 'check' : 'link'} />
            <input id="clip-link" type="url" aria-label="Video link" maxLength={2048} autoComplete="off" spellCheck={false} value={clipLink} onChange={(e) => setClipLink(e.target.value)} placeholder="Paste a video link" />
            {linkOk ? <span className="clip-link__host">{link!.hostname.replace(/^www\./, '')}</span>
              : <button type="button" onClick={() => { void navigator.clipboard?.readText().then((t) => setClipLink(t.trim()), () => fail('Paste with Ctrl or Cmd V instead.')); }}>Paste</button>}
          </div>
          {clipLink.trim() && !linkOk && <small className="clip-hint">Use the full link, starting with https://</small>}
          <Chips label="How many clips" value={clipCount} onChange={setClipCount} options={[['', 'Auto'], ['3', '3'], ['5', '5'], ['8', '8'], ['10', '10'], ['15', '15']]} />
          <Chips label="Length of each" value={clipLength} onChange={setClipLength} options={[['', 'Auto'], ['15-30', '15–30 s'], ['30-60', '30–60 s'], ['60-90', '60–90 s']]} />
          <small className="clip-hint">Auto lets your agent decide. These are wishes: if the video cannot give them, your agent says so and suggests what it can.</small>
        </div>}
        {motion && <div className="motion-intake">
          <p>{clone ? 'Your agent rebuilds every scene of the video you add, frame by frame. It asks you first, and puts a mockup only where the video needs a picture you have not given.' : 'Your connected agent researches the product, writes the script, and builds an editable first cut.'}</p>
          {!clone && <><label htmlFor="product-url">Product link <small>Optional with assets or a brief</small></label>
          <input id="product-url" type="url" maxLength={2048} value={productUrl} onChange={(event) => setProductUrl(event.target.value)} placeholder="https://your-product.com" /></>}
          <div className="motion-intake__options">
            <Select id="motion-type" label="Video type" value={film} onChange={setFilm} options={['Clone a video', 'Launch film', 'Ad', 'Explainer', 'Custom'].map((value) => ({ value, label: value }))} />
            {!clone && <Select id="motion-duration" label="Duration" value={duration} onChange={setDuration} options={['15', '30', '45', '60'].map((value) => ({ value, label: `${value} seconds` }))} />}
          </div>
        </div>}
        <label className="composer__label composer__brief-label" htmlFor="video-ask">{clipping ? 'Anything to focus on or avoid?' : clone ? 'What should the clone be about?' : 'What should your agent make?'}</label>
        <textarea ref={askInput} id="video-ask" aria-label="Tell your agent" rows={2} maxLength={PROMPT_LIMIT} placeholder={clipping ? "A topic, a speaker, a mood. Optional." : clone ? "Your product, brand and the words to use. Optional." : motion ? "Audience, key feature, tone, or call to action…" : "Describe the edit, pacing, captions or story you want…"} value={ask} onChange={(e) => setAsk(e.target.value)} />
        <div className="home-starters" role="group" aria-label="Brief suggestions">
          {(clipping ? ["Only the funniest moments", "Practical advice people can use", "Skip the sponsor reads"] : motion ? ["Show the product in action", "Lead with the customer problem", "End with a clear call to action"] : TRY).map((prompt) => <button type="button" key={prompt} onClick={() => { setAsk((current) => current.split('\n').includes(prompt) ? current : [current.trimEnd(), prompt].filter(Boolean).join('\n')); askInput.current?.focus(); }}>{prompt}</button>)}
        </div>
        <div className="foot">
          {!clipping && motion && !clone && motionStyles.length > 0 && <Select compact id="pick-motion-style" label="Style" value={motionStyle} onChange={setMotionStyle}
            options={[{ value: '', label: 'No style', note: 'Your brief decides the look' }, ...motionStyles.map((s) => ({ value: s.id, label: s.name, note: s.about ?? s.recipe?.summary, preview: <StyleThumb style={s} /> }))]} />}
          {!motion && !clipping && <Select compact id="pick-style" label="Style" value={chosen?.id ?? ''} onChange={onStyle}
            options={[{ value: '', label: 'No style', note: 'Your words decide the edit' }, ...all.map((s) => ({ value: s.id, label: s.name, note: s.about ?? s.recipe?.summary, preview: <StyleThumb style={s} /> }))]} />}
          {!clone && !clipping && <Select compact id="pick-format" label="Format" value={ratio} onChange={setRatio}
            options={FORMATS.map(([value, note]) => ({ value, label: value, shape: value, note }))} />}
          {!clipping && <button type="button" className="link" onClick={onStyles}>Browse styles</button>}
          <button type="submit" className="go" id="create-video" disabled={!!busy || short}>{busy ? `${busy}…` : clipping ? 'Start clipping' : clone ? 'Start clone' : motion ? 'Start production' : 'Create video'}</button>
        </div>
        </div>
        {!clipping && <div className="composer__files">
        <input ref={input} type="file" multiple hidden accept={motion ? "video/*,image/*,audio/*,.pdf,.txt,.md,.csv,.json,.woff,.woff2,.otf,.ttf" : "video/*,image/*,audio/*"} onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
        {files.length ? <ul className="picked">
          {files.map((f, i) => <li key={f.url}>
            <div>{f.video ? <video src={`${f.url}#t=1`} muted preload="metadata" /> : f.file.type.startsWith('image/') ? <img src={f.url} alt="" /> : <Icon name="music" />}</div>
            <span title={f.file.name}>{f.file.name}</span>
            <button type="button" aria-label={`Take out ${f.file.name}`} onClick={() => drop(i)}><Icon name="close" /></button>
          </li>)}
          <li><button type="button" className="more" aria-label="Add more files" onClick={() => input.current!.click()}><Icon name="plus" /></button></li>
        </ul> : <button type="button" className="drop-clips" onClick={() => input.current!.click()}>
          <span className="drop-clips__icon"><Icon name="plus" /></span>
          <span className="drop-clips__copy"><b>{clone ? "Add the video to clone" : motion ? "Add product assets" : "Add footage or audio"}</b><small>{clone ? "Plus your logo or screenshots if you have them." : motion ? "Screenshots, logos, recordings, or a product brief." : "Video, screenshots and music. You can add them later too."}</small></span>
          <Icon name="next" />
        </button>}
        </div>}
      </form>
    </section>
  );
}

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseFragment, type DefaultTreeAdapterTypes as T } from 'parse5';
import { readRoot } from './composition.ts';

/** The whole edit in a few lines, so an agent opens a composition only to change it. */

const attr = (e: T.Element, name: string) => e.attrs.find((a) => a.name === name)?.value;
const kids = (n: T.Node): T.ChildNode[] => ('content' in n ? (n as T.Template).content.childNodes : 'childNodes' in n ? n.childNodes : []);
const elements = (n: T.Node): T.Element[] => kids(n).filter((c): c is T.Element => 'tagName' in c && c.tagName !== 'script' && c.tagName !== 'style');
const isClip = (e: T.Element) => attr(e, 'class')?.split(' ').includes('clip') ?? false;

function words(n: T.Node): string {
  return kids(n).map((c) => (c.nodeName === '#text' ? (c as T.TextNode).value : 'tagName' in c && c.tagName !== 'script' && c.tagName !== 'style' ? ` ${words(c)} ` : '')).join('');
}

const short = (text: string, most = 70) => {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length > most ? `${line.slice(0, most - 1)}…` : line;
};
const time = (n: number) => String(Math.round(n * 100) / 100);

function clips(node: T.Node, offset: number, out: string[]) {
  for (const e of elements(node)) {
    // Footage that follows a shot is part of that shot's line.
    if (isClip(e) && attr(e, 'id') && attr(e, 'data-follows') === undefined) {
      const start = offset + Number(attr(e, 'data-start') ?? 0);
      const text = short(words(e));
      out.push([
        `${attr(e, 'id')} ${time(start)}-${time(start + Number(attr(e, 'data-duration') ?? 0))}`,
        attr(e, 'data-move') && `move=${attr(e, 'data-move')}`,
        attr(e, 'data-effect') && `effect=${attr(e, 'data-effect')}`,
        text && `"${text}"`,
      ].filter(Boolean).join(' '));
    }
    clips(e, offset, out);
  }
}

export async function outline(directory: string) {
  const index = await readFile(join(directory, 'index.html'), 'utf8');
  const root = readRoot(index);
  const out = [`${root.width}x${root.height}, ${time(root.duration)} s. Times are seconds on the video.`];
  const hosts: T.Element[] = [];
  const find = (n: T.Node) => { for (const e of elements(n)) { if (attr(e, 'data-composition-src')) hosts.push(e); find(e); } };
  find(parseFragment(index));
  for (const host of hosts) {
    const file = attr(host, 'data-composition-src')!;
    const source = await readFile(join(directory, file), 'utf8').catch(() => '');
    const found: string[] = [];
    clips(parseFragment(source), Number(attr(host, 'data-start') ?? 0), found);
    out.push('', `## ${file} (${found.length} clips)`, ...found);
  }
  if (root.sounds.length) out.push('', '## sounds in index.html', ...root.sounds.map((s) => `${s.id} ${time(s.start)} volume=${s.volume}`));
  return out.join('\n');
}

import { fileURLToPath } from 'node:url';
import { tags } from '../core/skills.ts';
import { CLI } from './pkg.ts';

const path = (file: string) => fileURLToPath(new URL(`../../${file}`, import.meta.url));

/** What the agent needs to act on the "/" commands in a message; empty when there are none. */
export function skillNotes(root: string, message: string) {
  const { skills, effects } = tags(message);
  return [
    ...skills.map((s) => `\n/${s.command} asks for the “${s.name}” skill: read ${s.files.map(path).join(' and ')} and use it for this request. Keep to this editor's own captions, effects and export.`),
    ...effects.map((e) => `\nThe tag for ${e.id} asks for that ready effect where the sentence puts it: node "${CLI}" effects "${root}" --add ${e.id} --at SECONDS${e.colour ? ` --content '{"colour":"${e.colour}"}'` : ''}`),
  ].join('');
}

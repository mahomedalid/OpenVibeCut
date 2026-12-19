import { EFFECTS } from '../effects/catalogue.ts';

/** What the agent already knows how to do. Add a skill here when one is added under skills/. A command makes it a "/" command in the chat. */
export interface Skill { command?: string; name: string; when: string; does: string; ask: string; files: string[] }
export const SKILLS: Skill[] = [
  { command: 'edit', name: 'Pro editor', when: 'On every edit', does: 'Cuts dead air, frames shots, writes captions, adds motion and sound.', ask: 'Edit this into a 30 second Reel with the strongest line first.', files: ['skills/pro-editor/SKILL.md'] },
  { command: 'clip', name: 'Clipper', when: 'Ask for it, with a long video link', does: 'Reads a long video’s captions, picks the best moments and cuts them into vertical shorts without downloading the whole video.', ask: 'Clip this podcast into 5 shorts: https://…', files: ['skills/clipper/SKILL.md'] },
  { command: 'taste', name: 'Taste', when: 'On every edit and motion video', does: 'Gives the video its own idea and look, so it does not read as AI-made.', ask: 'Use taste: redesign the graphics so they could only belong to my product.', files: ['skills/taste/SKILL.md'] },
  { command: 'broll', name: 'B-roll planning', when: 'Ask for it', does: 'Decides line by line when to stay on you and when to show something.', ask: 'Plan b-roll for this talking head, line by line.', files: ['skills/motion/talking-head-b-roll/SKILL.md'] },
  { command: 'art-direction', name: 'Art direction', when: 'Ask for it', does: 'Keeps one tone, pace and motion language across the whole video.', ask: 'Set one motion style for this video and keep every graphic in it.', files: ['skills/motion/motion-art-direction/SKILL.md'] },
  { command: 'easing', name: 'Animation principles', when: 'Ask for it', does: 'Fixes stiff or cheap movement: easing, anticipation, timing.', ask: 'The animations feel robotic. Make them move naturally.', files: ['skills/motion/animation-principles/SKILL.md'] },
  { command: 'type', name: 'Kinetic typography', when: 'Ask for it', does: 'Headlines that arrive by word, line or letter.', ask: 'Make the headline animate word by word, in time with my voice.', files: ['skills/motion/kinetic-typography/SKILL.md'] },
  { command: 'layout', name: 'Shot composition', when: 'Ask for it', does: 'Placement, focal point and safe areas, for each frame shape.', ask: 'Recompose the graphics so nothing covers my face or sits under the app buttons.', files: ['skills/motion/shot-composition/SKILL.md'] },
  { command: 'colour', name: 'Colour and motion', when: 'Ask for it', does: 'A restrained palette, smooth colour changes and grading.', ask: 'Grade this warmer and use one accent colour from the footage.', files: ['skills/motion/color-motion/SKILL.md'] },
  { command: 'loop-background', name: 'Motion backgrounds', when: 'Ask for it', does: 'Looping backgrounds behind full-screen graphics.', ask: 'Put a slow moving background behind the full-screen cards.', files: ['skills/motion/motion-background/SKILL.md'] },
  { command: 'draw', name: 'Drawn animation', when: 'Ask for it', does: 'Draws a scene in code, with no picture files.', ask: 'Draw an animation in code that explains how my product works.', files: ['skills/motion/javascript-animation/SKILL.md'] },
  { command: 'logo', name: 'Logo animation', when: 'Ask for it, with your logo', does: 'A short logo intro or closing sting.', ask: 'Animate my logo for the last two seconds.', files: ['skills/motion/logo-animation/SKILL.md'] },
  { command: 'chart', name: 'Charts and infographics', when: 'Ask for it', does: 'Turns real figures into animated charts.', ask: 'Show these numbers as an animated chart: …', files: ['skills/motion/chart-animation/SKILL.md', 'skills/motion/animated-infographic/SKILL.md'] },
  { command: 'lower-third', name: 'Lower thirds', when: 'Ask for it', does: 'Name straps and subscribe reminders.', ask: 'Add my name and title when I first appear.', files: ['skills/motion/lower-thirds/SKILL.md'] },
  { command: 'beat', name: 'Beat sync and music', when: 'Ask for it', does: 'Cuts to the music, or writes a soundtrack in code.', ask: 'Cut this to the beat of the track I added.', files: ['skills/motion/beat-sync-editing/SKILL.md', 'skills/motion/soundtrack/SKILL.md'] },
  { name: 'Line figures', when: 'Web pages only, not in videos', does: 'Isometric line drawings that answer the pointer, from an idea or your SVG.', ask: 'Make a line figure of a film camera as a web page.', files: ['skills/motion/line-figure-create/SKILL.md', 'skills/motion/line-figure-adopt/SKILL.md'] },
  { name: 'Clone a style', when: 'From the Styles page', does: 'Studies a creator’s videos and edits yours the same way.', ask: 'Edit this in the style I picked.', files: [] },
];

/**
 * The "/" being typed just before the caret, anywhere in the message.
 * "/efx words" and "/bg words" search with spaces; any other command ends at a space.
 */
export function slashAt(text: string, caret: number) {
  const m = /(^|\s)\/(?:(efx|bg)(?:[ \t]+([^/\n]*))?|([\w-]*))$/i.exec(text.slice(0, caret));
  if (!m) return null;
  const start = m.index + m[1].length;
  return { start, end: caret, scope: (m[2]?.toLowerCase() ?? null) as 'efx' | 'bg' | null, query: m[2] ? m[3] ?? '' : m[4] };
}

/** What the "/" commands and effect tags in a message refer to. */
export function tags(message: string) {
  const found = [...message.matchAll(/(?<!\S)\/([a-z-]+)(?::([\w-]+))?(?::(#[0-9a-f]{6}))?(?![\w/:-])/gi)];
  return {
    skills: SKILLS.filter((s) => found.some((m) => !m[2] && m[1].toLowerCase() === s.command)),
    effects: found.flatMap((m) => (['efx', 'bg'].includes(m[1].toLowerCase()) && EFFECTS.some((e) => e.id === m[2]) ? [{ id: m[2], colour: m[3] }] : [])),
  };
}

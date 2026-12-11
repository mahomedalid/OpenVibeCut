// Where a video is going to be posted, and what a viewer should be asked to do at the end of it.
// Pure data, so the browser can use it too.

export type Platform = 'instagram' | 'youtube' | 'tiktok' | 'other';
export const PLATFORM_IDS: Platform[] = ['instagram', 'youtube', 'tiktok', 'other'];

export interface PlatformInfo {
  id: Platform; name: string; format: string;
  /** The frame this platform is best at. Null when it does not decide one. */
  ratio: '9:16' | '16:9' | null;
  /** What the main button on the end card says. */
  action: string;
  /** The smaller things to ask for, in the order viewers expect them. */
  extras: string[];
  colour: string;
}

export const PLATFORMS: Record<Platform, PlatformInfo> = {
  instagram: { id: 'instagram', name: 'Instagram', format: 'Reels and stories', ratio: '9:16', action: 'Follow', extras: ['Like', 'Share', 'Save'], colour: '#e1306c' },
  youtube: { id: 'youtube', name: 'YouTube', format: 'Videos and Shorts', ratio: '16:9', action: 'Subscribe', extras: ['Like', 'Share', 'Comment'], colour: '#ff0033' },
  tiktok: { id: 'tiktok', name: 'TikTok', format: 'Vertical video', ratio: '9:16', action: 'Follow', extras: ['Like', 'Comment', 'Share'], colour: '#fe2c55' },
  other: { id: 'other', name: 'Somewhere else', format: 'Website, X, LinkedIn, ads', ratio: null, action: 'Visit', extras: ['Share'], colour: '#3a3f4b' },
};

/** Where people can be found, for the end card and for the agent. */
export type Social = 'instagram' | 'youtube' | 'tiktok' | 'x' | 'linkedin' | 'facebook' | 'website';
export const SOCIALS: { id: Social; name: string; placeholder: string }[] = [
  { id: 'instagram', name: 'Instagram', placeholder: '@mayamakes' },
  { id: 'youtube', name: 'YouTube', placeholder: '@mayamakes' },
  { id: 'tiktok', name: 'TikTok', placeholder: '@mayamakes' },
  { id: 'x', name: 'X', placeholder: '@mayamakes' },
  { id: 'linkedin', name: 'LinkedIn', placeholder: 'linkedin.com/in/maya' },
  { id: 'facebook', name: 'Facebook', placeholder: 'facebook.com/mayamakes' },
  { id: 'website', name: 'Website', placeholder: 'mayamakes.com' },
];

/** The frame that suits all the places chosen, or null when they do not decide. Vertical wins, because a vertical video still plays on YouTube as a Short. */
export function ratioFor(platforms: Platform[]): '9:16' | '16:9' | null {
  if (platforms.some((p) => PLATFORMS[p].ratio === '9:16')) return '9:16';
  return platforms.includes('youtube') ? '16:9' : null;
}

/** How a saved handle or link reads on the card. */
export function show(social: Social, raw: string): string {
  const v = raw.trim();
  if (!v) return '';
  const link = /^(https?:\/\/)?(www\.)?([^/]+)\/?(.*)$/i.exec(v);
  if (social === 'website' || social === 'linkedin' || social === 'facebook') return v.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
  if (/^https?:\/\//i.test(v) && link) return `@${link[4].replace(/^@/, '').split(/[/?]/)[0]}`;
  return v.startsWith('@') ? v : `@${v}`;
}

export const cleanPlatforms = (raw: unknown): Platform[] => (Array.isArray(raw) ? PLATFORM_IDS.filter((p) => raw.includes(p)) : []);

/** The places chosen that have no handle or link saved yet. */
export const missing = (platforms: Platform[], saved: { socials: Partial<Record<Social, string>> }): Platform[] =>
  platforms.filter((p) => !(p === 'other' ? saved.socials.website : saved.socials[p as Social]));

/** The line that tells an agent where the video is going and whether it needs a closing card. */
export const postedNote = (platforms: Platform[], closing: boolean) => platforms.length
  ? `This video will be posted on: ${platforms.map((p) => PLATFORMS[p].name).join(', ')}.${closing ? ' It needs a closing card asking viewers to follow or subscribe, like and share: run `endcard .` once the scenes are done, then check it.' : ''}`
  : '';

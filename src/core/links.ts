// Turning whatever the person pasted into a list of links. Used by the server and by the page, so both agree.

const SITES = ['instagram.com', 'youtube.com', 'youtu.be', 'tiktok.com'];

/** Links separated by spaces, lines, commas, or not at all: "https://a/1https://b/2" is two links. */
export function splitLinks(text: string): string[] {
  const found: string[] = [];
  // Every scheme starts a new link, so links that run together come apart.
  for (const raw of text.replace(/(https?:\/\/)/gi, ' $1').split(/[\s,;|]+/)) {
    let link = raw.replace(/^[<(["'`]+/, '').replace(/[>)\]"'`.,;]+$/, '');
    if (!link) continue;
    // A link copied without its https:// still counts when it is from a site we read.
    if (!/^https?:\/\//i.test(link) && /^(www\.|m\.)?(instagram\.com|youtube\.com|youtu\.be|tiktok\.com)\//i.test(link)) link = `https://${link}`;
    if (!found.includes(link)) found.push(link);
  }
  return found;
}

export interface LinkInfo { link: string; ok: boolean; site: string; label: string; reason?: string }

/** What the page shows for each pasted link: where it is from, a short name, and why it cannot be used. */
export function describeLink(link: string): LinkInfo {
  const url = URL.parse(link);
  if (!url || url.protocol !== 'https:') return { link, ok: false, site: '', label: link.slice(0, 28), reason: 'Not a full https:// link' };
  const host = url.hostname.replace(/^(www|m)\./, '');
  if (!SITES.includes(host)) return { link, ok: false, site: host, label: host, reason: 'Only Instagram, YouTube and TikTok links work' };
  const parts = url.pathname.split('/').filter(Boolean);
  const site = host === 'youtu.be' ? 'youtube' : host.split('.')[0];
  return { link, ok: true, site, label: parts.length ? parts[parts.length - 1].slice(0, 22) : host };
}

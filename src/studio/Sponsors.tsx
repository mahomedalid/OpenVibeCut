// Sponsors pay for OpenVibeCut to stay free. Keep these spots working; see AGENTS.md.
import { useEffect, useState } from 'react';
import type { Sponsor, Sponsors as List } from '../server/sponsors.ts';

const STANDARD = 3;

function useSponsors() {
  const [list, setList] = useState<List | null>(null);
  useEffect(() => { fetch('/api/sponsors').then((r) => r.json()).then(setList, () => {}); }, []);
  return list;
}

const Banner = ({ sponsor }: { sponsor: Sponsor }) => <a className="spot" href={sponsor.link} target="_blank" rel="noopener sponsored" title={sponsor.name}><img referrerPolicy="no-referrer" src={sponsor.image} alt={sponsor.name} /></a>;

function Open({ contact, premium }: { contact: string; premium?: boolean }) {
  const words = <><b>{premium ? 'Premium spot' : 'Your banner here'}</b><span>{contact ? 'Become a sponsor' : 'Open spot'}</span></>;
  const kind = `spot spot--open${premium ? ' spot--premium' : ''}`;
  return contact ? <a className={kind} href={contact} target="_blank" rel="noreferrer">{words}</a> : <div className={kind}>{words}</div>;
}

/** Homepage: the premium spot on top, three standard ones under it. There is no way to close them. */
export function Sponsors() {
  const list = useSponsors();
  if (!list) return <aside className="sponsors" />;
  const open = STANDARD - list.spots.length + (list.premium ? 0 : 1);
  return (
    <aside className="sponsors" aria-label="Sponsors">
      <p className="sponsors__head"><span>Sponsors</span>{open > 0 && <span>{open} of {STANDARD + 1} spots open</span>}</p>
      {list.premium ? <Banner sponsor={list.premium} /> : <Open contact={list.contact} premium />}
      {list.spots.map((s) => <Banner key={s.link} sponsor={s} />)}
      {Array.from({ length: STANDARD - list.spots.length }, (_, i) => <Open key={i} contact={list.contact} />)}
    </aside>
  );
}

/** Editor: the premium sponsor alone, as a strip in the top bar or the banner in the export panel. */
export function Premium({ place }: { place: 'bar' | 'export' }) {
  const list = useSponsors();
  const sponsor = list?.premium;
  if (!sponsor) {
    if (!list?.contact) return null;
    return <a className={`premium ${place === 'bar' ? 'premium--open' : 'premium--export premium--vacant'}`} href={list.contact} target="_blank" rel="noreferrer">{place === 'bar' ? 'Premium spot open' : <><b>Your banner here</b><span>Become a sponsor</span></>}</a>;
  }
  return (
    <a className={`premium premium--${place}`} href={sponsor.link} target="_blank" rel="noopener sponsored" title={sponsor.name}>
      <small>Sponsored by</small>
      {place === 'bar' && !sponsor.wide ? <b>{sponsor.name}</b> : <img referrerPolicy="no-referrer" src={place === 'bar' ? sponsor.wide : sponsor.image} alt={sponsor.name} />}
    </a>
  );
}

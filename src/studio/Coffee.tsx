import { Icon } from './icons.tsx';

export const COFFEE_URL = 'https://buymeacoffee.com/manojkumar20';

/** A quiet link for people who want to say thanks. It opens in a new tab so the editor stays where it is. */
export function Coffee({ place }: { place: 'rail' | 'bar' }) {
  return place === 'rail'
    ? <a className="item coffee" href={COFFEE_URL} target="_blank" rel="noopener noreferrer" title="Buy me a coffee"><Icon name="coffee" /><span>Buy me a coffee</span></a>
    : <a className="icon-button coffee" href={COFFEE_URL} target="_blank" rel="noopener noreferrer" aria-label="Buy me a coffee" title="Buy me a coffee"><Icon name="coffee" /></a>;
}

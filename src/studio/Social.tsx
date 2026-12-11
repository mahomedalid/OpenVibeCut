import { useId } from 'react';
import { inner } from '../server/socialIcons.ts';

/** A platform mark in its own colours, or an action glyph (like, share) in the current text colour. */
export function Social({ name, size = 16 }: { name: string; size?: number }) {
  const uid = useId().replace(/\W/g, '');
  return <svg className="social" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" color="currentColor" dangerouslySetInnerHTML={{ __html: inner(name, 'currentColor', 'dark', uid) }} />;
}

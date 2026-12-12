import { useState } from 'react';
import { SKILLS } from '../core/skills.ts';

export function Skills() {
  const [copied, setCopied] = useState('');
  return (
    <section className="skills">
      <header className="title"><div><h1>Skills</h1><p>Built into OpenVibeCut, so there is nothing to install. Type “/” in a video’s chat to pick one, anywhere in your message.</p></div></header>
      <div className="stack">
        {SKILLS.map((s) => {
          const line = s.command ? `/${s.command} ${s.ask}` : s.ask;
          return (
            <article key={s.name} className="card-section">
              <header>
                <div><h2>{s.name} <small>{s.command ? `/${s.command} · ` : ''}{s.when}</small></h2><p>{s.does}</p><p>“{s.ask}”</p></div>
                <button type="button" className="small" onClick={() => void navigator.clipboard.writeText(line).then(() => setCopied(s.name))}>{copied === s.name ? 'Copied' : 'Copy'}</button>
              </header>
            </article>
          );
        })}
      </div>
    </section>
  );
}

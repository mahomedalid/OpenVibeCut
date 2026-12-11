import type { CSSProperties } from 'react';
import { Mark } from './icons.tsx';

/** A quiet placeholder in the shape of what is coming, so the page does not jump when it arrives. */
export const Bar = ({ w = '100%', h = 14, r = 6 }: { w?: number | string; h?: number | string; r?: number }) => <i className="sk" style={{ width: w, height: h, borderRadius: r } as CSSProperties} />;

export function Lines({ count = 3, label = 'Loading' }: { count?: number; label?: string }) {
  return <div className="sk-block" role="status" aria-label={label}>{Array.from({ length: count }, (_, i) => <Bar key={i} w={i === count - 1 ? '62%' : '100%'} />)}</div>;
}

/** A settings card while its content loads. */
export function CardSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="pref-section card-section sk-card" role="status" aria-label="Loading">
      <div className="pref-section__lead sk-head"><Bar w={160} h={16} /><Bar w="90%" h={12} /></div>
      <div className="pref-section__panel sk-rows">{Array.from({ length: rows }, (_, i) => <div key={i}><Bar w={120} h={12} /><Bar h={40} r={10} /></div>)}</div>
    </div>
  );
}

/** The whole homepage shape: the rail and a page of cards. */
export function HubSkeleton() {
  return (
    <div className="hub" role="status" aria-label="Loading">
      <nav className="rail">
        <div className="rail__brand"><Mark /><b>OpenVibeCut</b></div>
        <Bar h={40} r={20} />
        <div className="sk-nav"><Bar h={20} /><Bar h={20} /><Bar h={20} /></div>
        <span className="gap" />
        <Bar h={50} r={12} />
      </nav>
      <div className="page"><div className="sk-page"><Bar w={220} h={28} r={8} /><Bar w="48%" h={14} /><div className="sk-grid"><Bar h={150} r={14} /><Bar h={150} r={14} /><Bar h={150} r={14} /></div></div></div>
    </div>
  );
}

/** What shows the moment the page opens, before it knows whether this is the homepage or one project. */
export function Splash() {
  return <div className="splash" role="status" aria-label="Loading"><Mark /><Bar w={96} h={6} r={3} /></div>;
}

/** The editor's shape while its project loads: bar, three panels and the timeline. */
export function EditorSkeleton({ error }: { error?: string }) {
  return (
    <div className="sk-editor" role="status" aria-label="Loading the project">
      <div className="top"><Bar w={26} h={26} r={8} /><Bar w={140} h={16} /><span className="gap" /><Bar w={90} h={34} r={17} /><Bar w={100} h={38} r={19} /></div>
      <div className="mid"><Bar h="100%" r={14} /><Bar h="100%" r={14} /><Bar h="100%" r={14} /></div>
      <Bar h="100%" r={14} />
      {error && <p className="boot sk-error">{error}</p>}
    </div>
  );
}

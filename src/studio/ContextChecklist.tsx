import type { Context } from '../server/context.ts';
import { Icon } from './icons.tsx';

export function contextSteps(context: Context) {
  const brand = context.mode === 'brand';
  return [
    { label: brand ? 'Brand name' : 'Your name', done: !!(brand ? context.brand.name : context.creator.name).trim(), tab: 'context' },
    { label: brand ? 'What the brand does' : 'Who watches', done: !!(brand ? context.brand.about : context.creator.audience).trim(), tab: 'context' },
    { label: 'Voice and style', done: !!context.brand.voice.trim(), tab: 'context' },
    { label: 'Where viewers find you', done: !!(Object.values(context.socials).some((value) => value?.trim()) || context.creator.handle.trim()), tab: 'context' },
  ];
}

export function ContextChecklist({ context }: { context: Context }) {
  const steps = contextSteps(context);
  const done = steps.filter((step) => step.done).length;
  return <div className="context-checklist">
    <div className="context-checklist__head"><b>Ready for your agent</b><span>{done} of {steps.length}</span></div>
    <p>Fill in these basics so your editor can write and finish videos in your voice.</p>
    <ul>{steps.map((step) => <li key={step.label} className={step.done ? 'done' : ''}><Icon name={step.done ? 'check' : 'plus'} /><span>{step.label}</span></li>)}</ul>
    {done < steps.length ? <a href="/#settings/context">Complete profile <Icon name="next" /></a> : <span className="context-checklist__complete">Your context is ready</span>}
  </div>;
}

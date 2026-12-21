import { useEffect, useState, type ReactNode } from 'react';
import type { ClipSettings } from '../server/clipStyles.ts';
import { CaptionArt } from './CaptionArt.tsx';
import { CaptionPicker, Tile, heightOf, type CaptionLook } from './ClipLook.tsx';

/** A recipe is a set of choices to start from; a hook look is one headline the opening words can take. */
export interface Recipe { id: string; name: string; note: string; settings: ClipSettings }
export interface Hook { id: string; name: string; top: boolean }

/** What the server offers for a clip's edit, and the caption looks made for clips. Loaded once. */
export function useRecipes() {
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [hooks, setHooks] = useState<Hook[]>([]);
  const [looks, setLooks] = useState<CaptionLook[]>([]);
  const [transitions, setTransitions] = useState<{ id: string; name: string; note: string }[]>([]);
  useEffect(() => {
    void fetch('/api/clip-styles').then((r) => r.json()).then((d) => { setRecipes(d.recipes ?? []); setHooks(d.hooks ?? []); setTransitions(d.transitions ?? []); }, () => {});
    void fetch('/api/caption-templates').then((r) => r.json()).then((d) => setLooks([...(d.builtin ?? []).filter((t: CaptionLook) => t.clip), ...(d.mine ?? [])]), () => {});
  }, []);
  return { recipes, hooks, looks, transitions };
}

/** Where each headline sits: the editorial and plain ones at the top, the others in the middle of the picture. */
const placeOf = (_id: string) => 'top';

/** One part of the edit: a title, a switch, and what it does shown only when it is on. */
function Card({ title, note, on, onChange, children }: { title: string; note: string; on: boolean; onChange(on: boolean): void; children?: ReactNode }) {
  return <section className={`recipe-card${on ? ' on' : ''}`}>
    <label className="switch">
      <span><b>{title}</b><small>{note}</small></span>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} /><i />
    </label>
    {on && children && <div className="recipe-card__body">{children}</div>}
  </section>;
}

/** The parts of the edit that are only on or off. */
const PARTS: { key: 'cleanup' | 'zoom' | 'camera' | 'sfx'; title: string; note: string }[] = [
  { key: 'cleanup', title: 'Remove pauses and filler words', note: 'Cuts the ums and the gaps so every clip moves' },
  { key: 'zoom', title: 'Auto zoom', note: 'A punch-in on the cuts, so the picture keeps moving' },
  { key: 'camera', title: 'Camera moves', note: 'A slow push or drift inside each shot' },
  { key: 'sfx', title: 'Sound effects', note: 'A soft whoosh under a transition, a hit under the hook' },
];

/** The recipe to start from, then each part of the edit on or off. The picture on the right shows what it makes. */
export function RecipePanel({ settings, onChange, still, extra }: { settings: ClipSettings; onChange(next: ClipSettings): void; still?: string; extra?: ReactNode }) {
  const { recipes, hooks, looks, transitions } = useRecipes();
  const [allHooks, setAllHooks] = useState(false);
  const set = (part: Partial<ClipSettings>) => onChange({ ...settings, ...part });
  const recipe = recipes.find((r) => r.id === settings.recipe);
  // The recipe stays the base of the pace and the moves; the buttons say Custom once any part differs from it.
  const custom = !!recipe && JSON.stringify(recipe.settings) !== JSON.stringify(settings);
  const first = looks[0]?.id ?? 'neue', firstHook = hooks.find((h) => h.top)?.id ?? 'inter-stack';
  return <div className="recipe">
    <div className="recipe-pick" role="radiogroup" aria-label="Start from a recipe">
      <span className="recipe-pick__label">Recipe</span>
      <div>{recipes.map((r) => <button type="button" role="radio" key={r.id} aria-checked={settings.recipe === r.id && !custom} className={settings.recipe === r.id && !custom ? 'on' : ''} onClick={() => onChange({ ...r.settings })}>{r.name}</button>)}
        {custom && <button type="button" role="radio" aria-checked className="on">Custom</button>}</div>
      <small>{custom ? `Your own mix, from ${recipe!.name}. Pick a recipe to go back to it.` : recipe?.note}</small>
    </div>
    {extra}
    <Card title="Captions" note="Words on screen, timed to the voice" on={settings.captions !== null} onChange={(on) => set({ captions: on ? first : null })}>
      <CaptionPicker looks={looks} value={settings.captions ?? ''} onChange={(id) => set({ captions: id })} wide={false} still={still} />
    </Card>
    <Card title="Auto hook" note="A headline over the opening, set in one of the editor's Headline styles" on={settings.hook !== null} onChange={(on) => set({ hook: on ? firstHook : null })}>
      <div className="look-grid" style={{ '--n': 4 } as React.CSSProperties} role="radiogroup" aria-label="Hook headline style">
        {(allHooks ? hooks : hooks.filter((h) => h.top)).map((h) => <Tile key={h.id} on={settings.hook === h.id} wide={false} label={h.name} onPick={() => set({ hook: h.id })}>
          {still && <img className="look-tile__ground" src={still} alt="" aria-hidden />}
          <CaptionArt look={h.id} text="Nobody tells you this" w={120} h={213} size={1.6} at={[0.5, 0.2]} />
        </Tile>)}
      </div>
      {hooks.some((h) => !h.top) && <button type="button" className="link recipe-more" onClick={() => setAllHooks(!allHooks)}>{allHooks ? 'Show fewer' : `Show all ${hooks.length} headline styles`}</button>}
      <div className="recipe-tune" aria-label="Tune the headline">
        <label>Line height<input type="range" min={0.6} max={1.4} step={0.02} value={settings.hookLeading} onChange={(e) => set({ hookLeading: Number(e.target.value) })} /><output>{settings.hookLeading.toFixed(2)}</output></label>
        <label>Colour<input type="color" value={settings.hookColour || '#ffcc1a'} onChange={(e) => set({ hookColour: e.target.value })} /></label>
        <label>Gradient<input type="color" value={settings.hookGradient || '#ff7a1a'} onChange={(e) => set({ hookGradient: e.target.value })} /></label>
        {(settings.hookColour || settings.hookGradient || settings.hookLeading !== 1) && <button type="button" className="link" onClick={() => set({ hookColour: '', hookGradient: '', hookLeading: 1 })}>Reset</button>}
      </div>
    </Card>
    <Card title="Transitions" note="Off unless you want them. Cuts stay clean otherwise" on={settings.transition !== 'none'} onChange={(on) => set({ transition: on ? 'dissolve' : 'none' })}>
      <div className="recipe-trans" role="radiogroup" aria-label="Transition">
        {transitions.filter((t) => t.id !== 'none').map((t) => <button type="button" role="radio" key={t.id} aria-checked={settings.transition === t.id} className={settings.transition === t.id ? 'on' : ''} onClick={() => set({ transition: t.id as ClipSettings['transition'] })}><b>{t.name}</b><small>{t.note}</small></button>)}
      </div>
    </Card>
    {PARTS.map((p) => <Card key={p.key} title={p.title} note={p.note} on={settings[p.key]} onChange={(on) => set({ [p.key]: on })} />)}
  </div>;
}

/** A tall frame of the video with the hook and the captions drawn on it by the real caption code. */
export function RecipePreview({ settings, still }: { settings: ClipSettings; still?: string }) {
  const { looks } = useRecipes();
  const look = looks.find((l) => l.id === settings.captions);
  const on = [settings.hook && 'hook', settings.captions && 'captions', settings.zoom && 'zoom', settings.camera && 'camera', settings.transition !== 'none' && settings.transition, settings.sfx && 'sound', settings.cleanup && 'tight cuts'].filter(Boolean) as string[];
  return <aside className="recipe-preview" aria-label="Preview">
    <span className="recipe-preview__label">Preview</span>
    <div className="recipe-preview__frame">
      {still ? <img src={still} alt="" /> : <span className="recipe-preview__blank" />}
      {settings.hook && <CaptionArt look={settings.hook} text="Nobody tells you this" w={216} h={384} size={0.86} at={[0.5, 0.2]} leading={settings.hookLeading} colour={settings.hookColour || undefined} gradient={settings.hookGradient || undefined} />}
      {look && <CaptionArt look={look.look.style.look} motion={look.look.style.motion} text="the best moment" play w={216} h={384} size={1.3} at={[0.5, heightOf(look.look.style.place)]} />}
    </div>
    <small>{on.length ? on.join(' · ') : 'Cuts only. Nothing added.'}</small>
  </aside>;
}

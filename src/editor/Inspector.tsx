import { Select } from '../studio/Select.tsx';
import { moveLayer, removeLayer, removeScene, resizeProject, updateLayer, updateScene, duplicateScene, uid } from '../core/ops.ts';
import { Ease, Motion, type Layer, type Project, type Scene } from '../core/schema.ts';
import { Num, PaintField, Pick, Row } from './fields.tsx';
import { fontName } from './media.ts';

type Edit = (change: (p: Project) => Project, key?: string) => void;
const FONTS = ['Helvetica Neue', 'Arial', 'Avenir Next', 'Futura', 'Gill Sans', 'Georgia', 'Times New Roman', 'Menlo', 'Courier New', 'Impact'];
const SIZES: Record<string, [number, number]> = { '16:9': [1920, 1080], '9:16': [1080, 1920], '1:1': [1080, 1080], '4:5': [1080, 1350] };
const MOTIONS = ['none', ...Motion.shape.type.options] as const;

function MotionField({ label, value, onChange }: { label: string; value?: Motion; onChange: (v?: Motion) => void }) {
  return (
    <>
      <Row label={label}>
        <Pick value={value?.type ?? 'none'} options={MOTIONS} onChange={(type) => onChange(type === 'none' ? undefined : Motion.parse({ ...value, type }))} />
      </Row>
      {value && <>
        <Row label="seconds"><Num value={value.duration} min={0.05} step={0.05} onChange={(duration) => onChange({ ...value, duration })} /></Row>
        {label === 'Enter' && <>
          <Row label="delay"><Num value={value.delay} min={0} step={0.05} onChange={(delay) => onChange({ ...value, delay })} /></Row>
          <Row label="easing"><Pick value={value.ease} options={Ease.options} onChange={(ease) => onChange({ ...value, ease })} /></Row>
        </>}
      </>}
    </>
  );
}

function LayerPanel({ project, layer, edit, onSelect }: { project: Project; layer: Layer; edit: Edit; onSelect: (id: string | null) => void }) {
  const set = (patch: Record<string, unknown>) => edit((p) => updateLayer(p, layer.id, patch), `${layer.id}:${Object.keys(patch).join()}`);
  const num = (key: 'x' | 'y' | 'w' | 'h' | 'rotation', label: string) => (
    <Row label={label}><Num value={layer[key]} min={key === 'w' || key === 'h' ? 1 : undefined} onChange={(v) => set({ [key]: v })} /></Row>
  );
  const animated = Object.keys(layer.keyframes);
  return (
    <>
      <h3>{layer.type} layer</h3>
      <Row label="name"><input value={layer.name} onChange={(e) => set({ name: e.target.value })} /></Row>
      {layer.type === 'text' && <>
        <textarea rows={3} value={layer.text} onChange={(e) => set({ text: e.target.value })} />
        <Row label="font"><input aria-label="Font family" value={layer.fontFamily} onChange={(e) => set({ fontFamily: e.target.value })} /></Row>
        <Row label="font presets"><Select compact label="Font presets" value={layer.fontFamily} placeholder="Choose a font"
          onChange={(fontFamily) => set({ fontFamily })}
          options={[...new Set([...project.assets.filter((a) => a.kind === 'font').map(fontName), ...FONTS])].map((value) => ({ value, label: value }))} /></Row>
        <Row label="size"><Num value={layer.fontSize} min={4} onChange={(fontSize) => set({ fontSize })} /></Row>
        <Row label="weight"><Pick value={String(layer.fontWeight)} options={['300', '400', '500', '600', '700', '800', '900']} onChange={(w) => set({ fontWeight: Number(w) })} /></Row>
        <Row label="align"><Pick value={layer.align} options={['left', 'center', 'right']} onChange={(align) => set({ align })} /></Row>
        <Row label="spacing"><Num value={layer.letterSpacing} step={0.5} onChange={(letterSpacing) => set({ letterSpacing })} /></Row>
        <Row label="line height"><Num value={layer.lineHeight} min={0.5} step={0.05} onChange={(lineHeight) => set({ lineHeight })} /></Row>
        <PaintField label="colour" value={layer.color} onChange={(color) => set({ color })} />
      </>}
      {(layer.type === 'rect' || layer.type === 'ellipse') && <PaintField label="fill" value={layer.fill} onChange={(fill) => set({ fill })} />}
      {(layer.type === 'image' || layer.type === 'video') && <>
        <Row label="file">
          <Select compact label="File" value={layer.asset} onChange={(value) => set({ asset: value })} options={project.assets.filter((a) => a.kind === layer.type).map((a) => ({ value: a.id, label: a.name || a.src }))} />
        </Row>
        <Row label="fit"><Pick value={layer.fit} options={['cover', 'contain']} onChange={(fit) => set({ fit })} /></Row>
      </>}
      {layer.type === 'video' && <>
        <Row label="trim start"><Num value={layer.trimStart} min={0} step={0.1} onChange={(trimStart) => set({ trimStart })} /></Row>
        <Row label="volume"><Num value={layer.volume} min={0} max={2} step={0.1} onChange={(volume) => set({ volume })} /></Row>
      </>}
      {'radius' in layer && <Row label="corner radius"><Num value={layer.radius} min={0} onChange={(radius) => set({ radius })} /></Row>}
      <div className="pair">{num('x', 'x')}{num('y', 'y')}{num('w', 'width')}{num('h', 'height')}</div>
      {num('rotation', 'rotation')}
      <Row label="opacity"><input type="range" min={0} max={1} step={0.01} value={layer.opacity} onChange={(e) => set({ opacity: Number(e.target.value) })} /></Row>
      <MotionField label="Enter" value={layer.enter} onChange={(enter) => set({ enter })} />
      <MotionField label="Exit" value={layer.exit} onChange={(exit) => set({ exit })} />
      {animated.length > 0 && <button className="link" onClick={() => set({ keyframes: {} })}>Remove keyframes ({animated.join(', ')})</button>}
      <div className="buttons">
        <button onClick={() => edit((p) => moveLayer(p, layer.id, 1))}>Forward</button>
        <button onClick={() => edit((p) => moveLayer(p, layer.id, -1))}>Back</button>
        <button className="danger" onClick={() => { edit((p) => removeLayer(p, layer.id)); onSelect(null); }}>Delete</button>
      </div>
    </>
  );
}

function ScenePanel({ project, scene, edit }: { project: Project; scene: Scene; edit: Edit }) {
  const set = (patch: Partial<Scene>) => edit((p) => updateScene(p, scene.id, patch), `${scene.id}:${Object.keys(patch).join()}`);
  const size = Object.keys(SIZES).find((k) => SIZES[k][0] === project.width && SIZES[k][1] === project.height) ?? 'custom';
  return (
    <>
      <h3>Scene</h3>
      <Row label="name"><input value={scene.name} onChange={(e) => set({ name: e.target.value })} /></Row>
      <Row label="seconds"><Num value={scene.duration} min={0.1} max={3600} step={0.1} onChange={(duration) => set({ duration })} /></Row>
      <PaintField label="background" value={scene.background} onChange={(background) => set({ background })} />
      <Row label="transition"><Pick value={scene.transition.type} options={['cut', 'fade', 'slide', 'zoom', 'wipe']} onChange={(type) => set({ transition: { type, duration: scene.transition.duration || 0.4 } })} /></Row>
      <div className="buttons">
        <button onClick={() => edit((p) => duplicateScene(p, scene.id))}>Duplicate</button>
        <button className="danger" disabled={project.scenes.length < 2} onClick={() => edit((p) => removeScene(p, scene.id))}>Delete</button>
      </div>
      <h3>Video</h3>
      <Row label="shape">
        <Pick value={size} options={[...Object.keys(SIZES), ...(size === 'custom' ? ['custom'] : [])]} onChange={(k) => SIZES[k] && edit((p) => resizeProject(p, ...SIZES[k]))} />
      </Row>
      <Row label="fps"><Pick value={String(project.fps)} options={[...new Set(['24', '25', '30', '60', String(project.fps)])]} onChange={(v) => edit((p) => ({ ...p, fps: Number(v) }))} /></Row>
      {project.audio.length > 0 && <h3>Music and sound</h3>}
      {project.audio.map((track) => {
        const patch = (change: object) => edit((p) => ({ ...p, audio: p.audio.map((a) => (a.id === track.id ? { ...a, ...change } : a)) }), `${track.id}:${Object.keys(change).join()}`);
        return (
          <div key={track.id} className="track">
            <strong>{project.assets.find((a) => a.id === track.asset)?.name}</strong>
            <Row label="starts at"><Num value={track.start} min={0} step={0.1} onChange={(start) => patch({ start })} /></Row>
            <Row label="skip into file"><Num value={track.trimStart} min={0} step={0.1} onChange={(trimStart) => patch({ trimStart })} /></Row>
            <Row label="volume"><Num value={track.volume} min={0} max={2} step={0.1} onChange={(volume) => patch({ volume })} /></Row>
            <Row label="fade in"><Num value={track.fadeIn} min={0} step={0.1} onChange={(fadeIn) => patch({ fadeIn })} /></Row>
            <Row label="fade out"><Num value={track.fadeOut} min={0} step={0.1} onChange={(fadeOut) => patch({ fadeOut })} /></Row>
            <div className="buttons">
              <button onClick={() => edit((p) => ({ ...p, audio: [...p.audio, { ...track, id: uid('audio') }] }))}>Duplicate</button>
              <button className="danger" onClick={() => edit((p) => ({ ...p, audio: p.audio.filter((a) => a.id !== track.id) }))}>Remove</button>
            </div>
          </div>
        );
      })}
    </>
  );
}

export function Inspector(props: { project: Project; scene: Scene; layer?: Layer; edit: Edit; onSelect: (id: string | null) => void }) {
  return (
    <aside className="panel">
      {props.layer
        ? <LayerPanel key={props.layer.id} project={props.project} layer={props.layer} edit={props.edit} onSelect={props.onSelect} />
        : <ScenePanel key={props.scene.id} project={props.project} scene={props.scene} edit={props.edit} />}
    </aside>
  );
}

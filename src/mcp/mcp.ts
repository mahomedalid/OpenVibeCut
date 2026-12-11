import { readFile } from 'node:fs/promises';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import * as ops from '../core/ops.ts';
import { Layer, Project, Scene } from '../core/schema.ts';
import { headless } from '../server/browser.ts';
import { startServer, within } from '../server/server.ts';

type Content = { type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string };
const text = (value: unknown): Content => ({ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value) });
const image = (dataUrl: string): Content => ({ type: 'image', data: dataUrl.split(',')[1], mimeType: 'image/jpeg' });

export async function runMcp(directory: string) {
  const app = await startServer(directory);
  const chrome = headless(app.url);
  const { store } = app;
  const server = new McpServer({ name: 'openvibecut', version: '1.1.0' });

  const tool = <S extends z.ZodRawShape>(name: string, description: string, shape: S, run: (args: z.infer<z.ZodObject<S>>) => Promise<Content[]>) =>
    server.registerTool(name, { description, inputSchema: shape as z.ZodRawShape }, async (args: any) => {
      try { return { content: await run(args) }; }
      catch (error) { return { content: [text(String((error as Error).message ?? error))], isError: true }; }
    });

  const edit = async (change: (p: Project) => Project) => {
    const { project } = await store.read();
    await store.write(change(project));
    return [text('saved')];
  };
  const find = (p: Project, id: string) => {
    for (const s of p.scenes) { const l = s.layers.find((x) => x.id === id); if (l) return l; }
    throw new Error(`no layer "${id}"`);
  };
  const needScene = (p: Project, id: string) => { if (!p.scenes.some((s) => s.id === id)) throw new Error(`no scene "${id}"`); };
  const analysis = async () => JSON.parse(await readFile(within(store.root, 'analysis/latest.json')!, 'utf8').catch(() => { throw new Error('run analyze_reference first'); }));

  tool('get_project', 'Read the whole project.', {}, async () => [text((await store.read()).project)]);
  tool('get_schema', 'JSON schema of the project format.', {}, async () => [text(z.toJSONSchema(Project, { io: 'input', unrepresentable: 'any' }))]);
  tool('replace_project', 'Replace the whole project. Validated before saving.', { project: z.record(z.string(), z.unknown()) },
    async ({ project }) => { await store.write(project); return [text('saved')]; });
  tool('add_scene', 'Append a scene.', { scene: z.record(z.string(), z.unknown()) },
    async ({ scene }) => edit((p) => ({ ...p, scenes: [...p.scenes, Scene.parse(scene)] })));
  tool('update_scene', 'Patch scene fields (duration, background, transition, name).', { id: z.string(), patch: z.record(z.string(), z.unknown()) },
    async ({ id, patch }) => edit((p) => { needScene(p, id); return ops.updateScene(p, id, patch); }));
  tool('remove_scene', 'Delete a scene.', { id: z.string() }, async ({ id }) => edit((p) => ops.removeScene(p, id)));
  tool('split_scene', 'Cut a scene in two at a scene-local time in seconds.', { id: z.string(), at: z.number() },
    async ({ id, at }) => edit((p) => ops.splitScene(p, id, at)));
  tool('add_layer', 'Add a layer on top of a scene.', { sceneId: z.string(), layer: z.record(z.string(), z.unknown()) },
    async ({ sceneId, layer }) => edit((p) => { needScene(p, sceneId); return ops.addLayer(p, sceneId, Layer.parse(layer)); }));
  tool('update_layer', 'Patch layer fields. Use null to clear enter, exit or end.', { id: z.string(), patch: z.record(z.string(), z.unknown()) },
    async ({ id, patch }) => edit((p) => { find(p, id); return ops.updateLayer(p, id, Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, v ?? undefined]))); }));
  tool('remove_layer', 'Delete a layer.', { id: z.string() }, async ({ id }) => edit((p) => { find(p, id); return ops.removeLayer(p, id); }));
  tool('import_asset', 'Copy a local image, video, audio or font file into the project.', { path: z.string() }, async ({ path }) => {
    const asset = await store.importFile(path, 'assets');
    const { project } = await store.read();
    await store.write({ ...project, assets: [...project.assets, asset] });
    return [text(asset)];
  });
  tool('analyze_reference', 'Measure a local reference video: cuts, shot frame sheets, colours, movement, beats.', { path: z.string() }, async ({ path }) => {
    const copied = await store.importFile(path, 'reference');
    if (copied.kind !== 'video') throw new Error('the reference must be a video');
    return [text(await chrome.call('analyze', copied.src))];
  });
  tool('get_shot_sheet', 'Look at eight timed frames of one reference shot.', { shot: z.number().int().min(1) }, async ({ shot }) => {
    const found = (await analysis()).shots[shot - 1];
    if (!found) throw new Error(`no shot ${shot}`);
    const data = await readFile(within(store.root, found.sheet)!);
    return [text(found), { type: 'image', data: data.toString('base64'), mimeType: 'image/jpeg' }];
  });
  tool('render_frame', 'Render the project at a time in seconds.', { time: z.number().min(0) },
    async ({ time }) => [image(await chrome.call('frame', time))]);
  tool('compare_frame', 'Reference (left) beside the project render (right) at the same time.', { time: z.number().min(0) }, async ({ time }) => {
    const result = await chrome.call('compare', time, (await analysis()).source);
    return [text(`pixel similarity ${result.similarity}/100 (a rough guide; judge the image)`), image(result.image)];
  });
  tool('export_video', 'Export the project to exports/ in the project folder.', {
    format: z.enum(['mp4', 'webm']).default('mp4'), height: z.number().int().min(144).max(4320).optional(),
    fps: z.number().min(1).max(120).optional(), quality: z.enum(['medium', 'high', 'max']).default('high'),
  }, async (o) => {
    const options = Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
    return [text(await chrome.call('export', options, `export-${Date.now()}.${o.format}`))];
  });

  const stop = async () => { await chrome.close(); app.close(); process.exit(0); };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  process.stdin.on('end', stop);
  await server.connect(new StdioServerTransport());
}

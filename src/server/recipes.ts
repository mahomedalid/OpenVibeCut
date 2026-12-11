// How a style edits, in sentences an editor can follow. An agent writes one after watching a creator's videos.
export interface Recipe { summary: string; cuts: string[]; camera: string[]; type: string[]; motion: string[]; sound: string[]; /** Which of the "/" effects and moving backgrounds this style reaches for, and on what. */ effects: string[]; /** Which caption styles of ours match what they do, and on which moments. */ captionStyles: string[]; /** False when ordinary speech has no words on screen, only chosen moments. */ runningCaptions?: boolean }

/** An agent wrote it from other people's videos, so it is brought into shape like anything from outside. */
export function cleanRecipe(raw: unknown): Recipe {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const line = (v: unknown) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, 300) : '');
  const lines = (v: unknown) => (Array.isArray(v) ? v.map(line).filter(Boolean).slice(0, 12) : []);
  // The summary is two sentences, so it gets more room than one rule.
  return { summary: typeof r.summary === 'string' ? r.summary.replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, 600) : '', cuts: lines(r.cuts), camera: lines(r.camera), type: lines(r.type), motion: lines(r.motion), sound: lines(r.sound), effects: lines(r.effects), captionStyles: lines(r.captionStyles), ...(r.runningCaptions === false && { runningCaptions: false }) };
}

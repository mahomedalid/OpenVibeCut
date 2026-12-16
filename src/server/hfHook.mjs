// Loaded only into the export process (node --import). Two changes to how HyperFrames pulls frames from footage,
// made as its code loads, so nothing in node_modules is edited. If a new HyperFrames version no longer has these
// lines, nothing is changed and the export runs as HyperFrames wrote it (test/export.test.ts notices).
import * as nodeModule from 'node:module';

/** HyperFrames shrinks a frame only by halves, so a 3584 px recording shown 1920 px wide stays full size.
 *  This shrinks it to just what covers the largest size it is shown at, never enlarging. */
const EXACT = `function halveToCoverScaleFilter(box) {
  const fit = \`max(\${Math.ceil(box.width)}/iw\\\\,\${Math.ceil(box.height)}/ih)\`;
  const side = (dim) => \`if(lt(\${fit}\\\\,1)\\\\,2*ceil(\${dim}*\${fit}/2)\\\\,\${dim})\`;
  return \`scale=w=\${side("iw")}:h=\${side("ih")}:flags=area+accurate_rnd\`;
}`;
export const SHRINK = /function halveToCoverScaleFilter\(box\) \{[\s\S]*?\n\}/;
/** One footage reader per four CPU threads instead of per two: each is already multi-threaded, and holds ~370 MB. */
export const SLOTS = /var EXTRACTION_SLOTS = Math\.max\(1, Math\.floor\(usableCpuCount\(\) \/ 2\)\);/;

export function rework(source) {
  return source
    .replace(SHRINK, () => EXACT)
    .replace(SLOTS, 'var EXTRACTION_SLOTS = Math.max(1, Math.floor(usableCpuCount() / 4));');
}

nodeModule.registerHooks?.({
  load(url, context, nextLoad) {
    const loaded = nextLoad(url, context);
    if (!url.includes('/hyperframes/dist/') || loaded.source == null) return loaded;
    const source = Buffer.from(loaded.source).toString('utf8');
    const changed = rework(source);
    return changed === source ? loaded : { ...loaded, source: changed };
  },
});

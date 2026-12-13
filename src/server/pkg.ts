import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// The app runs from TypeScript in a checkout and from built JavaScript when installed from npm,
// where package managers may put dependencies beside the package instead of inside it.
const require = createRequire(import.meta.url);
export const CLI = fileURLToPath(new URL(`../cli${extname(import.meta.url)}`, import.meta.url));

/** A file inside an installed dependency, e.g. "hyperframes/bin/hyperframes.mjs". */
export function dependency(file: string) {
  const parts = file.split('/'), name = parts.slice(0, file.startsWith('@') ? 2 : 1).join('/');
  const found = require.resolve.paths(name)?.find((dir) => existsSync(join(dir, name)));
  return join(found ?? fileURLToPath(new URL('../../node_modules', import.meta.url)), file);
}

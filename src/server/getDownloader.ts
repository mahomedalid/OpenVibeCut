import { createHash } from 'node:crypto';
import { chmod, mkdir, rename, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

// yt-dlp as the project's own single-file release: no Python, no package manager. Fetched only when the person asks.
const RELEASE = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download';
const asset = () => ({ darwin: 'yt-dlp_macos', win32: 'yt-dlp.exe', linux: process.arch === 'arm64' ? 'yt-dlp_linux_aarch64' : 'yt-dlp_linux' } as Record<string, string>)[process.platform];
export const ownDownloader = () => join(process.env.RV_BIN ?? join(homedir(), '.openvibecut', 'bin'), process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp');

/** Downloads the latest release and keeps it only if it matches the checksum published with it. Running it again updates. */
export async function getDownloader(get: typeof fetch = fetch) {
  const name = asset();
  if (!name) throw new Error('no ready-made downloader for this system: install yt-dlp yourself');
  const pull = async (file: string) => {
    const response = await get(`${RELEASE}/${file}`);
    if (!response.ok) throw new Error(`the downloader could not be fetched (${response.status})`);
    return Buffer.from(await response.arrayBuffer());
  };
  const [sums, program] = await Promise.all([pull('SHA2-256SUMS'), pull(name)]);
  const expected = String(sums).split('\n').map((line) => line.trim().split(/\s+/)).find(([, file]) => file === name)?.[0];
  if (!expected || createHash('sha256').update(program).digest('hex') !== expected) throw new Error('the downloaded file did not match its published checksum, so it was not kept');
  const target = ownDownloader();
  await mkdir(join(target, '..'), { recursive: true });
  await writeFile(`${target}.part`, program);
  await chmod(`${target}.part`, 0o755);
  await rename(`${target}.part`, target);
  return target;
}

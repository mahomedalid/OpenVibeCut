import type { AudioReport } from '../server/captionConfig.ts';

export type { AudioReport };

/** Sends the take to this computer's own server to be listened to, and returns what is wrong with the sound. Nothing is changed or kept. */
export async function checkAudio(file: File): Promise<AudioReport> {
  const response = await fetch('/api/captions/check', { method: 'POST', body: file });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? 'could not check the sound');
  return data as AudioReport;
}

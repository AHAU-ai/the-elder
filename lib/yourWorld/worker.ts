import { imagePrompt } from './model';
import type { ImageJob, Picture } from './store';

const maxBytes = 2_500_000;
const maxEncoded = Math.ceil(maxBytes / 3) * 4;

// Pull no more than one base64 image plus the provider's JSON envelope.
async function readLimited(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) return null;
  let bytes = 0;
  const decoder = new TextDecoder();
  let body = '';
  try {
    for (;;) {
      const result = await reader.read();
      if (result.done) break;
      bytes += result.value.byteLength;
      if (bytes > maxEncoded + 32_768) {
        await reader.cancel();
        return null;
      }
      body += decoder.decode(result.value, { stream: true });
    }
    return JSON.parse(body + decoder.decode());
  } finally {
    reader.releaseLock();
  }
}

export async function generateWorldImage(job: ImageJob, config: { model: string; key: string }, request = fetch): Promise<Picture | null> {
  // No account identifiers, lineage, story, reading, label, or reflection.
  // No fallback or retry, including redirects or ambiguous network failures.
  const response = await request(`https://generativelanguage.googleapis.com/v1/models/${encodeURIComponent(config.model)}:generateContent`, {
    method: 'POST', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(42_000),
    headers: { 'content-type': 'application/json', 'x-goog-api-key': config.key },
    body: JSON.stringify({ contents: [{ parts: [{ text: imagePrompt(job.motif, job.scene) }] }],
      generationConfig: { responseModalities: ['Image'], imageConfig: { aspectRatio: '4:3' } } }),
  });
  if (!response.ok) return null;
  const payload = await readLimited(response);
  const candidate = Array.isArray(payload?.candidates) && payload.candidates[0];
  const parts = candidate?.content?.parts;
  if (candidate?.finishReason !== 'STOP' || !Array.isArray(parts)) return null;
  const item = parts.find(part => part?.inlineData)?.inlineData;
  if (!item || typeof item.data !== 'string' || item.data.length > maxEncoded || item.data.length % 4 !== 0 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(item.data)) return null;
  const bytes = Buffer.from(item.data, 'base64');
  if (bytes.length < 16 || bytes.length > maxBytes) return null;
  if (item.mimeType === 'image/png' && bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) {
    return { bytes, mime: 'image/png' };
  }
  if (item.mimeType === 'image/jpeg' && bytes.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) {
    return { bytes, mime: 'image/jpeg' };
  }
  return null;
}

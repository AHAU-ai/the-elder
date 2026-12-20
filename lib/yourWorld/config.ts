export function yourWorldEnabled() {
  return process.env.ELDER_YOUR_WORLD === 'true';
}

export function imageWorkerConfig() {
  const key = process.env.YOUR_WORLD_GEMINI_KEY;
  const secret = process.env.YOUR_WORLD_WORKER_SECRET;
  const limit = Number(process.env.YOUR_WORLD_DAILY_IMAGE_LIMIT);
  const model = process.env.YOUR_WORLD_IMAGE_MODEL;
  const models = ['gemini-2.5-flash-image', 'gemini-3.1-flash-image', 'gemini-nano-banana-2.1'];
  if (!yourWorldEnabled() || process.env.ELDER_YOUR_WORLD_IMAGES !== 'true' ||
      !key || !secret || secret.length < 32 || !model || !models.includes(model) ||
      !Number.isInteger(limit) || limit < 1 || limit > 100) return null;
  return { key, secret, limit, model };
}

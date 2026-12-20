// A closed vocabulary: private names and reflections are never part of a prompt.
export const motifs = {
  lantern: 'a small weathered lantern with a warm light',
  river: 'a clear river bending between stones',
  stone: 'a single smooth grey river stone',
  door: 'a simple old wooden door',
  seed: 'a single seed resting on dark soil',
  path: 'a narrow earthen path',
} as const;
export type Motif = keyof typeof motifs;
export const isMotif = (x: unknown): x is Motif => typeof x === 'string' && Object.hasOwn(motifs, x);
export const isVisitId = (x: unknown): x is string => typeof x === 'string' && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(x);

export function privateText(value: unknown, max: number, multiline = false): string | null {
  if (typeof value !== 'string' || value.length > max) return null;
  if (/[\p{Cc}\p{Cf}]/u.test(multiline ? value.replace(/\r?\n/g, '') : value)) return null;
  return value.trim();
}

export function recallPrompt(motif: Motif | null): string {
  if (!motif) return '';
  return `\n\nYOUR WORLD: The seeker chose to carry the image of ${motifs[motif]} within this lineage. If a detail from what the seeker offered this time makes it fit, let the image return once in this whole reading as an ordinary literary detail in a new context. Do not repeat it if it already appeared in a previous portion of this reading. Do not invent that connection, force a resolution, or prescribe a fixed meaning. If it does not fit, leave it out. Do not mention prior events, claim memory of earlier words, assign an identity, imply a hidden force, make a prediction, or tell the seeker what the motif means. Do not claim protection, healing, diagnosis, or initiation, or combine traditions. Offer a question or image the seeker can leave or interpret for themselves.`;
}

export function imagePrompt(motif: Motif | null, scene: number): string {
  const settings = ['low warm light at early dawn', 'cool blue light at dusk', 'soft light just after rain'];
  return `Create one quiet photorealistic editorial photograph in landscape 4:3: ${motif ? motifs[motif] : 'a quiet natural landscape with no singled-out object'}, in ${settings[scene] ?? settings[0]}. Natural materials, believable light, subdued colors, tactile detail. No people, faces, religious iconography, writing, or lettering. This is an atmospheric illustration, not a portrait, revelation, prediction, or depiction of anyone’s real life.`;
}

export type Settings = { enabled: boolean; images: boolean };
export type WorldSymbol = { id: string; lineageKey: string; motif: Motif; label: string; sourceVisitId: string };
export type WorldCard = {
  visitId: string; lineageKey: string; title: string; text: string; date: string;
  motif: Motif | null; symbolId: string | null; reflection: string;
  image: 'none' | 'pending' | 'ready' | 'unavailable';
};
export type World = { settings: Settings; paid: boolean; imageService: boolean; symbols: WorldSymbol[]; cards: WorldCard[]; hasMore: boolean };

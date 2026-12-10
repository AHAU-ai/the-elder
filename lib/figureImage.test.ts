import assert from 'node:assert/strict';
import {
  findFigureCard,
  figureImageDataUrl,
  figureImageEnabled,
  figureImagePrompt,
  figureImageStubEnabled,
  stubFigureImage,
} from './figureImage';
import { LINEAGE_ARCHETYPES } from './archetypes';

const card = LINEAGE_ARCHETYPES.default.archetypes[0]; // The Wounded Healer

// Flags: exactly 'true' means on; anything else, including '1' and 'TRUE', is off.
assert.equal(figureImageEnabled({}), false);
assert.equal(figureImageEnabled({ FIGURE_IMAGE_ENABLED: '1' }), false);
assert.equal(figureImageEnabled({ FIGURE_IMAGE_ENABLED: 'TRUE' }), false);
assert.equal(figureImageEnabled({ FIGURE_IMAGE_ENABLED: 'true' }), true);
assert.equal(figureImageStubEnabled({}), false);
assert.equal(figureImageStubEnabled({ FIGURE_IMAGE_STUB: 'true' }), true);

// Catalog validation: exact card names only, in the lineage's own catalog.
assert.equal(findFigureCard('default', 'The Wounded Healer')?.name, card.name);
assert.equal(findFigureCard('maya', 'The Corn Seed')?.name, 'The Corn Seed');
assert.equal(findFigureCard('default', 'the wounded healer'), null, 'case must match');
assert.equal(findFigureCard('default', 'The Wounded Healer Jr.'), null, 'no partial matches');
assert.equal(findFigureCard('default', ''), null);
assert.equal(findFigureCard('default', null), null);
assert.equal(findFigureCard('default', 'x'.repeat(200)), null, 'over-long names rejected');
assert.equal(findFigureCard('maya', 'The Wounded Healer'), null, 'no cross-lineage leakage');

// Every card in every lineage is promptable (the amendment covers all lineages).
for (const [key, lineage] of Object.entries(LINEAGE_ARCHETYPES)) {
  for (const c of lineage.archetypes) {
    const p = figureImagePrompt(c);
    assert.ok(p.includes(c.name), `${key}/${c.name}: prompt names the figure`);
    assert.ok(p.includes(c.role), `${key}/${c.name}: prompt carries the role`);
  }
}

// The prompt inherits the landscape palette and keeps real-world religion out.
const prompt = figureImagePrompt(card);
assert.ok(prompt.includes('obsidian'), 'palette inherited from the marker landscapes');
assert.ok(prompt.includes('no watermark'), 'no watermarks');
assert.ok(/no symbols of any real-world religion/i.test(prompt), 'no religious iconography');
assert.ok(!prompt.includes(card.canonicalAnchor), 'no deity-naming narrative in the prompt');

// The stub is deterministic, valid base64 SVG, and marked as a stand-in.
const stubA = stubFigureImage(card);
const stubB = stubFigureImage(card);
assert.equal(stubA.mimeType, 'image/svg+xml');
assert.equal(stubA.base64, stubB.base64, 'deterministic');
const svg = Buffer.from(stubA.base64, 'base64').toString('utf8');
assert.ok(svg.startsWith('<svg'), 'decodes to SVG');
assert.ok(svg.includes(card.name), 'names the figure');
assert.ok(svg.includes('STUB'), 'unmistakably a stand-in');
assert.ok(figureImageDataUrl(stubA).startsWith('data:image/svg+xml;base64,'), 'data URL shape');

// XML escaping holds for a hostile card name.
const escaped = stubFigureImage({ ...card, name: '<script>"x"&\'' });
const escSvg = Buffer.from(escaped.base64, 'base64').toString('utf8');
assert.ok(!escSvg.includes('<script>'), 'name is XML-escaped');

console.log('figureImage.test.ts: all assertions passed');

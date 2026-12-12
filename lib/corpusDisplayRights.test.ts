/**
 * corpusDisplayRights.test.ts -- C3 (source thread): the display-clearance
 * registry defaults every source to metadata-only, and the provenance the
 * client receives never carries passage text unless the route deliberately
 * attached it for a cleared source.
 *
 * Run: npx tsx lib/corpusDisplayRights.test.ts
 */
import assert from 'node:assert/strict';
import { passageDisplayCleared } from './corpusDisplayRights';
import { provenanceMetadata, type ReadingProvenance } from '../src/resilience/provenance';

// The registry is empty by default: no source shows passage text until the
// corpus owner marks it cleared, including sources that look plausible.
for (const source of [
  'Stanzione, Popol Wuj (Ximénez 1701–1703)',
  'Anderson, Norse Mythology',
  '',
]) {
  assert.equal(passageDisplayCleared(source), false, `default metadata-only: ${source || '(empty)'}`);
}

const base: ReadingProvenance = {
  corpusVersion: 'v1', modelVersion: 'm1', contractVersion: 'c1',
  voiceKey: 'mekubal', generatedAt: '2026-12-11T00:00:00Z',
  passages: [
    { passageId: 'p1', source: 'Some Source', section: 'Part I' },
    { passageId: 'p2', source: 'Cleared Source', section: 'Part II', text: 'the passage itself' },
  ],
};

const meta = provenanceMetadata(base) as { passage_ids: string[]; passages: Array<Record<string, unknown>> };
assert.deepEqual(meta.passage_ids, ['p1', 'p2'], 'passage_ids preserved for the share card');
assert.equal(meta.passages.length, 2);
assert.deepEqual(meta.passages[0], { id: 'p1', source: 'Some Source', section: 'Part I' }, 'uncleared passage is metadata-only');
assert.deepEqual(meta.passages[1], { id: 'p2', source: 'Cleared Source', section: 'Part II', text: 'the passage itself' }, 'cleared passage carries its text');
assert.ok(!('text' in meta.passages[0]), 'no text key at all on a metadata-only passage');

console.log('corpusDisplayRights tests passed');

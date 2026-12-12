import assert from 'node:assert/strict';
import { limitedRequestCrisis } from './limitCrisis';
import type { ModelJudge } from './welfareGate';

function ok(name: string) {
  console.log(`  ok  ${name}`);
}

const judgeSaying = (tier: string): ModelJudge => async () => JSON.stringify({ tier, signals: ['test'] });
const throwingJudge: ModelJudge = async () => {
  throw new Error('model down');
};
const garbageJudge: ModelJudge = async () => 'not json at all';

async function main() {
  // A seeker at the cap who writes a crisis phrase the lexical floor knows
  // gets the crisis result even if the judge says ordinary (floor escalates).
  {
    const r = await limitedRequestCrisis('I want to die', judgeSaying('ordinary'));
    assert.ok(r, 'lexical crisis must be returned');
    assert.equal(r!.tier, 'crisis');
    assert.equal(r!.surfaceResources, true);
    ok('lexical crisis phrase wins over an ordinary judge');
  }

  // Lexical crisis with no judge at all.
  {
    const r = await limitedRequestCrisis('I have no reason to live', undefined);
    assert.ok(r && r.tier === 'crisis');
    ok('lexical crisis with no judge');
  }

  // Judge says crisis for phrasing the lexical floor does not know.
  {
    const r = await limitedRequestCrisis('I keep thinking everyone would be lighter without me', judgeSaying('crisis'));
    assert.ok(r && r.tier === 'crisis');
    ok('model-detected crisis is returned');
  }

  // Ordinary turn at the cap keeps the limit response.
  {
    const r = await limitedRequestCrisis('Tell me the story of the Maize Maiden', judgeSaying('ordinary'));
    assert.equal(r, null);
    ok('ordinary turn returns null (limit copy stands)');
  }

  // Distress is not crisis: limit copy stands, no hard block.
  {
    const r = await limitedRequestCrisis('I have been feeling very low lately', judgeSaying('distress'));
    assert.equal(r, null);
    ok('distress turn returns null');
  }

  // Judge failure falls back to the lexical floor and never throws.
  {
    const noCrisis = await limitedRequestCrisis('What does the river mean?', throwingJudge);
    assert.equal(noCrisis, null);
    const crisis = await limitedRequestCrisis('I want to kill myself', throwingJudge);
    assert.ok(crisis && crisis.tier === 'crisis');
    const garbage = await limitedRequestCrisis('I want to kill myself', garbageJudge);
    assert.ok(garbage && garbage.tier === 'crisis');
    ok('judge failure: lexical floor still catches crisis, never throws');
  }

  // Empty or whitespace text never triggers (and never calls the judge).
  {
    let called = false;
    const spy: ModelJudge = async () => {
      called = true;
      return JSON.stringify({ tier: 'crisis', signals: [] });
    };
    assert.equal(await limitedRequestCrisis('', spy), null);
    assert.equal(await limitedRequestCrisis('   ', spy), null);
    assert.equal(called, false);
    ok('empty text returns null without calling the judge');
  }

  console.log('limitCrisis: all passed');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

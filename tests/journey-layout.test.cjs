const { test } = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/journey-layout.js');

const rect = (top, height = 300) => ({ top, bottom: top + height, left: 800, right: 1200, width: 400, height });
const base = { viewportHeight: 900, scrollY: 0, maxScroll: 8000, rail: { x: 1424, top: 180, bottom: 720 } };

test('a spot centred on screen has full weight; far spots have none', () => {
  assert.equal(L.spotWeight(rect(300), 900), 1);
  assert.equal(L.spotWeight(rect(3000), 900), 0);
  const mid = L.spotWeight(rect(600), 900);
  assert.ok(mid > 0 && mid < 1);
});
test('the strongest spot leads', () => {
  const out = L.compute({ ...base, spots: [{ pose: 'split', rect: rect(700) }, { pose: 'frame', rect: rect(320) }] });
  assert.equal(out.primary.pose, 'frame');
  assert.equal(out.primary.weight, 1);
});
test('with no spot nearby the logo docks on the rail at the scroll progress', () => {
  const out = L.compute({ ...base, scrollY: 4000, spots: [{ pose: 'hero', rect: rect(-4000, 900) }] });
  assert.equal(out.primary, null);
  assert.equal(out.progress, 0.5);
  assert.deepEqual(out.rail, { x: 1424, y: 450 });
});
test('without a rail (phones) there is no dock position', () => {
  const out = L.compute({ ...base, rail: null, spots: [] });
  assert.equal(out.rail, null);
  assert.equal(out.progress, 0);
});
test('a page that cannot scroll reports zero progress', () => {
  assert.equal(L.compute({ ...base, maxScroll: 0, spots: [] }).progress, 0);
});

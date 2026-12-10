import test from 'node:test';
import assert from 'node:assert/strict';
import {
  create,
  defaults,
  step,
  metrics,
  approachCongestion,
  affectedBoundaryCells,
} from './engine.js';

for (const type of Object.keys(defaults)) {
  test(`${type} is deterministic and finite`, () => {
    const a = create(type, defaults[type]);
    const b = create(type, defaults[type]);
    for (let i = 0; i < 100; i++) {
      step(a);
      step(b);
    }
    assert.deepEqual(metrics(a), metrics(b));
    assert.ok(Object.values(metrics(a)).every(Number.isFinite));
    assert.equal(a.t, 100);
  });
}

test('firebreak remains intact and boundary cells stay valid', () => {
  const s = create('fire', defaults.fire);
  s.grid[311] = 0;
  for (let i = 0; i < 100; i++) step(s);
  assert.equal(s.grid[311], 0);
  const boundary = affectedBoundaryCells(s);
  assert.ok(boundary.length > 0);
});

test('drip uses less water than flood', () => {
  const a = create('water', defaults.water);
  const b = create('water', { ...defaults.water, irrigation: 'flood' });
  for (let i = 0; i < 100; i++) {
    step(a);
    step(b);
  }
  assert.ok(a.used < b.used);
});

test('traffic approach congestion stays bounded [0, 1]', () => {
  const s = create('traffic', { ...defaults.traffic, density: 95 });
  for (let i = 0; i < 80; i++) step(s);
  const corr = approachCongestion(s);
  assert.equal(corr.length, 4);
  assert.ok(corr.every((v) => v >= 0 && v <= 1));
});

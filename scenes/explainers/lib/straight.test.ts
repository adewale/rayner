import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, VMobject } from '../../../src/index.ts';
import { latLon, seenFrom } from '../../../explain/geo.ts';
import { checkStraight } from './straight.ts';

test('a projected line needs distinct ends, aligned anchors and straight handles', () => {
  const scene = new Scene({ async frame() {} });
  const check = () => checkStraight(scene, key => key === 'equator' ? 'is in the viewing plane' : undefined);
  assert.equal(check(), undefined);
  scene.add(seenFrom({
    body: { radius: 1, fill: '#fff', stroke: '#000' },
    parts: [{ kind: 'path', key: 'equator', color: '#000', lines: [[-20, 0, 20].map(lon => latLon(0, lon))] }],
  }, { kind: 'orthographic', pitch: 0, yaw: 0 }));
  assert.equal(check(), true);
  const piece = scene.find('equator');
  assert.ok(piece instanceof VMobject);
  const path = piece.subpaths[0]!;
  const original = path.slice();
  for (const index of [3, 7]) {
    path[index] = 0.1;
    assert.match(String(check()), /equator is in the viewing plane but drawn 0.100 off/);
    path.set(original);
  }
  path.set(path.slice(0, 2), path.length - 2);
  assert.match(String(check()), /collapsed/);
  path.set(original);
  assert.equal(check(), true);
});

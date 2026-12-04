import { densityTuning, layoutFromDefault, matchNodes, strongestChoices, toolbarLayoutOf, toolbarMode, toolbarPosition } from '../GraphControls';
import { parseStyleThresholds, styleForCount } from '../graphPresets';
import { minimapFrame } from '../GraphMinimap';

test('style by node count: cards up to the threshold, then the fallback (outline by default, one step only)', () => {
  const thresholds = parseStyleThresholds('{"card": 25, "bogus": 3, "outline": "x"}');
  expect(thresholds).toEqual({ card: 25 });
  expect(styleForCount('card', 25, thresholds)).toBe('card');
  expect(styleForCount('card', 26, thresholds)).toBe('outline');
  expect(styleForCount('card', 39, thresholds, 'solid')).toBe('solid');
  expect(styleForCount('outline', 500, { outline: 300 })).toBe('classic');
  expect(styleForCount('outline', 39, thresholds)).toBe('outline');
  expect(parseStyleThresholds('')).toEqual({});
});

test('toolbar: existing pages keep their buttons (basic), the former control panel becomes the full toolbar', () => {
  expect(toolbarMode(undefined, undefined)).toBe('basic');
  expect(toolbarMode(undefined, 'true')).toBe('full');
  expect(toolbarMode('on', undefined)).toBe('full');
  expect(toolbarMode('off', 'true')).toBe('off');
  expect(toolbarMode('basic', 'on')).toBe('basic');
  expect(toolbarPosition('bottom-left')).toBe('bottom-left');
  expect(toolbarPosition('middle')).toBe('top-right');
});

test('arrangements: three buttons, force/circle/grid count as free arrangement; layoutDefault maps onto layouts', () => {
  expect(toolbarLayoutOf('radial')).toBe('radial');
  expect(toolbarLayoutOf('breadthfirst')).toBe('hierarchical');
  expect(toolbarLayoutOf('cose')).toBe('free');
  expect(toolbarLayoutOf('manual')).toBe('free');
  expect(layoutFromDefault('hierarchical')).toBe('breadthfirst');
  expect(layoutFromDefault('free')).toBe('manual');
  expect(layoutFromDefault('auto')).toBeUndefined();
});

test('density: compact pulls together and shrinks, wide spreads; cards take gentler steps; the page factor stays the base', () => {
  const compact = densityTuning('compact', 'outline');
  const wide = densityTuning('wide', 'outline');
  expect(compact.distance).toBeLessThan(1);
  expect(compact.nodeScale).toBeLessThan(1);
  expect(wide.distance).toBeGreaterThan(1);
  expect(densityTuning('standard', 'card', 1.2)).toEqual({ distance: 1, spread: 1, nodeScale: 1.2 });
  expect(densityTuning('wide', 'card').distance).toBeLessThan(wide.distance);
});

test('find: captions containing the text, those starting with it first; strongest-connection choices keep the page limit', () => {
  const nodes = [{ id: 'm1', label: 'Demo Store 57' }, { id: 'x', label: 'Shop 57 Demo' }, { id: 'c', label: '4999-00-5' }];
  expect(matchNodes(nodes, 'demo').map(n => n.id)).toEqual(['m1', 'x']);
  expect(matchNodes(nodes, '  ')).toEqual([]);
  expect(matchNodes(nodes, '4999').map(n => n.id)).toEqual(['c']);
  expect(matchNodes(nodes, 'x').map(n => n.id)).toEqual(['x']); // by id as well
  expect(strongestChoices(0)).toEqual([10, 25, 0]);
  expect(strongestChoices(50)).toEqual([10, 25, 50, 0]);
});

test('overview map: the model box fits the map, a point maps there and back', () => {
  const f = minimapFrame({ x1: -100, y1: -50, w: 400, h: 100 }, 176, 116, 6);
  const p = f.toMap({ x: 300, y: 50 });
  expect(p.x).toBeCloseTo(170, 5);
  const back = f.toModel(p);
  expect(back.x).toBeCloseTo(300, 5);
  expect(back.y).toBeCloseTo(50, 5);
});

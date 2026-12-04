/**
 * The graph styles' rules, on their own:
 *  - an unknown or missing style is the classic drawing (old pages unchanged)
 *  - a status is told by SHAPE as well as colour (colour-blind safe)
 *  - toned type colours keep their contrast (glyph on the surface, white glyph on a disc)
 *  - radial placement never lets two cards overlap; the focus entity is the middle
 *  - card pictures escape and shorten what the data says
 */
import {
  cardSvg, edgeBends, fillTone, graphStyleName, presetLayers, radialPositions, radialRings, roundFlagSvg, statusLevel, statusMarkSvg,
  strokeTone, textChipSvg
} from '../graphPresets';

const luminance = (hex: string) => {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const LIGHT_SLOTS = ['#2a78d6', '#1baf7a', '#eda100', '#008300', '#4a3aa7', '#e34948', '#e87ba4', '#eb6834'];
const DARK_SLOTS = ['#3987e5', '#199e70', '#c98500', '#008300', '#9085e9', '#e66767', '#d55181', '#d95926'];

it('an unknown or missing style draws the classic graph', () => {
  expect(graphStyleName(undefined)).toBe('classic');
  expect(graphStyleName('')).toBe('classic');
  expect(graphStyleName('fancy')).toBe('classic');
  expect(graphStyleName(' Outline ')).toBe('outline');
  expect(graphStyleName('card')).toBe('card');
});

describe('status: words first, else the colour; the level picks the shape', () => {
  it('reads the usual words', () => {
    expect(statusLevel('rejected')).toBe('critical');
    expect(statusLevel('Confirmed failure')).toBe('critical');
    expect(statusLevel('down')).toBe('critical');
    expect(statusLevel('delayed')).toBe('warning');
    expect(statusLevel('degraded')).toBe('warning');
    expect(statusLevel('valid')).toBe('good');
    expect(statusLevel('approved')).toBe('good');
    // 'ok' only as a word: a token is no all-clear
    expect(statusLevel('token')).toBe('mark');
  });
  it('falls back to the hue of the mapped colour', () => {
    expect(statusLevel('class-a', '#c62828')).toBe('critical');
    expect(statusLevel('class-b', '#e67e22')).toBe('warning');
    expect(statusLevel('class-c', '#2e7d32')).toBe('good');
    expect(statusLevel('class-d', '#3366cc')).toBe('mark');
  });
  it('every level has its own shape, so red and green need not be told apart', () => {
    const shapes = (['critical', 'warning', 'good', 'mark'] as const).map(l => statusMarkSvg(l, '#777777', '#ffffff').replace(/#777777/g, ''));
    expect(new Set(shapes).size).toBe(4);
    expect(statusMarkSvg('warning', '#a2670f', '#fff')).toContain('<path d="M10 1.6');
    expect(statusMarkSvg('good', '#1c7a52', '#fff')).toContain('stroke="#fff" stroke-width="2"');
  });
});

describe('toned type colours', () => {
  it('glyphs and rings on the surface hold 3:1 for every palette slot, light and dark', () => {
    LIGHT_SLOTS.forEach(c => expect(contrast(strokeTone(c, 'light'), '#ffffff')).toBeGreaterThanOrEqual(3));
    DARK_SLOTS.forEach(c => expect(contrast(strokeTone(c, 'dark'), '#2b2b2b')).toBeGreaterThanOrEqual(3));
  });
  it('a filled disc keeps its white glyph legible (3:1) and is no neon', () => {
    [...LIGHT_SLOTS, ...DARK_SLOTS].forEach(c => {
      expect(contrast(fillTone(c, 'light'), '#ffffff')).toBeGreaterThanOrEqual(3);
      expect(contrast(fillTone(c, 'dark'), '#ffffff')).toBeGreaterThanOrEqual(3);
    });
  });
  it('a colour that is no colour falls back to a neutral', () => {
    expect(strokeTone('red', 'light')).toBe('#4a5058');
  });
});

describe('pictures', () => {
  it('a flag is a round chip clipped to a circle, never the rectangle', () => {
    const svg = roundFlagSvg('data:image/svg+xml;charset=utf-8,%3Csvg%3E', '#ffffff', '#e8e9ec');
    expect(svg).toContain('clip-path="url(#f)"');
    expect(svg).toContain('<clipPath id="f"><circle');
  });
  it('layers: glyph in the middle, chip lower right, status mark upper right', () => {
    const l = presetLayers({ url: 'g', kind: 'glyph' }, 'flag', 'mark')!;
    expect(l.images).toEqual(['g', 'flag', 'mark']);
    expect([l.xs[1], l.ys[1]]).toEqual(['100%', '100%']);
    expect([l.xs[2], l.ys[2]]).toEqual(['100%', '0%']);
    expect(presetLayers(null, null, null)).toBeNull();
  });
  it('a card escapes the name and shortens it to the card', () => {
    const svg = cardSvg({ width: 172, height: 44, name: '<script>alert(1)</script> store with a very long name indeed', sub: 'Leisure',
      color: '#3d5f8f', theme: { surface: '#fff', grid: '#e8e9ec', mode: 'light', ink: { primary: '#16181d', secondary: '#4a5058', muted: '#656c7a' } } });
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('&lt;script&gt;');
    expect(svg).toContain('…');
    expect(svg).toContain('Leisure');
  });
  it('a text chip is quiet: surface and hairline, not a dark block', () => {
    const svg = textChipSvg('vip', { surface: '#ffffff', grid: '#e8e9ec', ink: { primary: '#000000', secondary: '#4a5058', muted: '#656c7a' } });
    expect(svg).toContain('fill="#ffffff" stroke="#e8e9ec"');
    expect(svg).toContain('>VIP<');
  });
});

describe('edges', () => {
  it('parallel edges fan out on alternating sides; a single edge gets a gentle arc', () => {
    const bends = edgeBends([
      { id: 'a', source: 'x', target: 'y' }, { id: 'b', source: 'x', target: 'y' }, { id: 'c', source: 'x', target: 'y' }, { id: 'd', source: 'p', target: 'q' }
    ]);
    expect(new Set([bends.get('a'), bends.get('b'), bends.get('c')]).size).toBe(3);
    expect(Math.sign(bends.get('a')!)).toBe(-Math.sign(bends.get('b')!));
    expect(Math.abs(bends.get('d')!)).toBe(18);
  });
});

describe('radial layout', () => {
  const ids = ['hub', ...Array.from({ length: 13 }, (_, i) => `m${i}`), 'outer', 'lonely'];
  const edges = [...Array.from({ length: 13 }, (_, i) => ({ source: 'hub', target: `m${i}` })), { source: 'outer', target: 'm3' }];

  it('rings around the focus entity; unconnected nodes go outermost; without a focus the best connected node is the middle', () => {
    const rings = radialRings(ids, edges, ['hub']);
    expect(rings.get('hub')).toBe(3);
    expect(rings.get('m0')).toBe(2);
    expect(rings.get('outer')).toBe(1);
    expect(rings.get('lonely')).toBe(0);
    expect(radialRings(ids, edges, []).get('hub')).toBe(3);
  });

  it('no two cards overlap, the middle is at the origin, outer nodes hang beside their neighbour', () => {
    const rings = radialRings(ids, edges, ['hub']);
    const items = ids.map(id => ({ id, ring: rings.get(id)!, w: 172, h: 44 }));
    const pos = radialPositions(items, edges);
    expect(pos.get('hub')).toEqual({ x: 0, y: 0 });
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const a = pos.get(ids[i])!; const b = pos.get(ids[j])!;
        const apart = Math.abs(a.x - b.x) >= 172 || Math.abs(a.y - b.y) >= 44;
        expect(apart, `${ids[i]} / ${ids[j]}`).toBe(true);
      }
    }
    const m3 = pos.get('m3')!; const outer = pos.get('outer')!;
    // Same side of the middle as the node it hangs on
    expect(Math.sign(outer.x)).toBe(Math.sign(m3.x));
    expect(Math.hypot(outer.x, outer.y)).toBeGreaterThan(Math.hypot(m3.x, m3.y));
  });
});

describe('radial layout, crowded ring', () => {
  it('30 cards around the focus: staggered into two half-rings, still no overlap, and a smaller picture than one ring', () => {
    const ids = ['hub', ...Array.from({ length: 30 }, (_, i) => `n${i}`)];
    const edges = ids.slice(1).map(id => ({ source: 'hub', target: id }));
    const rings = radialRings(ids, edges, ['hub']);
    const items = ids.map(id => ({ id, ring: rings.get(id)!, w: 172, h: 44 }));
    const pos = radialPositions(items, edges);
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const a = pos.get(ids[i])!; const b = pos.get(ids[j])!;
        expect(Math.abs(a.x - b.x) >= 172 || Math.abs(a.y - b.y) >= 44, `${ids[i]} / ${ids[j]}`).toBe(true);
      }
    }
    const extent = Math.max(...ids.map(id => Math.abs(pos.get(id)!.x)));
    // one ring would need W * n / (0.707 * 2 pi) = 190 * 30 / 4.44 = 1283
    expect(extent).toBeLessThan(1283 * 0.85);
  });
});

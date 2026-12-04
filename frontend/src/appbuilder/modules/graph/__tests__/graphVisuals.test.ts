import {
  edgeCaption,
  edgeColor,
  edgeColorValue,
  focusIds,
  highlightColor,
  nodeBadge,
  nodeIconCandidates,
  nodeLayers,
  parseFieldList,
  parseMapping,
  parseSwitches,
  pickIcon,
  rangeDays,
  rangeFrom,
  tooltipRows,
  IconRules
} from '../graphVisuals';
import type { GraphEdge, GraphNode } from '../graphModel';

const node = (over: Partial<GraphNode> = {}): GraphNode => ({ id: 'n1', label: 'N1', degree: 1, data: {}, ...over });
const edge = (over: Partial<GraphEdge> = {}): GraphEdge => ({ id: 'e', source: 'a', target: 'b', data: {}, ...over });
const rules = (over: Partial<IconRules> = {}): IconRules => ({ enabled: true, mapping: {}, items: [], typeIcons: {}, groupItems: [], ...over });

describe('node icons: value -> type -> default', () => {
  it('draws nothing new while icons are off (old graphs stay circles)', () => {
    expect(nodeIconCandidates(node({ group: 'person', attrs: { icon: '0001' } }), rules({ enabled: false }))).toEqual([]);
  });

  it('tries the mapped value first, then the reference list entry, then the value itself, then the type and the default', () => {
    const n = node({ group: 'Store', attrs: { icon: 'P7' } });
    const r = rules({
      mapping: parseMapping('{"P7":"location"}'),
      items: [{ sourceValue: 'P7', displayValue: 'Leisure', iconName: 'FaDice', iconColor: '#aa0000' }],
      typeIcons: parseMapping({ store: 'store' }),
      groupItems: [{ sourceValue: 'Store', displayValue: 'Store', iconName: 'ShoppingBag' }],
      defaultIcon: 'unknown'
    });
    expect(nodeIconCandidates(n, r)).toEqual([
      { key: 'location', color: undefined },
      { key: 'FaDice', color: '#aa0000' },
      { key: 'P7', color: undefined },
      { key: 'store', color: undefined },
      { key: 'ShoppingBag', color: undefined },
      { key: 'Store', color: undefined },
      { key: 'unknown', color: undefined }
    ]);
  });

  it('a value without a picture falls through to the first key the library can draw', () => {
    const drawable = new Set(['person']);
    const picked = pickIcon(nodeIconCandidates(node({ group: 'person', attrs: { icon: 'no-such-thing' } }), rules()), key =>
      drawable.has(key) ? `url:${key}` : null
    );
    expect(picked).toEqual({ key: 'person', url: 'url:person' });
    expect(pickIcon([{ key: 'x' }], () => null)).toBeNull();
  });

  it('inactive reference entries are ignored', () => {
    const r = rules({ items: [{ sourceValue: 'a', displayValue: 'A', iconName: 'Old', isActive: false }] });
    expect(nodeIconCandidates(node({ attrs: { icon: 'a' } }), r).map(c => c.key)).toEqual(['a']);
  });
});

describe('badges', () => {
  const deps = { flagUrl: (c: unknown) => (String(c).toUpperCase() === 'ES' || String(c) === '724' ? 'flag:ES' : null), iconUrl: (k: string) => `icon:${k}` };
  it('a country value becomes its flag; something else no badge', () => {
    expect(nodeBadge(node({ attrs: { badge: 'es' } }), 'flag', deps)).toBe('flag:ES');
    expect(nodeBadge(node({ attrs: { badge: '724' } }), 'flag', deps)).toBe('flag:ES');
    expect(nodeBadge(node({ attrs: { badge: 'unknown' } }), 'flag', deps)).toBeNull();
    expect(nodeBadge(node(), 'flag', deps)).toBeNull();
  });
  it('text badges are short and escaped; icon badges name a library key', () => {
    const url = decodeURIComponent(nodeBadge(node({ attrs: { badge: '<b>vip&co' } }), 'text', deps)!);
    expect(url).toContain('&lt;B&gt;V');
    expect(url).not.toContain('<b>');
    expect(nodeBadge(node({ attrs: { badge: 'alert' } }), 'icon', deps)).toBe('icon:alert');
  });
});

describe('highlight', () => {
  it('maps values to glow colours case-insensitively; unmapped values do not glow', () => {
    const colors = parseMapping({ Rejected: '#ff0000', alerted: '#ffaa00', bad: 'red; x' });
    expect(highlightColor(node({ attrs: { highlight: 'REJECTED' } }), colors, '#000000')).toBe('#ff0000');
    expect(highlightColor(node({ attrs: { highlight: 'valid' } }), colors, '#000000')).toBeNull();
    // A value that is no colour never reaches the drawing
    expect(highlightColor(node({ attrs: { highlight: 'bad' } }), colors, '#000000')).toBeNull();
  });
  it('without a mapping every true-ish value glows in the default colour', () => {
    expect(highlightColor(node({ attrs: { highlight: '1' } }), {}, '#d00000')).toBe('#d00000');
    expect(highlightColor(node({ attrs: { highlight: 'yes' } }), {}, '#d00000')).toBe('#d00000');
    ['0', 'false', 'No', ''].forEach(v => expect(highlightColor(node({ attrs: { highlight: v } }), {}, '#d00000')).toBeNull());
  });
  it('focus ids ignore placeholders that stayed unfilled', () => {
    expect(Array.from(focusIds('acct_1, acct_2'))).toEqual(['acct_1', 'acct_2']);
    expect(focusIds('${param.userId}').size).toBe(0);
  });
  it('layers are drawn glow, icon, badge, all inside the node box - and a node without any keeps no picture', () => {
    expect(nodeLayers(null, null, null)).toBeNull();
    // A glowing plain circle has no picture layers (it gets an underlay halo)
    expect(nodeLayers('glow', null, null)).toBeNull();
    const l = nodeLayers('glow', 'icon', 'badge')!;
    expect(l.images).toEqual(['glow', 'icon', 'badge']);
    expect(l.box).toBeGreaterThan(1);
    expect(l.widths[0]).toBe('100%');
    expect(parseFloat(l.widths[1])).toBeCloseTo(100 / l.box, 0);
    const plain = nodeLayers(null, 'icon', 'badge')!;
    expect(plain.box).toBe(1);
    [...plain.xs, ...plain.ys, ...l.xs, ...l.ys].forEach(p => {
      expect(parseFloat(p)).toBeGreaterThanOrEqual(0);
      expect(parseFloat(p)).toBeLessThanOrEqual(100);
    });
  });
});

describe('edges', () => {
  it('a merged edge takes the most important colour value (later mapping entries win)', () => {
    const order = ['approved', 'pending', 'rejected'];
    expect(edgeColorValue(['approved', 'rejected', 'pending'], order)).toBe('rejected');
    expect(edgeColorValue(['approved'], order)).toBe('approved');
    expect(edgeColorValue(['other'], order)).toBe('other');
  });
  it('colours come from the inline mapping first, then the reference list', () => {
    const colors = parseMapping('{"approved":"#2e7d32","pending":"#e67e22","rejected":"#c62828"}');
    const order = Object.keys(colors);
    expect(edgeColor(edge({ colorValues: ['approved', 'rejected'] }), colors, order, [])).toBe('#c62828');
    const items = [{ sourceValue: 'D', displayValue: 'Pending', backgroundColor: '#123456' }];
    expect(edgeColor(edge({ colorValues: ['D'] }), {}, [], items)).toBe('#123456');
    expect(edgeColor(edge({ colorValues: [] }), colors, order, [])).toBeUndefined();
  });
  it('currency captions show the sum of the merged rows, formatted', () => {
    const e = edge({ label: '50', labelSum: 166, currency: 'USD' });
    expect(edgeCaption(e, 'currency')).toMatch(/\$\s?166/);
    expect(edgeCaption(e, 'currency', 'EUR')).toMatch(/€\s?166|166/);
    expect(edgeCaption(edge({ label: 'owns' }), undefined)).toBe('owns');
    expect(edgeCaption(edge({ label: '1234.5', labelSum: 1234.5 }), 'number')).toMatch(/^1.234\.5$/);
  });
});

describe('tooltips', () => {
  it('a target node reads the target column; empty values are left out; t: labels are resolved', () => {
    const specs = parseFieldList(
      '[{"field":"source_country","targetField":"target_country","label":"t:country"},{"field":"cost","format":"currency","currency":"EUR"},{"field":"missing"}]'
    );
    const row = { source_country: 'US', target_country: 'CA', cost: 12 };
    const rows = tooltipRows(specs, row, 'target', l => l.replace('t:', 'T-'));
    expect(rows[0]).toEqual({ label: 'T-country', value: 'CA' });
    expect(rows[1].value).toMatch(/12/);
    expect(rows).toHaveLength(2);
    expect(tooltipRows(specs, row, 'source', l => l)[0].value).toBe('US');
  });
  it('broken JSON configures nothing instead of breaking the tile', () => {
    expect(parseFieldList('[{')).toEqual([]);
    expect(parseMapping('nope')).toEqual({});
  });
});

describe('viewer switches and date range', () => {
  it('options as text or list; invalid parameter names are dropped', () => {
    expect(parseSwitches('[{"param":"orders","label":"Orders","options":"current=Current, all=All"},{"param":"1bad","options":"a"}]')).toEqual([
      {
        param: 'orders',
        label: 'Orders',
        options: [
          { value: 'current', label: 'Current' },
          { value: 'all', label: 'All' }
        ]
      }
    ]);
    expect(parseSwitches([{ param: 'show', options: [{ value: 'all' }, { value: 'intercepted', label: 'Intercepted' }] }])[0].options).toEqual([
      { value: 'all', label: 'all' },
      { value: 'intercepted', label: 'Intercepted' }
    ]);
  });
  it('from/to/days stay consistent (both days included)', () => {
    expect(rangeDays('2026-07-31', '2026-07-31')).toBe(1);
    expect(rangeDays('2026-07-01', '2026-07-31')).toBe(31);
    expect(rangeDays('2026-08-01', '2026-07-31')).toBeNull();
    expect(rangeFrom('2026-07-31', 7)).toBe('2026-07-25');
    expect(rangeFrom('2026-03-01', 2)).toBe('2026-02-28');
    expect(rangeFrom('x', 2)).toBeNull();
  });
});

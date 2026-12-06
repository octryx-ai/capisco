import { forgetIconLibrary, iconGlyph, iconUrl, placeSvgRoot, subscribeIconLibrary } from '../iconLibrary';
import { builtinKey, builtinIconInfo, BUILTIN_ICON_KEYS } from '../builtinIcons';

/** Icon names of the icon picker (Lucide) render asynchronously; the picture they become must be valid SVG. */
const svgOf = (url: string): string => decodeURIComponent(url.replace(/^data:image\/svg\+xml;charset=utf-8,/, ''));
const parses = (svg: string): boolean => !new DOMParser().parseFromString(svg, 'image/svg+xml').querySelector('parsererror');
/** Resolves with the first non-null answer of `read`, re-asked on every library notification. */
const arrived = <T,>(read: () => T | null): Promise<T> => new Promise(resolve => {
  const stop = subscribeIconLibrary(() => {
    const value = read();
    if (value !== null) {
      stop();
      resolve(value);
    }
  });
});

beforeEach(() => {
  forgetIconLibrary();
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => [] })));
});
afterEach(() => vi.unstubAllGlobals());

it('replaces the size of the root element instead of repeating it', () => {
  const placed = placeSvgRoot('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24"><path d="M1 1"/></svg>', 'width="128" height="128"');
  expect(placed).toBe('<svg width="128" height="128" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M1 1"/></svg>');
  expect(parses(placed)).toBe(true);
});

it('a Lucide name drawn in a node becomes a valid bare glyph', async () => {
  expect(iconGlyph('Lightbulb', '#336699')).toBeNull();
  const glyph = await arrived(() => iconGlyph('Lightbulb', '#336699'));
  expect(glyph.kind).toBe('glyph');
  const svg = svgOf(glyph.url);
  expect(svg.match(/\swidth="/g)).toHaveLength(1);
  expect(parses(svg)).toBe(true);
});

it('a Lucide name on a disc becomes a valid picture', async () => {
  expect(iconUrl('Lightbulb', '#336699')).toBeNull();
  const svg = svgOf(await arrived(() => iconUrl('Lightbulb', '#336699')));
  expect(parses(svg)).toBe(true);
});

it('ships generic site, equipment and goods icons, also under their picker names', () => {
  ['factory', 'cog', 'line', 'warehouse', 'wrench', 'gauge', 'lamp', 'candle', 'gift'].forEach(key => {
    expect(BUILTIN_ICON_KEYS).toContain(key);
    expect(builtinIconInfo(key)?.label).toBeTruthy();
  });
  expect(builtinKey('Factory')).toBe('factory');
  expect(builtinKey('Cog')).toBe('cog');
  expect(builtinKey('Gift')).toBe('gift');
  expect(builtinKey('lighting')).toBe('lamp');
  expect(iconGlyph('Lamp', '#336699')?.kind).toBe('glyph');
});

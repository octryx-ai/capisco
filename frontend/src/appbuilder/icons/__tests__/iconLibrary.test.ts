import { builtinIconUrl, BUILTIN_ICONS, withIntrinsicSize } from '../builtinIcons';
import { forgetIconLibrary, iconUrl, knownIconKeys, loadIconLibrary } from '../iconLibrary';

/**
 * Icon keys resolve uploaded -> built-in -> icon name. The uploaded set comes
 * from the backend in one request; an upload under a built-in key replaces it.
 */
const uploads = [
  { key: 'card', contentType: 'image/png', dataUrl: 'data:image/png;base64,AAAA' },
  {
    key: 'my-own',
    contentType: 'image/svg+xml',
    dataUrl: 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 16"><rect/></svg>')
  },
  // Rows that are not pictures never reach a drawing
  { key: 'evil', contentType: 'text/html', dataUrl: 'javascript:alert(1)' }
];

beforeEach(() => {
  forgetIconLibrary();
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: true, json: async () => uploads }))
  );
});
afterEach(() => vi.unstubAllGlobals());

it('every built-in picture is a self-contained SVG data URL; aliases find them', () => {
  for (const key of Object.keys(BUILTIN_ICONS)) {
    const url = builtinIconUrl(key)!;
    expect(url.startsWith('data:image/svg+xml')).toBe(true);
    expect(decodeURIComponent(url)).not.toMatch(/href="http|<script/);
  }
  expect(builtinIconUrl('Store')).toBe(builtinIconUrl('shop'));
  expect(builtinIconUrl('nothing')).toBeNull();
});

it('before the library answered built-in pictures are used; afterwards uploads replace them', async () => {
  expect(iconUrl('card')).toBe(builtinIconUrl('card'));
  await loadIconLibrary();
  expect(iconUrl('CARD')).toBe('data:image/png;base64,AAAA');
  // An uploaded SVG without a size gets one, so a canvas draws it undistorted
  expect(decodeURIComponent(iconUrl('my-own')!)).toContain('<svg width="128" height="64"');
  expect(iconUrl('evil')).toBeNull();
  expect(knownIconKeys()).toContain('my-own');
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('text that cannot be an icon name is never rendered as one', async () => {
  await loadIconLibrary();
  expect(iconUrl('<svg onload=x>')).toBeNull();
  expect(iconUrl('')).toBeNull();
});

it('a failed load does not break drawing and is not retried per node', async () => {
  forgetIconLibrary();
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) }))
  );
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  await loadIconLibrary();
  expect(iconUrl('shop')).toBe(builtinIconUrl('shop'));
  iconUrl('device');
  iconUrl('person');
  expect(fetch).toHaveBeenCalledTimes(1);
  warn.mockRestore();
});

it('pictures without an intrinsic size get one from their viewBox; sized ones stay untouched', () => {
  expect(withIntrinsicSize('<svg viewBox="0 0 512 512"><path/></svg>')).toBe('<svg width="128" height="128" viewBox="0 0 512 512"><path/></svg>');
  expect(withIntrinsicSize('<?xml version="1.0"?><svg viewBox="0 0 640 480"/>')).toContain('<svg width="128" height="96"');
  const sized = '<svg width="10" height="10"/>';
  expect(withIntrinsicSize(sized)).toBe(sized);
  expect(decodeURIComponent(builtinIconUrl('card')!)).toContain('width="128"');
});

describe('the line set is the default; the illustrated set only on request', () => {
  it('every built-in key has a line icon in the same stroke, and its picture carries no colour of its own', async () => {
    const { LINE_ICONS, LINE_STROKE, lineGlyphSvg } = await import('../lineIcons');
    for (const key of Object.keys(BUILTIN_ICONS)) expect(LINE_ICONS[key], key).toBeTruthy();
    for (const key of Object.keys(LINE_ICONS)) {
      const svg = lineGlyphSvg(key, '#123456')!;
      expect(svg).toContain(`stroke-width="${LINE_STROKE}"`);
      // Only the caller's stroke colour; no fills or colours baked into a glyph
      expect(svg.match(/#[0-9a-f]{6}/gi)).toEqual(['#123456']);
    }
  });
  it('a built-in key draws its line picture unless a page asks for the illustrated one', () => {
    expect(decodeURIComponent(iconUrl('games', '#3d5f8f')!)).toContain('stroke="#3d5f8f"');
    expect(iconUrl('games', '#3d5f8f', 'illustrated')).toBe('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(BUILTIN_ICONS['games'].svg));
    // A key only the line set knows stays a line picture in the illustrated set
    expect(decodeURIComponent(iconUrl('address', '#3d5f8f', 'illustrated')!)).toContain('stroke="#3d5f8f"');
  });
  it('a glyph for a drawn disc: the bare line icon stroked as asked; uploads stay full pictures', async () => {
    const { iconGlyph } = await import('../iconLibrary');
    const g = iconGlyph('shop', '#ffffff')!;
    expect(g.kind).toBe('glyph');
    expect(decodeURIComponent(g.url)).toContain('stroke="#ffffff"');
    expect(decodeURIComponent(g.url)).not.toContain('<circle cx="32"');
    expect(iconGlyph('flagged', '#000000', 'illustrated')!.kind).toBe('picture');
    await loadIconLibrary();
    expect(iconGlyph('card', '#ffffff')).toEqual({ url: 'data:image/png;base64,AAAA', kind: 'picture' });
  });
});

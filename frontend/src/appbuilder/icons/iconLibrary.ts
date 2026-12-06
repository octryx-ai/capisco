import { useEffect, useState } from 'react';
import { getAuthHeaders, getBackendUrl } from '../utils/backend';
import { BUILTIN_ALIASES, BUILTIN_ICONS, BUILTIN_ICON_KEYS, IconSet, builtinIconUrl, builtinKey, svgDataUrl, withIntrinsicSize } from './builtinIcons';
import { LINE_ICONS, LINE_STROKE, lineGlyphSvg } from './lineIcons';
import { countryFlagUrl } from '../components/country/CountryValue';

/**
 * The icon library maps an icon KEY to a picture: administrator uploads first (also replacing built-ins), then the
 * built-in line set (or the illustrated set on request), then any Lucide/Font Awesome/react-icons name drawn on a
 * coloured disc. Uploads are fetched once per session as data URLs, so canvas renderers need no authenticated image
 * request.
 */

export interface UploadedIcon {
  key: string;
  label?: string;
  contentType: string;
  dataUrl: string;
  sizeBytes?: number;
  updatedAt?: string;
  updatedBy?: string;
}

/** A key as stored: lowercase letters, digits, '.', '_' and '-', 1..64 characters. */
export const ICON_KEY = /^[a-z0-9][a-z0-9._-]{0,63}$/;

let uploaded: Map<string, UploadedIcon> | null = null;
let pending: Promise<Map<string, UploadedIcon>> | null = null;
let failedAt = 0;
const glyphs = new Map<string, string | null>();
const glyphPending = new Set<string>();
const subscribers = new Set<() => void>();
const notify = () => subscribers.forEach(cb => cb());

/** Called when uploaded icons or rendered glyphs arrive, so drawings can refresh. */
export const subscribeIconLibrary = (cb: () => void): (() => void) => {
  subscribers.add(cb);
  return () => {
    subscribers.delete(cb);
  };
};

/** Drops the cached uploads (after the library page saved or deleted one, and in tests). */
export const forgetIconLibrary = (): void => {
  uploaded = null;
  pending = null;
  failedAt = 0;
  glyphs.clear();
  glyphPending.clear();
  notify();
};

export const loadIconLibrary = (): Promise<Map<string, UploadedIcon>> => {
  if (uploaded) return Promise.resolve(uploaded);
  if (pending) return pending;
  // A failed load is retried after a short pause, never once per drawn node.
  if (failedAt && Date.now() - failedAt < 2000) return Promise.resolve(new Map());
  pending = fetch(`${getBackendUrl()}/api/appbuilder/icons`, { headers: getAuthHeaders(false), credentials: 'include' })
    .then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
    .then((rows: UploadedIcon[]) => {
      const map = new Map<string, UploadedIcon>();
      (Array.isArray(rows) ? rows : []).forEach(row => {
        if (row && ICON_KEY.test(String(row.key)) && /^data:image\//.test(String(row.dataUrl)))
          map.set(row.key, { ...row, dataUrl: sizedDataUrl(row.dataUrl) });
      });
      uploaded = map;
      pending = null;
      failedAt = 0;
      notify();
      return map;
    })
    .catch((e: unknown) => {
      console.warn('Icon library could not be loaded:', e);
      pending = null;
      failedAt = Date.now();
      return new Map<string, UploadedIcon>();
    });
  return pending;
};

/** An uploaded SVG gets an intrinsic size (see withIntrinsicSize); other pictures stay as they are. */
const sizedDataUrl = (url: string): string => {
  const m = /^data:image\/svg\+xml;base64,(.*)$/.exec(url);
  if (!m) return url;
  try {
    const text = decodeURIComponent(escape(atob(m[1])));
    return svgDataUrl(withIntrinsicSize(text));
  } catch {
    return url;
  }
};

/** The uploaded icons known so far (empty until the first load answered). */
export const uploadedIcons = (): UploadedIcon[] => Array.from(uploaded?.values() || []);

/** Every key a page can name: uploaded ones and the built-in pictures (for suggestions). */
export const knownIconKeys = (): string[] => Array.from(new Set([...uploadedIcons().map(i => i.key), ...BUILTIN_ICON_KEYS])).sort();

/** The root <svg> with its own size and position replaced by `attrs`: a repeated attribute makes the picture invalid. */
export const placeSvgRoot = (markup: string, attrs: string): string =>
  markup.replace(/^<svg\b([^>]*)>/, (_whole, rest: string) => `<svg ${attrs}${rest.replace(/\s(?:width|height|x|y)="[^"]*"/g, '')}>`);

const glyphCacheKey = (spec: string, color: string, bare = false) => `${spec}\u0000${color}${bare ? '\u0000bare' : ''}`;

/**
 * Renders an App Builder icon name (Lucide / Font Awesome / react-icons) as a
 * white glyph on a disc of the given colour. Loaded on first use only: the
 * server renderer and the icon sets stay out of pages that never need them.
 */
const renderGlyph = (spec: string, color: string, bare = false): void => {
  const id = glyphCacheKey(spec, color, bare);
  if (glyphs.has(id) || glyphPending.has(id)) return;
  glyphPending.add(id);
  Promise.all([import('react'), import('react-dom/server'), import('../utils/AppIcon')])
    .then(([React, server, icons]) => {
      const resolved = icons.resolveIcon(spec);
      if (!resolved.Component) {
        glyphs.set(id, null);
        return;
      }
      const ink = bare ? color : '#ffffff';
      const inner = server.renderToStaticMarkup(
        React.createElement(
          resolved.Component as any,
          resolved.source === 'lucide' ? { size: 32, color: ink, strokeWidth: bare ? LINE_STROKE : 2.2 } : { size: 32, style: { color: ink } }
        )
      );
      if (bare) {
        // Only the glyph, sized like the built-in line icons
        glyphs.set(id, svgDataUrl(placeSvgRoot(inner, 'width="128" height="128"').replace(/currentColor/g, ink)));
        return;
      }
      const placed = placeSvgRoot(inner, 'x="16" y="16" width="32" height="32"').replace(/currentColor/g, '#ffffff');
      glyphs.set(
        id,
        svgDataUrl(
          `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="${color}"/>${placed}</svg>`
        )
      );
    })
    .catch(() => {
      glyphs.set(id, null);
    })
    .finally(() => {
      glyphPending.delete(id);
      notify();
    });
};

const SAFE_COLOR = /^#[0-9a-f]{3,8}$/i;

/**
 * The picture for an icon key, or null while it is not available yet (subscribers are notified when it is). `color`
 * strokes the line icon and tints its disc; `set` picks the built-in family, 'line' (default) or 'illustrated'.
 */
export const iconUrl = (key: unknown, color?: string, set: IconSet = 'line'): string | null => {
  const spec = String(key ?? '').trim();
  if (!spec) return null;
  const lower = spec.toLowerCase();
  if (uploaded === null) void loadIconLibrary();
  const own = uploaded?.get(lower) || uploaded?.get(BUILTIN_ALIASES[lower] || '');
  if (own) return own.dataUrl;
  const given = color && SAFE_COLOR.test(color) ? color : undefined;
  const builtin = builtinIconUrl(lower, set, given);
  if (builtin) return builtin;
  // Only names that can be icon component names reach the renderer.
  if (!/^[A-Za-z][A-Za-z0-9 _-]{1,60}$/.test(spec)) return null;
  const disc = given || '#5b6178';
  const id = glyphCacheKey(spec, disc);
  if (glyphs.has(id)) return glyphs.get(id) || null;
  renderGlyph(spec, disc);
  return null;
};

/** What a node draws inside its own shape: a bare line glyph (stroked by the caller's colour) or a full picture. */
export interface IconGlyph {
  url: string;
  kind: 'glyph' | 'picture';
}

const lineGlyphs = new Map<string, string>();

/**
 * The icon of a key for a widget that draws its own disc or card around it: the bare line glyph stroked in `stroke`.
 * Uploads and the illustrated set come back as full pictures with their own colours; null when nothing draws the key
 * yet.
 */
export const iconGlyph = (key: unknown, stroke: string, set: IconSet = 'line'): IconGlyph | null => {
  const spec = String(key ?? '').trim();
  if (!spec) return null;
  const lower = spec.toLowerCase();
  if (uploaded === null) void loadIconLibrary();
  const own = uploaded?.get(lower) || uploaded?.get(BUILTIN_ALIASES[lower] || '');
  if (own) return { url: own.dataUrl, kind: 'picture' };
  const ink = SAFE_COLOR.test(stroke) ? stroke : '#4a5058';
  const k = builtinKey(lower);
  if (k) {
    if (set === 'illustrated' && BUILTIN_ICONS[k]) return { url: builtinIconUrl(k, 'illustrated')!, kind: 'picture' };
    if (LINE_ICONS[k]) {
      const id = `${k}\u0000${ink}`;
      let url = lineGlyphs.get(id);
      if (!url) {
        url = svgDataUrl(lineGlyphSvg(k, ink)!);
        lineGlyphs.set(id, url);
      }
      return { url, kind: 'glyph' };
    }
  }
  if (!/^[A-Za-z][A-Za-z0-9 _-]{1,60}$/.test(spec)) return null;
  const id = glyphCacheKey(spec, ink, true);
  if (glyphs.has(id)) {
    const url = glyphs.get(id);
    return url ? { url, kind: 'glyph' } : null;
  }
  renderGlyph(spec, ink, true);
  return null;
};

const flags = new Map<string, string | null>();

/**
 * The flag of a country code as a sized data URL (the shipped flag files carry
 * no intrinsic size, see withIntrinsicSize). Fetched once per country; null
 * until it is here (subscribers are notified) or when the value is no country.
 */
export const flagIconUrl = (raw: unknown): string | null => {
  const url = countryFlagUrl(raw);
  if (!url) return null;
  if (flags.has(url)) return flags.get(url) || null;
  flags.set(url, null);
  fetch(url)
    .then(r => (r.ok ? r.text() : Promise.reject(new Error(`HTTP ${r.status}`))))
    .then(text => {
      if (/<svg\b/i.test(text) && !/<script/i.test(text)) flags.set(url, svgDataUrl(withIntrinsicSize(text)));
    })
    .catch(() => {
      flags.set(url, url);
    })
    .finally(notify);
  return null;
};

/** Re-renders the caller when uploads or glyphs arrive; returns a version number to put into memo dependencies. */
export const useIconLibraryVersion = (): number => {
  const [version, setVersion] = useState(0);
  useEffect(() => subscribeIconLibrary(() => setVersion(v => v + 1)), []);
  return version;
};

// ------------------------------------------------------------ administration

const api = () => `${getBackendUrl()}/api/appbuilder/icons`;

const problem = async (r: Response): Promise<Error> => {
  try {
    const body = await r.json();
    return new Error(body?.error || body?.message || `HTTP ${r.status}`);
  } catch {
    return new Error(`HTTP ${r.status}`);
  }
};

/** Uploads (or replaces) an icon. Administrators only - the server checks. */
export const saveIcon = async (key: string, label: string, file: File): Promise<UploadedIcon> => {
  const form = new FormData();
  form.append('file', file);
  form.append('label', label);
  const r = await fetch(`${api()}/${encodeURIComponent(key)}`, { method: 'PUT', headers: getAuthHeaders(false), body: form, credentials: 'include' });
  if (!r.ok) throw await problem(r);
  const saved = await r.json();
  forgetIconLibrary();
  return saved;
};

export const deleteIcon = async (key: string): Promise<void> => {
  const r = await fetch(`${api()}/${encodeURIComponent(key)}`, { method: 'DELETE', headers: getAuthHeaders(false), credentials: 'include' });
  if (!r.ok && r.status !== 404) throw await problem(r);
  forgetIconLibrary();
};

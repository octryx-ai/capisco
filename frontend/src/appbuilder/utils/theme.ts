import { validFormatProfiles, FormatProfiles, DetailTableStyle, validDetailStyle } from './formatProfiles';
import { useEffect, useState } from 'react';
import axios from 'axios';
import { contrastRatio, textOnBackground } from './contrast';

/**
 * The active AppBuilder theme: design tokens applied to the canvas as CSS
 * variables in the editor and the viewer. Widgets (including custom widgets)
 * can use var(--apb-primary) and friends; base values such as
 * the page background and text colour take effect directly.
 */
export interface ThemeTokens {
  formatProfiles?: FormatProfiles;
  detailTableStyle?: DetailTableStyle;
  referenceRadius?: string;
  referenceIconSize?: string;
  referenceFillStrength?: string;
  referenceBorderStrength?: string;
  mutedColor?: string;
  surfaceSunken?: string;
  headerBackground?: string;
  headerText?: string;
  sidebarBackground?: string;
  sidebarText?: string;
  shellBorder?: string;
  navigationSurface?: string;
  navigationHover?: string;
  timelineColor?: string;
  plannedColor?: string;
  concernBackground?: string;
  concernText?: string;
  concernBorder?: string;
  supportBackground?: string;
  supportText?: string;
  supportBorder?: string;
  noticeBackground?: string;
  noticeText?: string;
  noticeBorder?: string;
  mapBackground?: string;
  mapLand?: string;
  mapStroke?: string;
  mapLabel?: string;
  country1?: string;
  country2?: string;
  country3?: string;
  country4?: string;
  country5?: string;
  badgeBackground?: string;
  badgeText?: string;
  blueBackground?: string;
  blueText?: string;
  tealBackground?: string;
  tealText?: string;
  amberBackground?: string;
  amberText?: string;
  primaryColor?: string;
  pageBackground?: string;
  surfaceColor?: string;
  textColor?: string;
  headingColor?: string;
  borderColor?: string;
  borderRadius?: string;
  fontFamily?: string;
  /** Comma-separated series colours for charts; empty = the built-in palette. */
  chartPalette?: string;
}

/** Parses the comma-separated chart palette into a colour list (empty = no setting). */
export const parseChartPalette = (value?: string): string[] =>
  (value || '')
    .split(',')
    .map(c => c.trim())
    .filter(c => /^#?[0-9a-fA-F]{3,8}$|^[a-zA-Z]+$|^rgb/.test(c));

export type ThemeScalarKey = Exclude<keyof ThemeTokens, 'formatProfiles' | 'detailTableStyle'>;

export const DEFAULT_TOKENS: ThemeTokens = {
  primaryColor: '#2f5ba8',
  pageBackground: '#f9fafb',
  surfaceColor: '#ffffff',
  textColor: '#16181d',
  headingColor: '#16181d',
  borderColor: '#e8e9ec',
  borderRadius: 'var(--apb-radius)',
  fontFamily: '',
  chartPalette: '',
  referenceRadius: '4px',
  referenceIconSize: '14px',
  referenceFillStrength: '10',
  referenceBorderStrength: '32'
};

const getBackendUrl = () => process.env.REACT_APP_BACKEND_URL || 'http://localhost:8081';
const authHeaders = () => ({
  headers: { Authorization: localStorage.getItem('auth_token') || '' }
});

let cachedTokens: ThemeTokens | null | undefined; // undefined = not loaded yet

/**
 * The request in flight, so components mounting at once share one theme request instead of each sending their own.
 */
let running: Promise<ThemeTokens | null> | null = null;

export const fetchActiveThemeTokens = async (): Promise<ThemeTokens | null> => {
  if (running) return running;
  running = reallyLoad().finally(() => {
    running = null;
  });
  return running;
};

const reallyLoad = async (): Promise<ThemeTokens | null> => {
  try {
    const resp = await axios.get(`${getBackendUrl()}/api/appbuilder/theme/active`, authHeaders());
    if (resp.status === 204 || !resp.data) return null;
    const tokens = JSON.parse(resp.data.tokens || '{}');
    return tokens && typeof tokens === 'object' ? tokens : null;
  } catch (e) {
    return null;
  }
};

/** Returns the active tokens (loaded once per page; the 'appbuilder-theme-changed' event reloads). */
export const useActiveTheme = (): ThemeTokens | null => {
  const [tokens, setTokens] = useState<ThemeTokens | null>(cachedTokens ?? null);

  useEffect(() => {
    const load = async () => {
      cachedTokens = await fetchActiveThemeTokens();
      setTokens(cachedTokens);
    };
    if (cachedTokens === undefined) load();
    const reload = () => {
      cachedTokens = undefined;
      load();
    };
    document.addEventListener('appbuilder-theme-changed', reload);
    return () => document.removeEventListener('appbuilder-theme-changed', reload);
  }, []);

  return tokens;
};

export const WORKBENCH_TOKENS: ThemeTokens = {
  ...DEFAULT_TOKENS,
  primaryColor: '#315fe8',
  pageBackground: '#f5f7fa',
  textColor: '#25364a',
  headingColor: '#152438',
  // eslint-disable-next-line house/no-loose-chrome -- Approved workbench preset default, exposed as an editable token.
  borderColor: '#dfe6ed',
  // eslint-disable-next-line house/no-loose-chrome -- Approved workbench preset default, exposed as an editable token.
  borderRadius: '4px',
  mutedColor: '#65758a',
  surfaceSunken: '#f5f7fa',
  headerBackground: '#153450',
  headerText: '#e8f0f7',
  sidebarBackground: '#153450',
  sidebarText: '#e8f0f7',
  shellBorder: '#284961',
  navigationSurface: '#1c415e',
  navigationHover: '#284e6c',
  timelineColor: '#153450',
  plannedColor: '#54738e',
  concernBackground: '#fff3e6',
  concernText: '#a94314',
  concernBorder: '#f2d7bc',
  supportBackground: '#e7f5f7',
  supportText: '#00647a',
  supportBorder: '#cce6e8',
  noticeBackground: '#edf4ff',
  noticeText: '#264b81',
  noticeBorder: '#bdd0f4',
  mapBackground: '#edf2f6',
  mapLand: '#e3e9ef',
  mapStroke: '#ffffff',
  mapLabel: '#153450',
  country1: '#167f92',
  country2: '#427cb1',
  country3: '#819fd0',
  country4: '#8dc5c4',
  country5: '#745c9e',
  badgeBackground: '#edf1f5',
  badgeText: '#33465a',
  blueBackground: '#dce8ff',
  blueText: '#144cbe',
  tealBackground: '#d9f1ef',
  tealText: '#076676',
  amberBackground: '#fff0db',
  amberText: '#915218'
};

export const TOKEN_VARIABLES: Partial<Record<ThemeScalarKey, string>> = {
  referenceRadius: 'reference-radius',
  referenceIconSize: 'reference-icon-size',
  referenceFillStrength: 'reference-fill-strength',
  referenceBorderStrength: 'reference-border-strength',
  primaryColor: 'primary',
  pageBackground: 'page',
  surfaceColor: 'surface',
  textColor: 'text',
  headingColor: 'heading',
  borderColor: 'border',
  // eslint-disable-next-line house/no-loose-chrome -- Token-to-CSS-variable name mapping, not a CSS radius value.
  borderRadius: 'radius',
  mutedColor: 'muted',
  surfaceSunken: 'surface-sunken',
  headerBackground: 'header-bg',
  headerText: 'header-text',
  sidebarBackground: 'sidebar-bg',
  sidebarText: 'sidebar-text',
  shellBorder: 'shell-border',
  navigationSurface: 'nav-surface',
  navigationHover: 'nav-hover',
  timelineColor: 'timeline',
  plannedColor: 'planned',
  concernBackground: 'concern-bg',
  concernText: 'concern-text',
  concernBorder: 'concern-border',
  supportBackground: 'support-bg',
  supportText: 'support-text',
  supportBorder: 'support-border',
  noticeBackground: 'notice-bg',
  noticeText: 'notice-text',
  noticeBorder: 'notice-border',
  mapBackground: 'map-bg',
  mapLand: 'map-land',
  mapStroke: 'map-stroke',
  mapLabel: 'map-label',
  country1: 'country-1',
  country2: 'country-2',
  country3: 'country-3',
  country4: 'country-4',
  country5: 'country-5',
  badgeBackground: 'badge-bg',
  badgeText: 'badge-text',
  blueBackground: 'blue-bg',
  blueText: 'blue-text',
  tealBackground: 'teal-bg',
  tealText: 'teal-text',
  amberBackground: 'amber-bg',
  amberText: 'amber-text'
};
export const isHexColor = (value: unknown): value is string => typeof value === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value.trim());
export const normalizeHex = (value: string): string => {
  const v = value.trim().toLowerCase();
  return v.length === 4
    ? '#' +
        v
          .slice(1)
          .split('')
          .map(c => c + c)
          .join('')
    : v;
};
export const parseThemeOverrides = (value?: string): ThemeTokens => {
  try {
    const parsed = JSON.parse(value || '{}');
    return parsed && !Array.isArray(parsed) && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};
/** Validated layers: preset < existing active theme < selected shared theme < page overrides. */
export const resolveThemeTokens = (preset: string | undefined, ...layers: Array<ThemeTokens | null>): ThemeTokens => {
  const result: ThemeTokens = { ...(preset === 'workbench' ? WORKBENCH_TOKENS : DEFAULT_TOKENS) };
  for (const layer of layers)
    for (const [key, value] of Object.entries(layer || {})) {
      if (key === 'detailTableStyle') {
        result.detailTableStyle = { ...result.detailTableStyle, ...validDetailStyle(value) };
        continue;
      }
      if (key === 'formatProfiles') {
        result.formatProfiles = { ...result.formatProfiles, ...validFormatProfiles(value) };
        continue;
      }
      if (['headerBackground', 'headerText', 'sidebarBackground', 'sidebarText', 'shellBorder', 'navigationSurface', 'navigationHover'].includes(key)) continue;
      if (!(key in TOKEN_VARIABLES) && !['fontFamily', 'chartPalette'].includes(key)) continue;
      if (['referenceFillStrength', 'referenceBorderStrength'].includes(key)) {
        if (typeof value === 'string' && /^(?:[0-9]|[1-9][0-9]|100)$/.test(value)) (result as any)[key] = value;
        continue;
      }
      if (['referenceRadius', 'referenceIconSize'].includes(key)) {
        if (typeof value === 'string' && /^(?:[0-9]|[1-3][0-9]|40)px$/.test(value)) (result as any)[key] = value;
        continue;
      }
      if (key !== 'borderRadius' && key in TOKEN_VARIABLES) {
        if (isHexColor(value)) (result as any)[key] = normalizeHex(value);
      } else if (typeof value === 'string') (result as any)[key] = value;
    }
  // Never render configured foreground on a near-identical background.
  for (const [fg, bg] of [
    ['primaryColor', 'surfaceColor'],
    ['timelineColor', 'surfaceColor'],
    ['headerText', 'headerBackground'],
    ['sidebarText', 'sidebarBackground'],
    ['textColor', 'surfaceColor'],
    ['headingColor', 'surfaceColor'],
    ['mutedColor', 'surfaceColor'],
    ['concernText', 'concernBackground'],
    ['supportText', 'supportBackground'],
    ['noticeText', 'noticeBackground'],
    ['badgeText', 'badgeBackground'],
    ['blueText', 'blueBackground'],
    ['tealText', 'tealBackground'],
    ['amberText', 'amberBackground']
  ] as Array<[ThemeScalarKey, ThemeScalarKey]>) {
    const ratio = contrastRatio(result[fg], result[bg]);
    if (ratio !== null && ratio < 4.5) result[fg] = textOnBackground(result[bg]);
  }
  return result;
};
let sharedThemes: any[] | undefined;
let sharedThemesPending: Promise<any[]> | undefined;
let sharedThemeGeneration = 0;
const observedThemeEvents = new WeakSet<Event>();
export function fetchSharedThemes(): Promise<any[]> {
  if (sharedThemes) return Promise.resolve(sharedThemes);
  if (sharedThemesPending) return sharedThemesPending;
  const generation = sharedThemeGeneration;
  const request = axios
    .get(`${getBackendUrl()}/api/appbuilder/themes`, authHeaders())
    .then(response => {
      const data = Array.isArray(response.data) ? response.data : [];
      if (generation === sharedThemeGeneration) sharedThemes = data;
      return data;
    })
    .finally(() => {
      if (sharedThemesPending === request) sharedThemesPending = undefined;
    });
  sharedThemesPending = request;
  return request;
}
export function invalidateSharedThemes(event?: Event) {
  if (event && observedThemeEvents.has(event)) return;
  if (event) observedThemeEvents.add(event);
  sharedThemes = undefined;
  sharedThemesPending = undefined;
  sharedThemeGeneration++;
}
/** Shared themes are opt-in references; editing one never activates it globally. */
export const useSelectedTheme = (id?: string): ThemeTokens | null => {
  const [tokens, setTokens] = useState<ThemeTokens | null>(null);
  useEffect(() => {
    let cancelled = false;
    let sequence = 0;
    const load = async () => {
      const version = ++sequence;
      setTokens(null);
      if (!id) return;
      try {
        const themes = await fetchSharedThemes();
        const selected = themes.find(theme => String(theme.id) === id);
        if (!cancelled && version === sequence) setTokens(parseThemeOverrides(selected?.tokens));
      } catch {
        if (!cancelled && version === sequence) setTokens({}); /* permitted themes only; fallback to page preset */
      }
    };
    const reload = (event: Event) => {
      invalidateSharedThemes(event);
      void load();
    };
    load();
    document.addEventListener('appbuilder-theme-changed', reload);
    return () => {
      cancelled = true;
      document.removeEventListener('appbuilder-theme-changed', reload);
    };
  }, [id]);
  return tokens;
};
export const themeStyle = (tokens: ThemeTokens | null): React.CSSProperties => {
  if (!tokens) return {};
  const style: any = {};
  for (const [key, variable] of Object.entries(TOKEN_VARIABLES))
    if (
      !(key === 'borderRadius' && tokens.borderRadius?.includes('--apb-radius')) &&
      !['headerBackground', 'headerText', 'sidebarBackground', 'sidebarText', 'shellBorder', 'navigationSurface', 'navigationHover'].includes(key) &&
      (tokens as any)[key]
    )
      style[`--apb-${variable}`] = (tokens as any)[key];
  if (tokens.pageBackground) style.backgroundColor = tokens.pageBackground;
  if (tokens.textColor) style.color = tokens.textColor;
  if (tokens.fontFamily) style.fontFamily = tokens.fontFamily;
  parseChartPalette(tokens.chartPalette)
    .slice(0, 12)
    .forEach((color, i) => {
      style[`--apb-chart-${i + 1}`] = color;
    });
  return style;
};

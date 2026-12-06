import { useEffect, useState } from 'react';
import axios from 'axios';
import { isHexColor, normalizeHex } from '../../appbuilder/utils/theme';
import { contrastRatio, textOnBackground, toRgb, luminance } from '../../appbuilder/utils/contrast';
import { shellMode, shellOverrides, type WorkspaceTheme } from './workspaceTheme';

/* Derive dark colours from the saved light palette unless dark overrides are provided. Use a readable text colour when contrast falls below 4.5:1. */

// Light chrome in light mode; obsidian-graphite in dark mode.
export const INSTANCE_DEFAULTS = {
  headerBackground: '#ffffff',
  headerText: '#182026',
  sidebarBackground: '#f6f8fa',
  sidebarText: '#24292f',
  shellBorder: '#d8dee6',
  navigationSurface: '#e4eefc',
  navigationHover: '#eaeef2',
  accent: '#2d72d2'
};
export const DARK_DEFAULTS: typeof INSTANCE_DEFAULTS = {
  headerBackground: '#0f1318',
  headerText: '#e6edf3',
  sidebarBackground: '#12161c',
  sidebarText: '#d0d7de',
  shellBorder: '#2b313a',
  navigationSurface: '#1f2630',
  navigationHover: '#1a2028',
  accent: '#4c90f0'
};
export type InstanceKey = keyof typeof INSTANCE_DEFAULTS;
export const INSTANCE_KEYS = Object.keys(INSTANCE_DEFAULTS) as InstanceKey[];
export const darkKey = (key: InstanceKey) => `${key}Dark`;
export type InstanceDesign = typeof INSTANCE_DEFAULTS & { mode?: 'light' | 'dark' } & Record<string, unknown>;
export type ColorMode = 'light' | 'dark';

export const instanceDesignApi = () => `${process.env.REACT_APP_BACKEND_URL || 'http://localhost:8081'}/api/instance-design`;
export const designHeaders = () => ({ headers: { Authorization: localStorage.getItem('auth_token') || '' } });

const DARK_PAGE = '#161b22';
const hex = (rgb: number[]) =>
  `#${rgb
    .map(c =>
      Math.round(Math.max(0, Math.min(255, c)))
        .toString(16)
        .padStart(2, '0')
    )
    .join('')}`;
const mix = (a: string, b: string, weightOfA: number) => {
  const ra = toRgb(a)!;
  const rb = toRgb(b)!;
  return hex(ra.map((c, i) => c * weightOfA + rb[i] * (1 - weightOfA)));
};
const lum = (color: string) => luminance(toRgb(color)!);

/**
 * The dark-mode twin of a light colour: dark chrome stays (slightly deepened), light or saturated chrome sinks to a
 * dark surface in its hue, and the accent is lifted to >= 4.5:1. Text colours are left to the contrast repair in
 * resolve().
 */
export const deriveDark = (key: InstanceKey, light: string): string => {
  if (!isHexColor(light)) return DARK_DEFAULTS[key];
  const value = normalizeHex(light);
  if (value === INSTANCE_DEFAULTS[key]) return DARK_DEFAULTS[key];
  if (key === 'accent') {
    let lifted = value;
    for (let i = 0; i < 8 && (contrastRatio(lifted, DARK_PAGE) || 0) < 4.5; i += 1) lifted = mix(lifted, '#ffffff', 0.85);
    return lifted;
  }
  if (key === 'headerText' || key === 'sidebarText') return DARK_DEFAULTS[key];
  // Already a dark colour: keep it, a touch deeper so it sits on the dark page.
  if (lum(value) < 0.05) return mix(value, DARK_DEFAULTS[key], 0.7);
  // Light or vivid: keep a trace of the hue on the dark surface.
  return mix(value, DARK_DEFAULTS[key], 0.22);
};

const repairText = (result: InstanceDesign) => {
  for (const [fg, bg] of [
    ['headerText', 'headerBackground'],
    ['sidebarText', 'sidebarBackground']
  ] as const) {
    if ((contrastRatio(result[fg], result[bg]) || 0) < 4.5) result[fg] = textOnBackground(result[bg])!;
  }
  return result;
};

/** Resolved colours for one mode. Unknown or unsafe values fall back to the defaults. */
export const resolveInstanceDesign = (value: Record<string, unknown> = {}, mode: ColorMode = 'light'): InstanceDesign => {
  const light = { ...INSTANCE_DEFAULTS } as InstanceDesign;
  for (const key of INSTANCE_KEYS) if (isHexColor(value[key])) (light as any)[key] = normalizeHex(value[key] as string);
  if (mode === 'light') return repairText({ ...light, mode });
  const dark = { ...DARK_DEFAULTS } as InstanceDesign;
  for (const key of INSTANCE_KEYS) {
    const explicit = value[darkKey(key)];
    (dark as any)[key] = isHexColor(explicit) ? normalizeHex(explicit as string) : deriveDark(key, light[key]);
  }
  return repairText({ ...dark, mode });
};

/** True when the dark value of a key is stored rather than derived. */
export const isDarkOverridden = (value: Record<string, unknown>, key: InstanceKey) => isHexColor(value[darkKey(key)]);

const currentMode = (): ColorMode => (typeof document !== 'undefined' && document.documentElement.classList.contains('dark') ? 'dark' : 'light');

/** Follows the theme toggle (the `dark` class on <html>) without a context of its own. */
export const useColorMode = (): ColorMode => {
  const [mode, setMode] = useState<ColorMode>(currentMode);
  useEffect(() => {
    const observer = new MutationObserver(() => setMode(currentMode()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    // The theme toggle sets the class in its own effect, which can run before
    // this one: read the class once more now that the observer is attached.
    setMode(currentMode());
    return () => observer.disconnect();
  }, []);
  return mode;
};

let pending: Promise<Record<string, unknown>> | null = null;
const fetchDesign = () => {
  if (!pending)
    pending = axios
      .get(instanceDesignApi(), designHeaders())
      .then(response => response.data?.tokens || {})
      .catch(() => ({}))
      .finally(() => {
        pending = null;
      });
  return pending;
};

/** The instance colours for the mode the user is in right now, with the open workspace's theme laid over them. */
export const useInstanceDesign = (workspaceTheme?: WorkspaceTheme | null): InstanceDesign => {
  const mode = useColorMode();
  const [raw, setRaw] = useState<Record<string, unknown>>({});
  useEffect(() => {
    let active = true;
    const load = () => {
      fetchDesign().then(value => {
        if (active) setRaw(value);
      });
    };
    load();
    const preview = (event: Event) => setRaw((event as CustomEvent).detail || {});
    document.addEventListener('instance-design-changed', load);
    document.addEventListener('instance-design-preview', preview);
    return () => {
      active = false;
      document.removeEventListener('instance-design-changed', load);
      document.removeEventListener('instance-design-preview', preview);
    };
  }, []);
  const merged = { ...raw, ...shellOverrides(workspaceTheme) };
  const tokens = resolveInstanceDesign(merged, shellMode(workspaceTheme, mode));
  // The accent follows the user's mode, also under a dark workspace shell
  const accent = resolveInstanceDesign(merged, mode).accent;
  // The accent also has to reach dialogs and menus rendered outside the shell (into <body>).
  useEffect(() => {
    const root = document.documentElement.style;
    const vars = { ...accentVariables(accent, mode), ...stateInkVariables() };
    for (const [name, value] of Object.entries(vars)) root.setProperty(name, value);
    return () => {
      for (const name of Object.keys(vars)) root.removeProperty(name);
    };
  }, [accent, mode]);
  return tokens;
};

const accentVariables = (accent: string, mode: ColorMode): Record<string, string> => {
  const [r, g, b] = toRgb(accent) || [45, 114, 210];
  const ink = textOnBackground(accent) || '#ffffff';
  return {
    '--cs-accent': accent,
    '--apb-primary': accent,
    '--cs-accent-soft': `rgba(${r}, ${g}, ${b}, ${mode === 'dark' ? 0.16 : 0.1})`,
    '--cs-accent-ink': ink,
    // Text on a FULL accent fill (primary buttons, active segments). White on the
    // lighter dark-mode accent only reaches ~3.2:1, so this follows the contrast.
    '--cs-on-accent': ink
  };
};

/**
 * Readable text on full ok / danger fills (approve, reject, error buttons). The
 * fill colours come from index.css per mode, so they are read from the page
 * after the theme class is set; white where they cannot be read.
 */
export const stateInkVariables = (): Record<string, string> => {
  if (typeof document === 'undefined') return {};
  const css = getComputedStyle(document.documentElement);
  const on = (token: string) => textOnBackground(css.getPropertyValue(token).trim()) || '#ffffff';
  return { '--cs-on-ok': on('--cs-ok'), '--cs-on-danger': on('--cs-danger') };
};

export const instanceDesignStyle = (value: InstanceDesign, mode: ColorMode = value.mode || 'light'): React.CSSProperties =>
  ({
    '--apb-header-bg': value.headerBackground,
    '--apb-header-text': value.headerText,
    '--apb-sidebar-bg': value.sidebarBackground,
    '--apb-sidebar-text': value.sidebarText,
    '--apb-nav-text': (contrastRatio(value.sidebarText, value.navigationSurface) || 0) >= 4.5 ? value.sidebarText : textOnBackground(value.navigationSurface),
    '--apb-nav-hover-text': (contrastRatio(value.sidebarText, value.navigationHover) || 0) >= 4.5 ? value.sidebarText : textOnBackground(value.navigationHover),
    '--apb-shell-border': value.shellBorder,
    '--apb-nav-surface': value.navigationSurface,
    '--apb-nav-hover': value.navigationHover,
    // The active item and the application card keep their house colours unless the rail is dark in light mode
    '--apb-nav-active-text': railActiveText(value.navigationSurface, mode),
    '--apb-rail-card-bg': mode === 'dark' ? 'rgba(255, 255, 255, .025)' : lum(value.sidebarBackground) < 0.2 ? 'rgba(255, 255, 255, .06)' : '#ffffff',
    ...accentVariables(value.accent, mode)
  }) as React.CSSProperties;

const railActiveText = (surface: string, mode: ColorMode): string => {
  const house = mode === 'dark' ? '#ffffff' : '#0f294a';
  return (contrastRatio(house, surface) || 0) >= 4.5 ? house : textOnBackground(surface) || house;
};

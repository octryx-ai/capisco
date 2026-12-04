import { describe, it, expect } from 'vitest';
import { resolveInstanceDesign, instanceDesignStyle, deriveDark, DARK_DEFAULTS, INSTANCE_DEFAULTS } from '../instanceDesign';
import { resolveThemeTokens, themeStyle, parseThemeOverrides } from '../../../appbuilder/utils/theme';
import { contrastRatio } from '../../../appbuilder/utils/contrast';
describe('instance shell colour boundary', () => {
  it('rejects unsafe CSS, uses safe defaults and repairs unreadable foreground', () => {
    const resolved = resolveInstanceDesign({ headerBackground: 'url(https://external)', sidebarBackground: '#ffffff', sidebarText: '#fff' });
    expect(resolved.headerBackground).toBe(INSTANCE_DEFAULTS.headerBackground);
    expect(contrastRatio(resolved.sidebarBackground, resolved.sidebarText)).toBeGreaterThanOrEqual(4.5);
  });
  it('never allows page/shared/active widget themes to override instance shell colours', () => {
    const page = themeStyle(
      resolveThemeTokens('workbench', { headerBackground: '#ff0000', sidebarBackground: '#ff0000', primaryColor: '#123' }, { headerText: '#000' })
    );
    expect(page).not.toHaveProperty('--apb-header-bg');
    expect(page).not.toHaveProperty('--apb-sidebar-bg');
    expect(page).toHaveProperty('--apb-primary', '#112233');
    expect(instanceDesignStyle(resolveInstanceDesign({ headerBackground: '#008000' }))).toHaveProperty('--apb-header-bg', '#008000');
    expect(parseThemeOverrides('[1,2]')).toEqual({});
  });
  it('derives a readable dark palette from the light one unless a dark value is stored', () => {
    // Untouched defaults map to the designed dark defaults.
    expect(resolveInstanceDesign({}, 'dark').headerBackground).toBe(DARK_DEFAULTS.headerBackground);
    expect(resolveInstanceDesign({}, 'dark').accent).toBe(DARK_DEFAULTS.accent);
    // A light brand header keeps its hue but becomes a dark surface with readable text.
    const dark = resolveInstanceDesign({ headerBackground: '#e8f0ff', headerText: '#102040' }, 'dark');
    expect(contrastRatio(dark.headerBackground, '#000000')!).toBeLessThan(3);
    expect(contrastRatio(dark.headerText, dark.headerBackground)!).toBeGreaterThanOrEqual(4.5);
    // A dark accent is lifted until it reads on the dark page.
    expect(contrastRatio(deriveDark('accent', '#123a8c'), '#161b22')!).toBeGreaterThanOrEqual(4.5);
    // An explicit dark value wins; an empty one means "derive".
    expect(resolveInstanceDesign({ accent: '#c0392b', accentDark: '#ff8a80' }, 'dark').accent).toBe('#ff8a80');
    expect(resolveInstanceDesign({ accent: '#2d72d2', accentDark: '' }, 'dark').accent).toBe(DARK_DEFAULTS.accent);
    // Light mode ignores the dark twins entirely.
    expect(resolveInstanceDesign({ accentDark: '#ff8a80' }, 'light').accent).toBe(INSTANCE_DEFAULTS.accent);
  });
  it('publishes the accent and its readable ink as CSS variables', () => {
    const style = instanceDesignStyle(resolveInstanceDesign({ accent: '#ffd400' }, 'light')) as Record<string, string>;
    expect(style['--cs-accent']).toBe('#ffd400');
    expect(style['--apb-primary']).toBe('#ffd400');
    expect(contrastRatio(style['--cs-accent-ink'], '#ffd400')!).toBeGreaterThanOrEqual(4.5);
  });
});

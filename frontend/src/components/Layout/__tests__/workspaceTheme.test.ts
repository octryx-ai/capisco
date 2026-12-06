import { shellMode, shellOverrides, workspacePageStyle } from '../workspaceTheme';
import { instanceDesignStyle, resolveInstanceDesign } from '../instanceDesign';
import { pageBackground, ownPageBackground } from '../../../appbuilder/components/canvas/pagecanvas/pageBackground';

describe('a workspace theme in the shell', () => {
  const theme = { accent: '#AD630E', headerBackground: '#1f2933', sidebarBackgroundDark: '#0b1016', pageBackground: '#e9edf0', mode: 'dark' as const,
    fontFamily: 'Comic Sans', headerText: 'red' };

  it('lays its header, sidebar and accent colours over the instance design, nothing else', () => {
    expect(shellOverrides(theme)).toEqual({ accent: '#ad630e', headerBackground: '#1f2933', sidebarBackgroundDark: '#0b1016' });
    const design = resolveInstanceDesign({ headerBackground: '#ffffff', ...shellOverrides(theme) }, 'light');
    expect(instanceDesignStyle(design)['--apb-header-bg' as keyof React.CSSProperties]).toBe('#1f2933');
  });

  it('a workspace that prefers dark keeps a dark shell in light mode', () => {
    expect(shellMode(theme, 'light')).toBe('dark');
    expect(shellMode({}, 'light')).toBe('light');
    expect(resolveInstanceDesign(shellOverrides(theme), shellMode(theme, 'light')).sidebarBackground).toBe('#0b1016');
  });

  it('gives its pages the page background, and the shell page in light mode', () => {
    expect(workspacePageStyle(theme)).toEqual({ '--apb-workspace-page-bg': '#e9edf0', '--cs-page': '#e9edf0' });
    expect(workspacePageStyle(theme, 'dark')).toEqual({ '--apb-workspace-page-bg': '#e9edf0' });
    expect(workspacePageStyle(null)).toEqual({});
  });

  it('a dark rail in light mode gets readable active items and a dark application card', () => {
    const design = resolveInstanceDesign({ sidebarBackground: '#243140', sidebarText: '#e5e9ef', navigationSurface: '#2f3f52' }, 'light');
    const style = instanceDesignStyle(design) as Record<string, string>;
    expect(style['--apb-nav-active-text']).not.toBe('#0f294a');
    expect(style['--apb-rail-card-bg']).toBe('rgba(255, 255, 255, .06)');
    const plain = instanceDesignStyle(resolveInstanceDesign({}, 'light')) as Record<string, string>;
    expect(plain['--apb-nav-active-text']).toBe('#0f294a');
    expect(plain['--apb-rail-card-bg']).toBe('#ffffff');
  });
});

describe('the background of a page', () => {
  it('the workbench preset does not hide the workspace background', () => {
    expect(pageBackground({ dark: false, workbench: true })).toBe('var(--apb-workspace-page-bg, #f5f7fa)');
    expect(pageBackground({ dark: false, workbench: false })).toBe('var(--apb-workspace-page-bg, var(--cs-page, #f5f6f8))');
  });
  it('a background the page sets itself wins; dark mode keeps the dark page', () => {
    expect(pageBackground({ dark: false, workbench: true, own: '#E9EDF0' })).toBe('#e9edf0');
    expect(pageBackground({ dark: true, workbench: true, own: '#e9edf0' })).toMatch(/^var\(--apb-workspace-page-bg-dark, #/);
    expect(ownPageBackground({ pageBackground: '#123456' }, { pageBackground: '#abcdef' })).toBe('#123456');
    expect(ownPageBackground(null, { pageBackground: '#abcdef' })).toBe('#abcdef');
    expect(ownPageBackground(null, null)).toBeNull();
  });
});

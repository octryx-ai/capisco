import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { _asThemeImpl, colorSchemeDark, themeAlpine, themeBalham, themeMaterial } from 'ag-grid-community';
import { createGridTheme, GRID_THEME_OPTIONS, resolveGridThemeName } from '../shared/gridTheme';
import { AgGridOptionsSection } from '../properties/sections/AgGridOptionsSection';

const locale = vi.hoisted(() => ({ language: 'en' }));
vi.mock('react-i18next', async () => {
  const { mockT } = await import('../../../../__tests__/support/translateMock');
  const { FRENCH_TEXTS } = await import('./frenchTexts');
  const english = mockT(), french = mockT(FRENCH_TEXTS);
  return {
    useTranslation: () => ({
      t: (key: string, options: any) => (locale.language === 'fr' ? french : english)(key, options),
      i18n: { resolvedLanguage: locale.language }
    })
  };
});

// Inspect the real installed AG Grid 34.2 resolver/CSS, not mocked theme objects.
const params = (theme: ReturnType<typeof createGridTheme>) => _asThemeImpl(theme)._getModeParams().$default;
const css = (theme: ReturnType<typeof createGridTheme>) => _asThemeImpl(theme)._getPerInstanceCss('theme-fixture');
const feature = (theme: any, name: string) => _asThemeImpl(theme).parts.find(part => part.feature === name);

afterEach(() => { locale.language = 'en'; vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it.each(GRID_THEME_OPTIONS)('creates real supported AG Grid CSS for $value', ({ value }) => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  const result = css(createGridTheme(value, false));
  expect(result).toContain('--ag-background-color:');
  expect(result).toContain('--ag-font-size:');
  expect(error).not.toHaveBeenCalled();
});

it('selects Alpine, Balham and Material parts rather than returning Alpine for every value', () => {
  expect(feature(createGridTheme('ag-theme-alpine', false), 'iconSet')).toBe(feature(themeAlpine, 'iconSet'));
  expect(feature(createGridTheme('ag-theme-balham', false), 'iconSet')).toBe(feature(themeBalham, 'iconSet'));
  expect(feature(createGridTheme('ag-theme-material', false), 'iconSet')).toBe(feature(themeMaterial, 'iconSet'));
  expect(feature(createGridTheme('ag-theme-material', false), 'styleMaterial')).toBeDefined();
  expect(css(createGridTheme('ag-theme-balham', false))).not.toBe(css(createGridTheme('ag-theme-alpine', false)));
});

it('keeps the default tied to application tokens and the global dark mode', () => {
  const light = params(createGridTheme(undefined, false));
  const dark = params(createGridTheme(undefined, true));
  expect(light.backgroundColor).toBe('var(--apb-surface)');
  expect(light.textColor).toBe('var(--apb-text)');
  expect(light.browserColorScheme).toBe('light');
  expect(dark.browserColorScheme).toBe('dark');
  expect(dark.backgroundColor).toBe('var(--apb-surface)');
});

it.each(['ag-theme-alpine-dark', 'ag-theme-balham-dark'])('keeps %s dark even under a light application palette', name => {
  const explicit = params(createGridTheme(name, false));
  const native = _asThemeImpl(themeAlpine.withPart(colorSchemeDark))._getModeParams().$default;
  expect(explicit.browserColorScheme).toBe('dark');
  expect(explicit.backgroundColor).toEqual(native.backgroundColor);
  expect(explicit.foregroundColor).toEqual(native.foregroundColor);
  expect(explicit.backgroundColor).not.toBe('var(--apb-surface)');
  expect(explicit.headerBackgroundColor).not.toBe('var(--apb-surface-sunken)');
  expect(explicit.headerTextColor).not.toBe('var(--apb-heading)');
  expect(explicit.textColor).not.toBe('var(--apb-text)');
  expect(css(createGridTheme(name, false))).toBe(css(createGridTheme(name, true)));
});

it('preserves central geometry and brand tokens in every family and explicit dark variant', () => {
  for (const { value } of GRID_THEME_OPTIONS) {
    expect(params(createGridTheme(value, false))).toMatchObject({
      wrapperBorderRadius: 'var(--apb-radius)', borderRadius: 'var(--apb-radius-sm)',
      accentColor: 'var(--apb-primary)', fontFamily: 'inherit', fontSize: 'var(--apb-text-body)',
      rowHeight: 'var(--apb-row)', headerHeight: 'var(--apb-row-roomy)'
    });
  }
  expect(params(createGridTheme('ag-theme-material', false)).primaryColor).toBe('var(--apb-primary)');
});

it('mixes quiet selection with the actual grid background so explicit dark cannot inherit a light surface', () => {
  expect(params(createGridTheme('ag-theme-alpine-dark', false, 'quiet')).selectedRowBackgroundColor)
    .toEqual({ ref: 'accentColor', mix: 0.08, onto: 'backgroundColor' });
  expect(css(createGridTheme('ag-theme-alpine-dark', false, 'quiet'))).not.toContain('var(--apb-surface)');
});

it('falls back without accepting arbitrary theme/CSS names', () => {
  expect(resolveGridThemeName('unknown')).toBe('ag-theme-alpine');
  expect(resolveGridThemeName(null)).toBe('ag-theme-alpine');
  expect(css(createGridTheme('unknown', false))).toBe(css(createGridTheme(undefined, false)));
});

it('labels the five saved choices accessibly and updates only the configured theme', () => {
  const update = vi.fn();
  const fetch = vi.fn(); vi.stubGlobal('fetch', fetch);
  render(<AgGridOptionsSection component={{ id: 'grid', properties: { theme: 'ag-theme-alpine', pageSize: '25' } }}
    containerId="container" onUpdateComponent={update} />);
  const select = screen.getByRole('combobox', { name: 'Grid theme' });
  expect(select).toHaveValue('ag-theme-alpine');
  expect(select.querySelectorAll('option')).toHaveLength(5);
  expect(screen.getByRole('option', { name: 'Alpine (application design)' })).toBeInTheDocument();
  fireEvent.change(select, { target: { value: 'ag-theme-balham-dark' } });
  expect(update).toHaveBeenCalledExactlyOnceWith('grid', 'container', {
    properties: { theme: 'ag-theme-balham-dark', pageSize: '25' }
  });
  expect(fetch).not.toHaveBeenCalled();
});

it('uses the truthful French application-design label', () => {
  locale.language = 'fr';
  render(<AgGridOptionsSection component={{ id: 'grid' }} containerId="container" onUpdateComponent={vi.fn()} />);
  expect(screen.getByRole('option', { name: 'Alpine (thème de l\'application)' })).toBeInTheDocument();
  expect(screen.getByRole('option', { name: 'Balham (sombre)' })).toBeInTheDocument();
});

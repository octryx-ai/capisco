import { colorSchemeDark, colorSchemeLight, themeAlpine, themeBalham, themeMaterial } from 'ag-grid-community';

/** Existing saved values: three families, with two explicit dark variants.
 * `en` is the English default of the i18n key props.aggrid.<key>. */
export const GRID_THEME_OPTIONS = [
  { value: 'ag-theme-alpine', key: 'themeAlpineApplication', en: 'Alpine (application design)' },
  { value: 'ag-theme-alpine-dark', key: 'themeAlpineDark', en: 'Alpine (dark)' },
  { value: 'ag-theme-balham', key: 'themeBalhamApplication', en: 'Balham (application design)' },
  { value: 'ag-theme-balham-dark', key: 'themeBalhamDark', en: 'Balham (dark)' },
  { value: 'ag-theme-material', key: 'themeMaterialApplication', en: 'Material (application design)' }
] as const;

export type GridThemeName = typeof GRID_THEME_OPTIONS[number]['value'];

export const resolveGridThemeName = (value: unknown): GridThemeName =>
  GRID_THEME_OPTIONS.find(option => option.value === value)?.value || 'ag-theme-alpine';

/**
 * AG Grid 34's supported Theming API, without changing row or query state. Suffixless choices retain the
 * application's live palette.
 */
export const createGridTheme = (themeName: unknown, dark: boolean, selectionTone?: string) => {
  const name = resolveGridThemeName(themeName);
  const explicitDark = name.endsWith('-dark');
  const base = name.startsWith('ag-theme-balham') ? themeBalham
    : name === 'ag-theme-material' ? themeMaterial.withParams({ primaryColor: 'var(--apb-primary)' })
    : themeAlpine;
  const theme = base.withPart(explicitDark || dark ? colorSchemeDark : colorSchemeLight);
  return theme.withParams({
    wrapperBorderRadius: 'var(--apb-radius)',
    borderRadius: 'var(--apb-radius-sm)',
    accentColor: 'var(--apb-primary)',
    fontFamily: 'inherit',
    fontSize: 'var(--apb-text-body)',
    headerFontSize: 'var(--apb-text-label)',
    headerFontWeight: 600,
    rowHeight: 'var(--apb-row)',
    headerHeight: 'var(--apb-row-roomy)',
    ...(!explicitDark ? {
      borderColor: 'var(--apb-border)',
      backgroundColor: 'var(--apb-surface)',
      chromeBackgroundColor: 'var(--apb-surface-sunken)',
      foregroundColor: 'var(--apb-text)',
      textColor: 'var(--apb-text)',
      subtleTextColor: 'var(--apb-muted)',
      headerTextColor: 'var(--apb-heading)',
      headerBackgroundColor: 'var(--apb-surface-sunken)',
      rowBorder: { color: 'var(--apb-border-row)' },
      rowHoverColor: 'var(--apb-surface-sunken)'
    } : {}),
    ...(selectionTone === 'quiet' ? {
      selectedRowBackgroundColor: { ref: 'accentColor', mix: 0.08, onto: 'backgroundColor' }
    } : {})
  });
};

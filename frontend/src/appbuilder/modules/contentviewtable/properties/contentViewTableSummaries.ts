import type { TableRow, TableStyle } from '../types';
import { getColumnCount } from '../contentViewTablePresentation';
import { resolveI18n } from '../../../utils/textResolve';
import { valueTypeLabel } from './valueTypes';
import type { TFunc } from '../../../../utils/translateFunction';

/**
 * One-line summaries of the content-view table's sections - what a collapsed
 * card says about itself. Pure functions of the stored settings.
 */
const join = (parts: Array<string | false | undefined | null>) => parts.filter(Boolean).join(' · ');

/** "Order enrichments · Landmark", or "Hidden" when the title is switched off. */
export function titleSummary(style: TableStyle, t: TFunc): string {
  if (style.showTitle === false) return t('props.contentViewTable.summaryTitleHidden', { defaultValue: 'Title hidden' });
  const title = resolveI18n((style.tableTitle || '').trim(), t);
  return join([title || t('props.contentViewTable.summaryNoTitle', { defaultValue: 'No title' }), style.titleIcon]);
}

/** "12 rows · 2 columns". */
export function rowsSummary(rows: TableRow[], style: TableStyle, t: TFunc): string {
  const columns = getColumnCount(style.columns);
  return join([
    t('props.contentViewTable.summaryRows', { defaultValue: '{{count}} rows', count: rows.length }),
    columns > 1 && t('props.contentViewTable.summaryColumns', { defaultValue: '{{count}} columns', count: columns })
  ]);
}

/** "Shared style", else the font size and height cap the table uses. */
export function appearanceSummary(styleProfile: unknown, style: TableStyle, t: TFunc): string {
  return join([
    styleProfile === 'theme' && t('props.contentViewTable.summarySharedStyle', { defaultValue: 'Shared detail-table style' }),
    style.fontSize,
    style.maxHeight && t('props.contentViewTable.summaryMaxHeight', { defaultValue: 'max. {{height}}', height: style.maxHeight })
  ]);
}

/** How the label/value header row reads: hidden, default, or the custom titles. */
export function headerSummary(style: TableStyle, t: TFunc): string {
  if (style.showHeader === false || style.headerFormatMode === 'hide') return t('props.contentViewTable.summaryHeaderHidden', { defaultValue: 'Hidden' });
  if (style.headerFormatMode === 'custom') return `${style.labelHeaderTitle || 'Field'} / ${style.valueHeaderTitle || 'Value'}`;
  return t('props.contentViewTable.summaryHeaderDefault', { defaultValue: 'Field / Value' });
}

/** "2 columns · label 30 % · 1 group". */
export function columnLayoutSummary(style: TableStyle, t: TFunc): string {
  const columns = getColumnCount(style.columns);
  const groups = (style.columnGroups || []).length;
  return join([
    t('props.contentViewTable.summaryColumns', { defaultValue: '{{count}} columns', count: columns }),
    t('props.contentViewTable.summaryLabelShare', { defaultValue: 'label {{percent}} %', percent: style.labelColumnPercent ?? 30 }),
    groups > 0 && t('props.contentViewTable.summaryGroups', { defaultValue: '{{count}} groups', count: groups })
  ]);
}

/** Which buttons the tile header shows. */
export function tileButtonsSummary(properties: Record<string, any> | undefined, t: TFunc): string {
  return (
    join([
      properties?.refreshable && t('props.contentViewTable.summaryRefresh', { defaultValue: 'Refresh' }),
      properties?.exportable && `CSV (${properties?.exportSeparator ?? ';'})`
    ]) || t('props.panel.none', { defaultValue: 'None' })
  );
}

/* ---- Row editor ---------------------------------------------------------- */

/** "Column 2 · tooltip · copy". */
export function rowBasicsSummary(row: TableRow, t: TFunc): string {
  const column = typeof row.column === 'number' && row.column > 0 ? Math.floor(row.column) : 0;
  return join([
    t('props.contentViewTable.summaryColumnN', { defaultValue: 'Column {{n}}', n: column + 1 }),
    row.icon,
    row.tooltip && t('contentViewTable.tooltip', { defaultValue: 'Tooltip' }),
    row.copyable && t('props.contentViewTable.summaryCopy', { defaultValue: 'Copy' })
  ]);
}

/** The variable names in order, with the first one's type: "amount, currency (Number)". */
export function variablesSummary(row: TableRow, t: TFunc): string {
  const variables = row.variables || [];
  if (!variables.length) return t('props.contentViewTable.noVariables', { defaultValue: 'No variables' });
  const names = variables.map(variable => variable.name || '?').join(', ');
  const type = variables[0].formatProfileId ? variables[0].formatProfileId : valueTypeLabel(variables[0].valueType, t);
  return `${names} (${type})`;
}

/** Prefix/separator/suffix in one glance: "EUR ‹a›␣‹b›". */
export function concatenationSummary(row: TableRow, t: TFunc): string {
  const settings = row.concatenation || {};
  if ((row.variables || []).length < 2 && !settings.prefix && !settings.suffix) {
    return t('props.contentViewTable.summaryOneValue', { defaultValue: 'One value' });
  }
  const separator = settings.separator === undefined || settings.separator === ' ' ? '␣' : settings.separator;
  return join([
    settings.prefix && t('prefix', { defaultValue: 'Prefix' }) + ` "${settings.prefix}"`,
    (row.variables || []).length > 1 && t('props.contentViewTable.summarySeparator', { defaultValue: 'separated by "{{separator}}"', separator }),
    settings.suffix && t('suffix', { defaultValue: 'Suffix' }) + ` "${settings.suffix}"`
  ]);
}

/** "Off", "URL" or "Page #12 · 2 parameters". */
export function linkSummary(row: TableRow, t: TFunc): string {
  const link = row.concatenation?.link;
  if (!link?.enabled) return t('props.contentViewTable.summaryOff', { defaultValue: 'Off' });
  if (link.linkType === 'page') {
    const params = Object.keys(link.params || {}).length;
    return join([
      link.pageId
        ? t('props.contentViewTable.summaryPage', { defaultValue: 'Page #{{id}}', id: link.pageId })
        : t('props.contentViewTable.summaryNoPage', { defaultValue: 'No page chosen' }),
      params > 0 && t('props.contentViewTable.summaryParams', { defaultValue: '{{count}} parameters', count: params })
    ]);
  }
  return link.urlTemplate || t('props.contentViewTable.summaryNoUrl', { defaultValue: 'No URL yet' });
}

/** "Off" or the button text. */
export function copySummary(row: TableRow, t: TFunc): string {
  const copy = row.concatenation?.copy;
  if (!copy?.enabled) return t('props.contentViewTable.summaryOff', { defaultValue: 'Off' });
  return copy.buttonText || t('copyButtonDefault', { defaultValue: 'Copy' });
}

/** The formatting that differs from plain text: "bold · right · #c02f2f". */
export function formattingSummary(row: TableRow, t: TFunc): string {
  const formatting = row.formatting || {};
  const parts = join([
    formatting.bold && t('props.contentViewTable.bold', { defaultValue: 'Bold' }),
    formatting.italic && t('props.contentViewTable.italic', { defaultValue: 'Italic' }),
    formatting.underline && t('props.contentViewTable.underline', { defaultValue: 'Underline' }),
    formatting.alignment === 'center' && t('props.contentViewTable.center', { defaultValue: 'Center' }),
    formatting.alignment === 'right' && t('props.contentViewTable.right', { defaultValue: 'Right' }),
    formatting.fontSize && formatting.fontSize !== '14px' && formatting.fontSize,
    formatting.textColor,
    formatting.number?.decimals !== undefined &&
      t('props.contentViewTable.summaryDecimals', { defaultValue: '{{count}} decimals', count: formatting.number.decimals }),
    formatting.date?.format && formatting.date.format !== 'default' && formatting.date.format
  ]);
  return parts || t('widget.default', { defaultValue: 'Default' });
}

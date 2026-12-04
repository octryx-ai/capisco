import { describeRange, parseRange, widgetsOf } from './model';
import type { CrossFilter } from './model';

/**
 * How a cross-filter reads on screen: the field's label from the chart answers of the page (columns[].label, the
 * dataset's label), else the name; the value as text (a time bucket as a day / month / range); the source widget's
 * title.
 */
export const fieldLabel = (field: string, queryStates: Record<string, any> | undefined): string => {
  for (const state of Object.values(queryStates || {})) {
    const col = (state?.chart?.columns || []).find((c: any) => c?.name === field && c?.label);
    if (col) return String(col.label);
  }
  return field;
};

export const valueText = (f: CrossFilter, locale?: string): string => {
  const range = f.range ?? parseRange(f.value);
  if (range) return describeRange(range, locale);
  return String(f.value);
};

export const sourceTitle = (f: CrossFilter, containers: unknown, resolve: (s: string) => string): string => {
  if (!f.sourceId) return '';
  const w = widgetsOf(containers).find(x => x.id === f.sourceId);
  const title = w?.content ? resolve(w.content) : '';
  return title || '';
};

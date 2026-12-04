import React, { useLayoutEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ListFilter } from 'lucide-react';
import { useAppBuilderStore } from '../store';
import { filtersOnQuery, receiveSettings, mergeReceive, widgetsOf } from './model';
import type { CrossFilter, QueryLike } from './model';
import { useCrossFilters } from './state';
import { fieldLabel, valueText } from './labels';
import './crossFilter.css';
import { dateLocale } from '../../utils/intlLocale';

/** The placeholder-bearing text of a query (pageQuerySlice.templateOf, without importing the slice). */
const templateOf = (def: QueryLike): string =>
  def.kind === 'provider' || def.kind === 'chart'
    ? Object.values(def.params || {}).filter((v): v is string => typeof v === 'string').join('\n')
    : String(def.sql || '');

/**
 * The corner sign of a tile while cross-filters act on it: "filtered" when its query is narrowed, "selection" on the
 * tile the filters come from. Hover and screen readers name the filters; nothing renders without page cross-filtering.
 */
export const CrossFilterMarker: React.FC<{ componentId: string; queryName?: string }> = ({ componentId, queryName }) => {
  const on = useAppBuilderStore(s => s.settings?.crossFilter === 'on');
  const filters = useCrossFilters();
  if (!on || !filters.length) return null;
  return <Marker componentId={componentId} queryName={queryName} filters={filters} />;
};

const Marker: React.FC<{ componentId: string; queryName?: string; filters: CrossFilter[] }> = ({ componentId, queryName, filters }) => {
  const { t, i18n } = useTranslation();
  const def = useAppBuilderStore(s => (queryName ? (s.pageQueries as any)?.[queryName] : undefined)) as QueryLike | undefined;
  const applied = useAppBuilderStore(s => (queryName ? s.queryStates?.[queryName]?.chart?.crossFilter?.applied : undefined));
  const containers = useAppBuilderStore(s => s.containers);
  const queryStates = useAppBuilderStore(s => s.queryStates);
  const ref = useRef<HTMLSpanElement>(null);

  const own = filters.filter(f => f.sourceId === componentId);
  const acting = useMemo(() => {
    if (!def || !queryName) return [];
    const receive = mergeReceive(widgetsOf(containers).filter(w => w.properties?.queryName === queryName).map(w => receiveSettings(w.properties)));
    return filtersOnQuery(def, filters, receive, templateOf(def), applied ?? null).filter(f => f.sourceId !== componentId);
  }, [def, queryName, filters, containers, applied, componentId]);

  // the sign sits in the tile's corner: its wrapper becomes the positioning frame where it is not one already
  useLayoutEffect(() => {
    const parent = ref.current?.parentElement;
    if (parent && typeof getComputedStyle === 'function' && getComputedStyle(parent).position === 'static') parent.style.position = 'relative';
  });

  if (!own.length && !acting.length) return null;
  const locale = dateLocale(i18n?.language);
  const list = (fs: CrossFilter[]) => fs.map(f => `${fieldLabel(f.field, queryStates)} = ${valueText(f, locale)}`).join(', ');
  const source = own.length > 0;
  // a tile can be both: its choice filters the page, the other tiles' choices filter it
  const title = [
    source ? t('crossFilter.marker.sourceTitle', { defaultValue: 'The choice in this tile filters the page: {{list}}', list: list(own) }) : '',
    acting.length ? t('crossFilter.marker.filteredBy', { defaultValue: 'Filtered by: {{list}}', list: list(acting) }) : ''
  ].filter(Boolean).join(' · ');
  const text = [
    source ? t('crossFilter.marker.source', { defaultValue: 'choice' }) : '',
    acting.length ? t('crossFilter.marker.filtered', { defaultValue: 'filtered' }) : ''
  ].filter(Boolean).join(' · ');
  return (
    <span ref={ref} className={`apb-cf-marker${source ? ' apb-cf-marker--source' : ''}`} role="note" title={title} aria-label={title}>
      <ListFilter size={11} aria-hidden />
      {text}
    </span>
  );
};

export default CrossFilterMarker;

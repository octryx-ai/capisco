import React from 'react';
import { useTranslation } from 'react-i18next';
import { PropField, PropGroup, ToggleField } from '../../components/props';
import { useAppBuilderStore } from '../../store';
import type { PageQueryDef } from '../../store/slices/pageQuerySlice';
import type { HeaderLive } from '../model';
import { DEFAULT_LIVE, defaultLiveOf, liveOptionsOf } from '../model';
import { liveText } from '../labels';

/** Queries that can follow the live update: not derived, no fixed refresh of their own, not already linked elsewhere. */
export const unlinkedQueries = (queries: PageQueryDef[], live: string): PageQueryDef[] =>
  queries.filter(q => !q.derive && q.refreshFrom !== live && !q.refreshFrom && !q.refreshIntervalMs);

/**
 * The live update part of the card: on/off, the interval the page opens with, and how many queries follow it. New
 * tiles follow it by themselves; older ones are linked with one click (their refreshFrom names the live filter).
 */
export const LiveSettings: React.FC<{ live: HeaderLive | null | undefined; onChange: (live: HeaderLive | null) => void }> = ({ live, onChange }) => {
  const { t } = useTranslation();
  const pageQueries = useAppBuilderStore(s => s.pageQueries);
  const title = t('pageFilters.settings.live', { defaultValue: 'Auto refresh' });
  if (!live) {
    return (
      <PropGroup title={title}>
        <ToggleField
          label={t('pageFilters.settings.liveOn', { defaultValue: 'Viewers choose an auto refresh' })}
          checked={false}
          onChange={() => onChange({ name: 'live', defaultValue: 'off', options: DEFAULT_LIVE })}
        />
      </PropGroup>
    );
  }
  const queries = Object.values(pageQueries || {});
  const following = queries.filter(q => q.refreshFrom === live.name).length;
  const unlinked = unlinkedQueries(queries, live.name);
  const link = () => {
    const names = new Set(unlinked.map(q => q.name));
    useAppBuilderStore.getState().setPageQueries(queries.map(q => (names.has(q.name) ? { ...q, refreshFrom: live.name } : q)));
  };
  return (
    <PropGroup title={title}>
      <ToggleField label={t('pageFilters.settings.liveOn', { defaultValue: 'Viewers choose an auto refresh' })} checked onChange={() => onChange(null)} />
      <PropField label={t('pageFilters.settings.default', { defaultValue: 'When the page opens' })}>
        <select value={defaultLiveOf(live)} onChange={e => onChange({ ...live, defaultValue: e.target.value })}>
          {liveOptionsOf(live).map(o => (
            <option key={o} value={o}>
              {liveText(t, o)}
            </option>
          ))}
        </select>
      </PropField>
      <p className="apb-prop-note" role="status">
        {t('pageFilters.settings.liveFollowing', {
          defaultValue: '{{n}} of {{total}} queries follow it (refreshFrom "{{name}}").',
          n: following,
          total: queries.length,
          name: live.name
        })}
      </p>
      {unlinked.length > 0 && (
        <button type="button" className="apb-prop-button" onClick={link}>
          {t('pageFilters.settings.liveLink', { defaultValue: 'Link the other {{n}} queries', n: unlinked.length })}
        </button>
      )}
    </PropGroup>
  );
};

export default LiveSettings;

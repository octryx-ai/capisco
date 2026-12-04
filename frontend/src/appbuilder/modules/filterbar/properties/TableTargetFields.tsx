import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppBuilderStore } from '../../../store';
import { resolveI18n } from '../../../utils/textResolve';
import { PropField } from '../../../components/props/PropField';

/** Table mode: which table's shared filters and views the bar shows, and how many chips stay visible. */
export const TableTargetFields: React.FC<{ p: Record<string, any>; update: (key: string, value: string) => void }> = ({ p, update }) => {
  const { t } = useTranslation();
  const containers = useAppBuilderStore(state => state.containers);
  const tables = useMemo(() => containers.flatMap(container => container.components).filter(widget => widget.type === 'aggrid'), [containers]);
  const target = String(p.targetComponentId || '');
  const missing = !!target && !tables.some(table => table.id === target);

  return (
    <>
      <PropField
        label={t('props.filterbar.targetTable', { defaultValue: 'Target table' })}
        hint={missing ? t('props.filterbar.targetMissing', { defaultValue: 'The configured table is not present on this page.' }) : undefined}
      >
        <select value={target} onChange={event => update('targetComponentId', event.target.value)}>
          <option value="">{t('props.filterbar.chooseTable', { defaultValue: 'Choose a table' })}</option>
          {missing && (
            <option value={target} disabled>
              {target} · {t('pageQueries.providerUnavailable', { defaultValue: 'unavailable' })}
            </option>
          )}
          {tables.map(table => (
            <option key={table.id} value={table.id}>
              {resolveI18n(table.content, t) || table.id} ({table.id})
            </option>
          ))}
        </select>
      </PropField>
      <PropField label={t('props.filterbar.visibleChips', { defaultValue: 'Visible filter chips' })}>
        <input type="number" min={1} max={24} value={p.visibleFilterCount || '6'} onChange={event => update('visibleFilterCount', event.target.value)} />
      </PropField>
      <p className="apb-prop-note">
        {t('props.filterbar.tableHint', {
          defaultValue: 'Fields, required filters and saved views come from the target table. Additional active filters can be expanded.'
        })}
      </p>
    </>
  );
};

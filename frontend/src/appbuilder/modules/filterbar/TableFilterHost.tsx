import React, { useCallback, useContext, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { PageIdentityContext } from '../../hooks/PageIdentityContext';
import type { ComponentRenderProps } from '../registry';
import { resolveI18n } from '../../utils/textResolve';
import {
  getTableFilterSnapshot,
  registerTableFilterHost,
  registerTableFilterSource,
  subscribeTableFilters,
  tableFilterScope,
  visibleTableFilterCount
} from './TableFilterRegistry';

function useTableFilterSnapshot(key: string | null) {
  const subscribe = useCallback((notify: () => void) => subscribeTableFilters(key, notify), [key]);
  const snapshot = useCallback(() => getTableFilterSnapshot(key), [key]);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** Freely positioned Builder host. It never owns filters or reads a dataset. */
export function TableFilterHost({ component, editMode }: ComponentRenderProps) {
  const { t } = useTranslation();
  const pageId = useContext(PageIdentityContext);
  const targetId = String(component.properties?.targetComponentId || '').trim();
  const key = tableFilterScope(pageId, targetId);
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const count = visibleTableFilterCount(component.properties?.visibleFilterCount);
  const snapshot = useTableFilterSnapshot(editMode ? null : key);
  useLayoutEffect(() => {
    if (editMode || !element || !key) return;
    return registerTableFilterHost(key, { element, visibleFilterCount: count });
  }, [key, element, count, editMode]);

  const firstHost = snapshot.target?.element === element;
  const connected = firstHost && snapshot.tableCount === 1;
  const label = resolveI18n(component.content, t);
  let message = '';
  if (editMode)
    message = targetId
      ? t('filterbar.table.connectedHint', { defaultValue: 'Filters for {{targetId}}. Fields and saved views come from the table.', targetId })
      : t('filterbar.table.chooseTarget', { defaultValue: 'Choose a target table in the properties.' });
  else if (!targetId) message = t('filterbar.table.notConfigured', { defaultValue: 'Target table is not configured.' });
  else if (!key) message = t('filterbar.table.noPageContext', { defaultValue: 'Page context for table filters is unavailable.' });
  else if (snapshot.hostCount > 1 && !firstHost)
    message = t('filterbar.table.alreadyConnected', { defaultValue: 'A filter widget is already connected to this table.' });
  else if (snapshot.tableCount > 1) message = t('filterbar.table.ambiguous', { defaultValue: 'The target table is ambiguous on this page.' });
  else if (!connected) message = t('filterbar.table.unavailable', { defaultValue: 'Target table is unavailable or hidden.' });

  return (
    <section aria-label={label || t('filterbar.table.label', { defaultValue: 'Table filters' })}>
      {label && <h2 className="apb-record-title">{label}</h2>}
      {message && (
        <p role="status" style={{ fontSize: 14, color: 'var(--apb-muted)', margin: '8px 0' }}>
          {message}
        </p>
      )}
      <div ref={setElement} data-table-filter-host={targetId} />
    </section>
  );
}

interface TableFilterSlotProps {
  tableId: string;
  editMode: boolean;
  inlineEnabled: boolean;
  renderInline: (children: React.ReactNode) => React.ReactNode;
  children: (options: { external: boolean; visibleFilterCount: number }) => React.ReactNode;
}
/** Move the table's existing controls, including its callbacks, into the host. */
export function TableFilterSlot({ tableId, editMode, inlineEnabled, renderInline, children }: TableFilterSlotProps) {
  const pageId = useContext(PageIdentityContext);
  const key = editMode ? null : tableFilterScope(pageId, tableId);
  const snapshot = useTableFilterSnapshot(key);
  useLayoutEffect(() => registerTableFilterSource(key), [key]);
  const target = snapshot.tableCount === 1 ? snapshot.target : null;
  if (target) return createPortal(children({ external: true, visibleFilterCount: target.visibleFilterCount }), target.element);
  return inlineEnabled ? <>{renderInline(children({ external: false, visibleFilterCount: 6 }))}</> : null;
}

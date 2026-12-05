import type { TFunc } from '../../../../utils/translateFunction';
import type { ContainerComponent } from '../../../types/component';
import type { ActionButtonConfig } from '../shared/types';
import { ActionBar } from './ActionBar';

interface TableActionPanelProps {
  component: ContainerComponent;
  getActionButtons: () => ActionButtonConfig[];
  selectedRows: any[];
  handleActionClick: (action: ActionButtonConfig, selectedData: any) => void;
  pendingApprovals: Record<string, number>;
  t: TFunc;
}

export function TableActionPanel({
  component, getActionButtons, selectedRows, handleActionClick, pendingApprovals, t,
}: TableActionPanelProps) {
  if (component.properties?.showActionBar !== 'true') return null;
  const actionBar = (
    <ActionBar
      actionButtons={getActionButtons()}
      selectedRows={selectedRows}
      onActionClick={handleActionClick}
      pendingApprovals={pendingApprovals}
    />
  );

  if (component.properties?.compactActions !== 'true') return actionBar;
  return (
    <details style={{ marginBottom: 8, border: '1px solid var(--apb-border)', borderRadius: 'var(--apb-radius)' }}>
      <summary style={{ padding: '8px 12px', fontSize: 14, fontWeight: 500, cursor: 'pointer' }}>
        {t('table.actions', { defaultValue: 'Actions' })} · {selectedRows.length} {t('table.selected', { defaultValue: 'selected' })}
      </summary>
      {actionBar}
    </details>
  );
}

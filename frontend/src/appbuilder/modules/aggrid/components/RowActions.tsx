import React from 'react';
import type { ColDef, ICellRendererParams } from 'ag-grid-community';
import i18next from 'i18next';
import { AppIcon } from '../../../utils/AppIcon';
import { resolveI18n } from '../../../utils/textResolve';
import { getBindingContextSnapshot, resolveBindingString } from '../../../utils/binding';
import { isShown } from '../../../components/canvas/ConditionalContainer';

/**
 * aggrid rowActions, e.g. '[{"id":"review","label":"t:order.review","drawerId":"review-drawer","visibleWhen":"{{row.status === \'open\'}}"}]': small
 * buttons in a right-pinned technical column.
 * A click selects that row like a row click and, with drawerId, opens that drawer container with the row as data.
 */
export interface RowActionConfig {
  id: string;
  /** Button text; 't:key' allowed. */
  label: string;
  /** Lucide (or react-icons / FontAwesome) icon name. */
  icon?: string;
  tone?: 'primary' | 'neutral' | 'danger';
  /** Container id of a drawer (presentation 'drawer') opened with the row as data. */
  drawerId?: string;
  /** {{...}} binding evaluated per row, {{row.<field>}} = that row; falsy hides the button. */
  visibleWhen?: string;
}

export const ROW_ACTIONS_COLUMN_ID = '__rowActions__';
const MAX_ROW_ACTIONS = 6;

const str = (value: unknown): string | undefined => (typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined);

/** JSON string or array -> valid actions (id + label required, unique ids, at most 6). */
export const parseRowActions = (raw: unknown): RowActionConfig[] => {
  let list: unknown = raw;
  if (typeof raw === 'string') {
    if (!raw.trim()) return [];
    try {
      list = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: RowActionConfig[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const id = str((item as any).id),
      label = str((item as any).label);
    if (!id || !label || seen.has(id)) continue;
    seen.add(id);
    const tone = (item as any).tone;
    out.push({
      id,
      label,
      icon: str((item as any).icon),
      tone: tone === 'primary' || tone === 'danger' ? tone : 'neutral',
      drawerId: str((item as any).drawerId),
      visibleWhen: str((item as any).visibleWhen)
    });
    if (out.length >= MAX_ROW_ACTIONS) break;
  }
  return out;
};

/** Per-row visibility: {{...}} with the grid row as {{row}} (plus selection, queries, params, ...). */
export const rowActionVisible = (action: RowActionConfig, row: Record<string, any> | null | undefined): boolean => {
  const when = action.visibleWhen;
  if (!when) return true;
  if (!when.includes('{{')) return isShown(when);
  return isShown(resolveBindingString(when, { ...getBindingContextSnapshot(), row: row ?? null }));
};

export type RowActionHandler = (action: RowActionConfig, node: any, row: Record<string, any>) => void;

const TONES: Record<NonNullable<RowActionConfig['tone']>, React.CSSProperties> = {
  primary: {
    background: 'var(--cs-accent, var(--apb-primary, #2f5ba8))',
    color: 'var(--cs-on-accent, #ffffff)',
    borderColor: 'var(--cs-accent, var(--apb-primary, #2f5ba8))'
  },
  neutral: { background: 'var(--apb-surface, #ffffff)', color: 'var(--apb-text, #4a5058)', borderColor: 'var(--apb-border, #d6d9de)' },
  danger: {
    background: 'var(--apb-surface, #ffffff)',
    color: 'var(--cs-danger-ink)',
    borderColor: 'color-mix(in srgb, var(--cs-danger) 40%, var(--apb-surface))'
  }
};

type CellProps = ICellRendererParams & { actions: RowActionConfig[]; onAction: RowActionHandler; editMode?: boolean };

export const RowActionsCell: React.FC<CellProps> = ({ data, node, actions, onAction, editMode }) => {
  if (!data) return null;
  const t = i18next.t.bind(i18next) as any;
  const shown = actions.filter(action => editMode || rowActionVisible(action, data));
  return (
    <div className="apb-row-actions" style={{ display: 'flex', gap: 6, alignItems: 'center', height: '100%' }}>
      {shown.map(action => {
        const label = resolveI18n(action.label, t);
        return (
          <button
            key={action.id}
            type="button"
            data-row-action={action.id}
            disabled={editMode}
            onClick={event => {
              event.preventDefault();
              onAction(action, node, data);
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              padding: '2px 8px',
              fontSize: 12,
              lineHeight: '18px',
              border: '1px solid',
              borderRadius: 'var(--apb-radius-sm)',
              cursor: editMode ? 'default' : 'pointer',
              whiteSpace: 'nowrap',
              ...TONES[action.tone || 'neutral']
            }}
          >
            {action.icon && <AppIcon icon={action.icon} size={13} />}
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
};

/** Width that fits the buttons without measuring: label length + icon + padding. */
const columnWidth = (actions: RowActionConfig[]): number => {
  const t = i18next.t.bind(i18next) as any;
  const sum = actions.reduce((acc, action) => acc + 22 + resolveI18n(action.label, t).length * 7 + (action.icon ? 17 : 0), 0);
  return Math.max(80, Math.min(480, sum + (actions.length - 1) * 6 + 20));
};

/** The pinned-right column carrying the buttons. */
export const rowActionsColumn = (actions: RowActionConfig[], onAction: RowActionHandler, editMode: boolean, headerName = ''): ColDef => {
  const width = columnWidth(actions);
  return {
    colId: ROW_ACTIONS_COLUMN_ID,
    headerName,
    pinned: 'right',
    width,
    minWidth: width,
    flex: 0,
    suppressSizeToFit: true,
    lockPinned: true,
    lockPosition: 'right',
    suppressMovable: true,
    sortable: false,
    filter: false,
    resizable: false,
    suppressHeaderMenuButton: true,
    suppressNavigable: false,
    cellRenderer: RowActionsCell,
    cellRendererParams: { actions, onAction, editMode },
    cellStyle: { display: 'flex', alignItems: 'center' }
  } as ColDef;
};

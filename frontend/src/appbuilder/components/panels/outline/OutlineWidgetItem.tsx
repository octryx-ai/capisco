import React from 'react';
import { useTranslation } from 'react-i18next';
import { Box, ChevronDown, ChevronUp, Copy, Database, EyeOff, Maximize2, Trash2, Zap } from 'lucide-react';
import { ContainerComponent } from '../../../types';
import { widgetLabel } from './outlineLabels';
import { countEvents, hasConditionalVisibility, hasDataBinding } from './outlineBadges';
import { focusAdjacentTreeRow } from './outlineTreeFocus';
import type { OutlineDragDrop } from './useOutlineDragDrop';
import type { OutlineTreeActions } from './useOutlineTreeActions';

interface OutlineWidgetItemProps {
  containerId: string;
  comp: ContainerComponent;
  compIdx: number;
  listLen: number;
  isSelected: boolean;
  drag: OutlineDragDrop;
  actions: OutlineTreeActions;
  onOpenFocusEditor?: (containerId: string, component: ContainerComponent) => void;
}

/** One widget row of the outline: drag & drop, keyboard navigation, badges and row actions. */
export const OutlineWidgetItem: React.FC<OutlineWidgetItemProps> = ({ containerId, comp, compIdx, listLen, isSelected, drag, actions, onOpenFocusEditor }) => {
  const { t } = useTranslation();
  const key = `${containerId}:${comp.id}`;
  const compName = widgetLabel(comp, t);
  const hasCond = hasConditionalVisibility(comp);
  const bound = hasDataBinding(comp);
  const evCount = countEvents(comp);
  const tabId = typeof comp.properties?.sectionTab === 'string' ? comp.properties.sectionTab : undefined;

  return (
    <li role="treeitem" aria-selected={isSelected}>
      <div
        className="ab-tree-row"
        tabIndex={0}
        data-selected={isSelected || undefined}
        data-drop-target={drag.dropTargetKey === `w:${key}` || undefined}
        draggable
        onDragStart={e => {
          e.stopPropagation();
          e.dataTransfer.effectAllowed = 'move';
          drag.setDragItem({ kind: 'widget', containerId, componentId: comp.id });
        }}
        onDragOver={e => {
          if (!drag.dragItem || drag.dragItem.kind !== 'widget') return;
          e.preventDefault();
          e.stopPropagation();
          drag.setDropTargetKey(`w:${key}`);
        }}
        onDragLeave={() => drag.clearDropTarget(`w:${key}`)}
        onDrop={e => {
          e.preventDefault();
          e.stopPropagation();
          drag.handleDropOnWidget(containerId, comp.id);
        }}
        onDragEnd={drag.endDrag}
        onClick={e => actions.handleSelectComponent(containerId, comp.id, e, tabId)}
        onKeyDown={e => {
          if (e.target !== e.currentTarget) return;
          if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
            e.preventDefault();
            actions.moveComponent(containerId, comp.id, e.key === 'ArrowUp' ? -1 : 1);
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            focusAdjacentTreeRow(e.currentTarget, 1);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            focusAdjacentTreeRow(e.currentTarget, -1);
          } else if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            actions.openComponent(containerId, comp.id, tabId);
          }
        }}
      >
        <span style={{ color: 'var(--apb-muted)', display: 'inline-flex', flex: 'none' }}>
          <Box size={12} />
        </span>
        <span className="ab-tree-label" title={`${compName} (${comp.type})`}>
          {compName}
        </span>
        {bound && (
          <span title={t('editor.hasDataBinding', { defaultValue: 'Bound to dataset / query' })} style={{ color: 'var(--cs-accent)', display: 'inline-flex' }}>
            <Database size={10} />
          </span>
        )}
        {evCount > 0 && (
          <span title={t('editor.hasEvents', { defaultValue: '{{n}} events attached', n: evCount })} style={{ color: 'var(--cs-ok)', display: 'inline-flex' }}>
            <Zap size={10} />
          </span>
        )}
        {hasCond && (
          <span
            title={t('editor.conditionalVisibility', { defaultValue: 'Conditional visibility' })}
            style={{ color: 'var(--cs-warn)', display: 'inline-flex' }}
          >
            <EyeOff size={10} />
          </span>
        )}
        <span className="ab-tree-pill">{comp.type}</span>
        <span className="ab-tree-actions">
          {onOpenFocusEditor && (
            <button
              type="button"
              className="ab-tree-act"
              title={t('editor.openFocusEditor', { defaultValue: 'Focus Editor (Shift+F)' })}
              aria-label={t('editor.openFocusEditor', { defaultValue: 'Open Focus Editor' })}
              onClick={e => {
                e.stopPropagation();
                onOpenFocusEditor(containerId, comp);
              }}
            >
              <Maximize2 size={11} />
            </button>
          )}
          {compIdx > 0 && (
            <button
              type="button"
              className="ab-tree-act"
              title={t('editor.moveUp', { defaultValue: 'Move widget up' })}
              aria-label={t('editor.moveUp', { defaultValue: 'Move widget up' })}
              onClick={e => {
                e.stopPropagation();
                actions.moveComponent(containerId, comp.id, -1);
              }}
            >
              <ChevronUp size={11} />
            </button>
          )}
          {compIdx < listLen - 1 && (
            <button
              type="button"
              className="ab-tree-act"
              title={t('editor.moveDown', { defaultValue: 'Move widget down' })}
              aria-label={t('editor.moveDown', { defaultValue: 'Move widget down' })}
              onClick={e => {
                e.stopPropagation();
                actions.moveComponent(containerId, comp.id, 1);
              }}
            >
              <ChevronDown size={11} />
            </button>
          )}
          <button
            type="button"
            className="ab-tree-act"
            title={t('editor.duplicateComponent', { defaultValue: 'Duplicate widget' })}
            aria-label={t('editor.duplicateComponent', { defaultValue: 'Duplicate widget' })}
            onClick={e => {
              e.stopPropagation();
              actions.duplicateComponent(containerId, comp);
            }}
          >
            <Copy size={10} />
          </button>
          <button
            type="button"
            className="ab-tree-act"
            data-danger="true"
            title={t('common.delete', { defaultValue: 'Delete' })}
            aria-label={t('common.delete', { defaultValue: 'Delete' })}
            onClick={e => {
              e.stopPropagation();
              actions.deleteComponent(containerId, comp.id);
            }}
          >
            <Trash2 size={11} />
          </button>
        </span>
      </div>
    </li>
  );
};

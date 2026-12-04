import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Columns,
  Copy,
  EyeOff,
  LayoutGrid,
  Pencil,
  Plus,
  Square,
  Trash2
} from 'lucide-react';
import { Container } from '../../../types';
import { sectionLayoutShort } from './outlineLabels';
import { focusAdjacentTreeRow } from './outlineTreeFocus';
import type { OutlineDragDrop } from './useOutlineDragDrop';
import type { OutlineTreeActions } from './useOutlineTreeActions';

const containerIcon = (layoutType?: string) => {
  if (layoutType === 'columns') return <Columns size={13} />;
  if (layoutType === 'full-width') return <Square size={13} />;
  return <LayoutGrid size={13} />;
};

interface OutlineSectionRowProps {
  container: Container;
  index: number;
  sectionCount: number;
  label: string;
  isExpanded: boolean;
  hasChildren: boolean;
  isSelected: boolean;
  drag: OutlineDragDrop;
  actions: OutlineTreeActions;
  setSectionCollapsed: (containerId: string, collapsed: boolean) => void;
  toggleSectionCollapsed: (containerId: string) => void;
  onQuickInsertInContainer?: (containerId: string) => void;
}

/** The row of a section in the outline: drag & drop, keyboard navigation, inline rename and row actions. */
export const OutlineSectionRow: React.FC<OutlineSectionRowProps> = ({
  container,
  index,
  sectionCount,
  label,
  isExpanded,
  hasChildren,
  isSelected,
  drag,
  actions,
  setSectionCollapsed,
  toggleSectionCollapsed,
  onQuickInsertInContainer
}) => {
  const { t } = useTranslation();
  const isRenaming = actions.renamingId === container.id;
  const dropKey = `sec:${container.id}`;

  return (
    <div
      className="ab-tree-row"
      tabIndex={0}
      data-selected={isSelected || undefined}
      data-drop-target={drag.dropTargetKey === dropKey || undefined}
      draggable={!isRenaming}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move';
        drag.setDragItem({ kind: 'section', containerId: container.id });
      }}
      onDragOver={(e) => {
        if (!drag.dragItem) return;
        e.preventDefault();
        drag.setDropTargetKey(dropKey);
      }}
      onDragLeave={() => drag.clearDropTarget(dropKey)}
      onDrop={(e) => {
        e.preventDefault();
        drag.handleDropOnSection(container.id);
      }}
      onDragEnd={drag.endDrag}
      onClick={() => actions.handleSelectContainer(container.id)}
      onKeyDown={(e) => {
        if (isRenaming) return;
        if (e.target !== e.currentTarget) return;
        if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
          e.preventDefault();
          actions.moveContainer(index, e.key === 'ArrowUp' ? -1 : 1);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          focusAdjacentTreeRow(e.currentTarget, 1);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          focusAdjacentTreeRow(e.currentTarget, -1);
        } else if (e.key === 'ArrowRight' && !isExpanded) {
          e.preventDefault();
          setSectionCollapsed(container.id, false);
        } else if (e.key === 'ArrowLeft' && isExpanded) {
          e.preventDefault();
          setSectionCollapsed(container.id, true);
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          actions.handleSelectContainer(container.id);
        } else if (e.key === 'F2') {
          e.preventDefault();
          actions.startRename(container.id, label);
        }
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        actions.startRename(container.id, label);
      }}
    >
      <button
        type="button"
        className="ab-tree-toggle"
        onClick={(e) => {
          e.stopPropagation();
          toggleSectionCollapsed(container.id);
        }}
        aria-label={isExpanded ? 'Collapse section' : 'Expand section'}
      >
        {hasChildren
          ? (isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />)
          : null}
      </button>
      <span style={{ color: 'var(--apb-muted)', display: 'inline-flex', flex: 'none' }}>
        {containerIcon(container.layoutType)}
      </span>
      {isRenaming ? (
        <input
          type="text"
          className="ab-tree-rename"
          value={actions.renameDraft}
          autoFocus
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => actions.setRenameDraft(e.target.value)}
          onBlur={() => actions.commitRename(container.id)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') actions.commitRename(container.id);
            if (e.key === 'Escape') actions.cancelRename();
          }}
        />
      ) : (
        <span className="ab-tree-label" title={`${label} (double-click to rename)`}>{label}</span>
      )}
      {Boolean(container.visibleWhen) && (
        <span title={t('editor.conditionalVisibility', { defaultValue: 'Conditional visibility' })} style={{ color: 'var(--cs-warn)', display: 'inline-flex' }}>
          <EyeOff size={11} />
        </span>
      )}
      <span className="ab-tree-pill">{sectionLayoutShort(container)}</span>
      <span className="ab-tree-actions">
        {onQuickInsertInContainer && (
          <button
            type="button"
            className="ab-tree-act"
            title={t('editor.addWidgetHere', { defaultValue: 'Insert widget here (/)' })}
            aria-label={t('editor.addWidgetHere', { defaultValue: 'Insert widget here' })}
            onClick={(e) => {
              e.stopPropagation();
              actions.quickInsertTarget(container.id);
              onQuickInsertInContainer(container.id);
            }}
          >
            <Plus size={11} />
          </button>
        )}
        {index > 0 && (
          <button
            type="button"
            className="ab-tree-act"
            title={t('editor.moveUp', { defaultValue: 'Move section up (Alt+↑)' })}
            aria-label={t('editor.moveUp', { defaultValue: 'Move section up' })}
            onClick={(e) => {
              e.stopPropagation();
              actions.moveContainer(index, -1);
            }}
          >
            <ChevronUp size={11} />
          </button>
        )}
        {index < sectionCount - 1 && (
          <button
            type="button"
            className="ab-tree-act"
            title={t('editor.moveDown', { defaultValue: 'Move section down (Alt+↓)' })}
            aria-label={t('editor.moveDown', { defaultValue: 'Move section down' })}
            onClick={(e) => {
              e.stopPropagation();
              actions.moveContainer(index, 1);
            }}
          >
            <ChevronDown size={11} />
          </button>
        )}
        <button
          type="button"
          className="ab-tree-act"
          title={t('editor.renameSection', { defaultValue: 'Rename section' })}
          aria-label={t('editor.renameSection', { defaultValue: 'Rename section' })}
          onClick={(e) => {
            e.stopPropagation();
            actions.startRename(container.id, label);
          }}
        >
          <Pencil size={10} />
        </button>
        <button
          type="button"
          className="ab-tree-act"
          title={t('editor.duplicateSection', { defaultValue: 'Duplicate section' })}
          aria-label={t('editor.duplicateSection', { defaultValue: 'Duplicate section' })}
          onClick={(e) => {
            e.stopPropagation();
            actions.duplicateContainer(container, index);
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
          onClick={(e) => {
            e.stopPropagation();
            actions.deleteContainer(container.id);
          }}
        >
          <Trash2 size={11} />
        </button>
      </span>
    </div>
  );
};

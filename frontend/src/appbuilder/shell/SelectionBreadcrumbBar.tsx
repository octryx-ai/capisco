import React from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp, ChevronRight, Clipboard, Copy, Maximize2, Plus, Trash2 } from 'lucide-react';
import { useAppBuilderStore } from '../store';
import { resolveI18n } from '../utils/textResolve';
import type { Container, ContainerComponent } from '../types';
import type { SelectedComponentEntry } from './selectedComponents';

/** Breadcrumb of the current selection (page, section, widget) with contextual quick actions. */
export const SelectionBreadcrumbBar: React.FC<{
  selectedContainer: Container | null;
  selectedComponent: SelectedComponentEntry | null;
  clipboardWidget: ContainerComponent | null;
  onOpenFocus: () => void;
  onMove: (delta: -1 | 1) => void;
  onDuplicate: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onDelete: () => void;
}> = ({ selectedContainer, selectedComponent, clipboardWidget, onOpenFocus, onMove, onDuplicate, onCopy, onPaste, onDelete }) => {
  const { t } = useTranslation();
  const pageTitle = useAppBuilderStore((state) => state.settings.title);
  const clearSelection = useAppBuilderStore((state) => state.clearSelection);
  const selectContainer = useAppBuilderStore((state) => state.selectContainer);

  return (
    <div className="ab-crumb-bar">
      <nav className="ab-crumbs" aria-label={t('editor.selectionPath', { defaultValue: 'Selection path' })}>
        <button type="button" className="ab-crumb" onClick={() => clearSelection()}>
          {pageTitle || 'Page'}
        </button>
        {selectedContainer && (
          <>
            <ChevronRight size={11} className="ab-crumb-sep" />
            <button
              type="button"
              className="ab-crumb"
              data-active={!selectedComponent || undefined}
              onClick={() => selectContainer(selectedContainer.id, { resetComponentSelection: true })}
            >
              {resolveI18n(selectedContainer.disclosureTitle, t) || selectedContainer.layoutType || 'Section'}
            </button>
          </>
        )}
        {selectedComponent && (
          <>
            <ChevronRight size={11} className="ab-crumb-sep" />
            <span className="ab-crumb" data-active="true">
              {resolveI18n(selectedComponent.component.properties?.title, t) || selectedComponent.component.type}
              <span className="ab-crumb-id">#{selectedComponent.component.id}</span>
            </span>
          </>
        )}
      </nav>

      <div className="ab-crumb-actions">
        {selectedComponent && (
          <button
            type="button"
            className="ab-crumb-act"
            onClick={onOpenFocus}
            title="Focus Editor (Shift+F)"
          >
            <Maximize2 size={11} />
            <span>Focus</span>
          </button>
        )}
        {(selectedComponent || selectedContainer) && (
          <>
            <button type="button" className="ab-crumb-act" onClick={() => onMove(-1)} title="Move up (Alt+↑)">
              <ArrowUp size={11} />
            </button>
            <button type="button" className="ab-crumb-act" onClick={() => onMove(1)} title="Move down (Alt+↓)">
              <ArrowDown size={11} />
            </button>
            <button type="button" className="ab-crumb-act" onClick={onDuplicate} title="Duplicate (⌘D)">
              <Copy size={11} />
              <span>Duplicate</span>
            </button>
          </>
        )}
        {selectedComponent && (
          <button type="button" className="ab-crumb-act" onClick={onCopy} title="Copy widget (⌘C)">
            <Clipboard size={11} />
            <span>Copy</span>
          </button>
        )}
        {clipboardWidget && (
          <button type="button" className="ab-crumb-act" data-accent="true" onClick={onPaste} title="Paste copied widget (⌘V)">
            <Plus size={11} />
            <span>Paste {clipboardWidget.type}</span>
          </button>
        )}
        {(selectedComponent || selectedContainer) && (
          <button type="button" className="ab-crumb-act" data-danger="true" onClick={onDelete} title="Delete (⌫)">
            <Trash2 size={11} />
          </button>
        )}
      </div>
    </div>
  );
};

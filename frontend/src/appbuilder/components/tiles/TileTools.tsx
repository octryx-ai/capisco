import React, { useContext } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Settings } from 'lucide-react';
import type { ContainerComponent } from '../../types';
import { offersWidgetEditor } from '../widgeteditor/model/source';
import { TileMenu } from './TileMenu';
import { TileChromeContext, readsData, requestAddTile } from './tileEvents';
import { conditionOf } from './conditional';
import { ConditionalBadge } from './ConditionalBadge';
import { InConditionalSlot } from './ConditionalSlot';
import './tiles.css';

interface Props {
  component: ContainerComponent;
  containerId: string;
  module: { label?: string; icon?: React.ReactNode };
  editMode: boolean;
  /** the drag handle of the container the tile sits in (each container moves tiles its own way) */
  dragHandle?: React.ReactNode;
  /** a short note after the type (e.g. "full width") */
  note?: React.ReactNode;
  onSettings: () => void;
  /** offer "+" on the tile's lower edge (a new tile right after this one) */
  insertAfter?: boolean;
}

/**
 * Tile chrome besides its content: in edit mode the tool strip, a "+" below and the condition hint; in builder view mode
 * only the ⋯ of data tiles. The published viewer provides no context, so its tiles stay unchanged.
 */
export const TileTools: React.FC<Props> = ({ component, containerId, module, editMode, dragHandle, note, onSettings, insertAfter = true }) => {
  const { t } = useTranslation();
  const chrome = useContext(TileChromeContext);
  if (!editMode) {
    const dataTile = offersWidgetEditor(component.type) || readsData(component.properties);
    return chrome.menuInView && dataTile
      ? <div className="apb-tile-viewmenu"><TileMenu component={component} containerId={containerId} editMode={false} /></div>
      : null;
  }
  const typeLabel = t(`palette.type.${component.type}`, { defaultValue: module.label || component.type });
  return (
    <>
      <div className="apb-editor-component-header apb-tile-strip">
        {dragHandle}
        {module.icon}
        <span>{typeLabel}</span>
        {note}
        <button type="button" onClick={event => { event.stopPropagation(); onSettings(); }}
          title={t('editor.componentSettings', { defaultValue: 'Open component settings' })}
          aria-label={t('editor.componentSettings', { defaultValue: 'Open component settings' })}>
          <Settings size={12} aria-hidden="true" />
        </button>
        <TileMenu component={component} containerId={containerId} editMode onStrip />
      </div>
      {insertAfter && (
        <button type="button" className="apb-tile-insert"
          aria-label={t('tiles.add.here', { defaultValue: 'Add a tile here' })} title={t('tiles.add.here', { defaultValue: 'Add a tile here' })}
          onClick={event => { event.stopPropagation(); requestAddTile({ containerId, afterId: component.id }); }}>
          <Plus size={14} aria-hidden="true" />
        </button>
      )}
    </>
  );
};

/** The condition of a conditional tile in the editor, in words (null elsewhere and inside a slot, whose switch says it). */
export const TileCondition: React.FC<{ component: ContainerComponent; editMode: boolean }> = ({ component, editMode }) => {
  const inSlot = useContext(InConditionalSlot);
  const when = editMode && !inSlot ? conditionOf(component) : null;
  return when ? <ConditionalBadge when={when} /> : null;
};

/** The attributes of a tile's outer element: focusable in edit mode, its selection for the strip. */
export const tileAttributes = (editMode: boolean, isSelected: boolean) => ({
  className: 'apb-tile',
  'data-tile-edit': editMode ? 'true' : undefined,
  'data-selected': editMode && isSelected ? 'true' : undefined,
  tabIndex: editMode ? 0 : undefined
});

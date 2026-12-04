import React from 'react';
import { useTranslation } from 'react-i18next';
import { Settings, Copy, X, Move } from 'lucide-react';
import { TileMenu } from '../../tiles/TileMenu';
import type { ContainerComponent } from '../../../types';
import type { ComponentModule } from '../../../modules/registry';

interface GridTileToolbarProps {
  component: ContainerComponent;
  module: ComponentModule;
  containerId: string;
  isSelected: boolean;
  size: { gridWidth: number; gridHeight: number };
  onSetSize: (componentId: string) => void;
  onComponentSettingsClick: (component: ContainerComponent, containerId: string) => void;
  onCloneComponent?: (componentId: string, containerId: string) => void;
  onDeleteComponent?: (componentId: string, containerId: string) => void;
}

const toolbarButtonStyle: React.CSSProperties = {
  background: 'none',
  border: 'none',
  color: 'white',
  cursor: 'pointer',
  padding: 0
};

/** Editor toolbar above a grid tile; it is the drag handle and holds size, settings, duplicate and delete actions. */
export const GridTileToolbar: React.FC<GridTileToolbarProps> = ({
  component,
  module,
  containerId,
  isSelected,
  size,
  onSetSize,
  onComponentSettingsClick,
  onCloneComponent,
  onDeleteComponent
}) => {
  const { t } = useTranslation();
  return (
    <div
      className="grid-item__toolbar"
      style={{
        position: 'absolute',
        top: '-18px',
        left: 0,
        backgroundColor: isSelected ? '#047857' : '#4a5058',
        color: 'white',
        fontSize: '11px',
        padding: '2px 8px',
        borderRadius: 'var(--apb-radius-sm)',
        display: 'flex',
        alignItems: 'center',
        gap: '4px',
        boxShadow: '0 4px 12px rgba(15, 23, 42, 0.3)',
        cursor: 'move',
        zIndex: 1000
      }}
    >
      <Move size={10} />
      {module.icon}
      <span>{t(`palette.type.${component.type}`, { defaultValue: module.label })}</span>
      <button
        className="grid-item__action"
        onClick={(event) => {
          event.stopPropagation();
          onSetSize(component.id);
        }}
        style={toolbarButtonStyle}
        title={t('editor.setSizeManually', { defaultValue: 'Set size manually' })}
      >
        ({size.gridWidth}×{size.gridHeight}px)
      </button>
      <button
        className="grid-item__action"
        onClick={(event) => {
          event.stopPropagation();
          onComponentSettingsClick(component, containerId);
        }}
        style={toolbarButtonStyle}
        title={t('editor.componentSettings', { defaultValue: 'Open component settings' })}
      >
        <Settings size={9} />
      </button>
      {onCloneComponent && (
        <button
          className="grid-item__action"
          onClick={(event) => {
            event.stopPropagation();
            onCloneComponent(component.id, containerId);
          }}
          style={toolbarButtonStyle}
          title={t('editor.duplicateComponent', { defaultValue: 'Duplicate component' })}
        >
          <Copy size={9} />
        </button>
      )}
      {onDeleteComponent && (
        <button
          className="grid-item__action"
          onClick={(event) => {
            event.stopPropagation();
            onDeleteComponent(component.id, containerId);
          }}
          style={toolbarButtonStyle}
          title={t('editor.deleteComponent', { defaultValue: 'Delete component' })}
        >
          <X size={9} />
        </button>
      )}
      <TileMenu component={component} containerId={containerId} editMode onStrip />
    </div>
  );
};

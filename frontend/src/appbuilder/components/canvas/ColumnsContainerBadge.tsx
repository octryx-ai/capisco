import React from 'react';
import { useTranslation } from 'react-i18next';
import { Columns, X, Settings, Copy } from 'lucide-react';
import { Container } from '../../types';
import { ConvertToFreeGridButton } from '../../freegrid/ConvertButton';

interface ColumnsContainerBadgeProps {
  container: Container;
  columnCount: number;
  root: HTMLDivElement | null;
  onContainerSettings?: (container: Container) => void;
  onCloneContainer?: (containerId: string) => void;
  onUpdateContainer?: (containerId: string, updates: Partial<Container>) => void;
  onDeleteContainer?: (containerId: string) => void;
}

/** Editor tag of a columns container with its settings, duplicate, convert and delete actions. */
export const ColumnsContainerBadge: React.FC<ColumnsContainerBadgeProps> = ({
  container, columnCount, root, onContainerSettings, onCloneContainer, onUpdateContainer, onDeleteContainer
}) => {
  const { t } = useTranslation();
  return (
    <div className="apb-container-badge">
      <Columns size={10} />
      <span>
        {t('editor.columnsTag', {
          defaultValue: '{{count}} columns',
          count: columnCount
        })}
      </span>
      <button
        onClick={(event) => {
          event.stopPropagation();
          onContainerSettings?.(container);
        }}
        title={t('editor.containerProperties', { defaultValue: 'Container properties' })}
      >
        <Settings size={10} />
      </button>
      {onCloneContainer && (
        <button
          onClick={(event) => {
            event.stopPropagation();
            onCloneContainer(container.id);
          }}
          style={{ background: 'none', border: 'none', color: 'white', cursor: 'pointer', padding: 0, marginLeft: '4px' }}
          title={t('editor.duplicateContainer', { defaultValue: 'Duplicate container' })}
        >
          <Copy size={10} />
        </button>
      )}
      {onUpdateContainer && <ConvertToFreeGridButton container={container} root={root} onConvert={updates => onUpdateContainer(container.id, updates)} />}
      {onDeleteContainer && (
        <button
          onClick={(event) => {
            event.stopPropagation();
            onDeleteContainer(container.id);
          }}
          style={{ background: 'none', border: 'none', color: 'white', cursor: 'pointer', padding: 0, marginLeft: '4px' }}
          title={t('editor.deleteContainer', { defaultValue: 'Delete container' })}
        >
          <X size={10} />
        </button>
      )}
    </div>
  );
};

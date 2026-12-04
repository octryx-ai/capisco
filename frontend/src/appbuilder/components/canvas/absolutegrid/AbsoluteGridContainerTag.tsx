import React from 'react';
import { useTranslation } from 'react-i18next';
import { Layout, Settings, Copy, X, Wand2 } from 'lucide-react';
import type { Container } from '../../../types';

interface AbsoluteGridContainerTagProps {
  container: Container;
  onContainerSettings?: (container: Container) => void;
  onTidyLayout?: (containerId: string) => void;
  onCloneContainer?: (containerId: string) => void;
  onDeleteContainer?: (containerId: string) => void;
}

const tagButtonStyle: React.CSSProperties = {
  background: 'none',
  border: 'none',
  color: 'white',
  cursor: 'pointer',
  padding: 0,
  marginLeft: '4px'
};

/** Editor tag above an absolute grid container: component count plus tidy, settings, duplicate and delete. */
export const AbsoluteGridContainerTag: React.FC<AbsoluteGridContainerTagProps> = ({
  container,
  onContainerSettings,
  onTidyLayout,
  onCloneContainer,
  onDeleteContainer
}) => {
  const { t } = useTranslation();
  return (
    <div
      style={{
        position: 'absolute',
        top: '-8px',
        left: '8px',
        // Darker blue: white 10px text on #3a6bbd only reaches 3.68:1, this gives 7.6:1.
        backgroundColor: '#26497f',
        color: 'white',
        fontSize: '11px',
        padding: '2px 8px',
        borderRadius: 'var(--apb-radius-sm)',
        display: 'flex',
        alignItems: 'center',
        gap: '4px',
        zIndex: 40
      }}
    >
      <Layout size={10} />
      <span>{t('editor.absoluteGridTag', { defaultValue: 'Absolute grid ({{n}} components)', n: container.components.length })}</span>
      {onTidyLayout && (
        <button
          onClick={(event) => {
            event.stopPropagation();
            onTidyLayout(container.id);
          }}
          style={tagButtonStyle}
          title={t('editor.tidyLayout', { defaultValue: 'Tidy layout' })}
        >
          <Wand2 size={10} />
        </button>
      )}
      <button
        onClick={(event) => {
          event.stopPropagation();
          if (onContainerSettings) {
            onContainerSettings(container);
          }
        }}
        style={tagButtonStyle}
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
          style={tagButtonStyle}
          title={t('editor.duplicateContainer', { defaultValue: 'Duplicate container' })}
        >
          <Copy size={10} />
        </button>
      )}
      {onDeleteContainer && (
        <button
          onClick={(event) => {
            event.stopPropagation();
            onDeleteContainer(container.id);
          }}
          style={tagButtonStyle}
          title={t('editor.deleteContainer', { defaultValue: 'Delete container' })}
        >
          <X size={10} />
        </button>
      )}
    </div>
  );
};

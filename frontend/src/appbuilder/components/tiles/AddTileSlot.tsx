import React from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { requestAddTile } from './tileEvents';
import './tiles.css';

/** "+ Add tile" at the end of a section in edit mode: the new tile goes to the end of this container. */
export const AddTileSlot: React.FC<{ containerId: string; sectionTab?: string }> = ({ containerId, sectionTab }) => {
  const { t } = useTranslation();
  return (
    <button type="button" className="apb-add-tile-slot" data-add-tile={containerId}
      onClick={event => { event.stopPropagation(); requestAddTile({ containerId, sectionTab }); }}>
      <Plus size={16} aria-hidden="true" />
      {t('tiles.add.button', { defaultValue: 'Add tile' })}
    </button>
  );
};

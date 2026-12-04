import React, { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, EyeOff, GripVertical, Pin, Settings, Trash2 } from 'lucide-react';
import { resolveI18n } from '../../../../../utils/textResolve';
import { CellDisplayFields } from './CellDisplayFields';
import { ColumnBasics } from './ColumnBasics';
import type { ColumnContext } from './columnContext';
import { ColumnTypeBadge } from './ColumnTypeBadge';
import { RendererFields } from './RendererFields';
import type { MappingListsState } from './ValueMappingsFields';

const TIME_TYPES = ['date', 'datetime', 'timestamp'];

export interface ColumnRowProps {
  ctx: ColumnContext;
  open: boolean;
  onToggleOpen: () => void;
  onTogglePinned: () => void;
  onToggleHidden: () => void;
  onReset: () => void;
  lists: MappingListsState;
  /** Drag & drop of the row onto another row (reorder). */
  drag: {
    onDragStart: () => void;
    onDrop: () => void;
    over: boolean;
    onDragOver: (over: boolean) => void;
  };
}

/**
 * One column of the grid: drag handle, type, name and label, then pin, show
 * and settings. The settings open inline below the row - one level, no box
 * in a box.
 */
export const ColumnRow: React.FC<ColumnRowProps> = ({ ctx, open, onToggleOpen, onTogglePinned, onToggleHidden, onReset, lists, drag }) => {
  const { t } = useTranslation();
  const bodyId = useId();
  const { column, config, columnType, columnDataTypes } = ctx;
  const hidden = config.hidden === true,
    pinned = config.sticky === true;
  const label = config.title ? resolveI18n(config.title, t) : '';
  const dateLike = TIME_TYPES.includes(String(config.format)) || TIME_TYPES.includes(columnDataTypes[column]);

  return (
    <div
      className="apb-grid-col"
      data-open={open ? 'true' : 'false'}
      data-hidden={hidden ? 'true' : 'false'}
      data-dragover={drag.over ? 'true' : undefined}
      onDragOver={e => {
        e.preventDefault();
        if (!drag.over) drag.onDragOver(true);
      }}
      onDragLeave={() => drag.onDragOver(false)}
      onDrop={e => {
        e.preventDefault();
        drag.onDragOver(false);
        drag.onDrop();
      }}
    >
      <div className="apb-grid-col__head">
        <span
          className="apb-grid-col__handle"
          draggable
          aria-hidden="true"
          title={t('props.aggrid.dragToReorder', { defaultValue: 'Drag to reorder' })}
          onDragStart={e => {
            e.stopPropagation();
            e.dataTransfer?.setData('text/plain', column);
            drag.onDragStart();
          }}
        >
          <GripVertical size={14} />
        </span>
        <ColumnTypeBadge type={columnType} />
        <button type="button" className="apb-grid-col__text" aria-expanded={open} aria-controls={bodyId} onClick={onToggleOpen}>
          <span className="apb-grid-col__name" title={column}>
            {column}
          </span>
          {label && (
            <span className="apb-grid-col__label" title={label}>
              → {label}
            </span>
          )}
        </button>
        <span className="apb-grid-col__actions">
          <button
            type="button"
            className="apb-props-iconbutton"
            aria-pressed={pinned}
            onClick={onTogglePinned}
            title={pinned ? t('props.table.unpinColumn', { defaultValue: 'Unpin the column' }) : t('props.table.pinColumn', { defaultValue: 'Pin the column' })}
          >
            <Pin size={15} />
          </button>
          <button
            type="button"
            className="apb-props-iconbutton"
            aria-pressed={!hidden}
            onClick={onToggleHidden}
            title={
              hidden ? t('props.columns.showColumn', { defaultValue: 'Show the column' }) : t('props.columns.hideColumn', { defaultValue: 'Hide the column' })
            }
          >
            {hidden ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
          <button
            type="button"
            className="apb-props-iconbutton"
            aria-expanded={open}
            aria-controls={bodyId}
            onClick={onToggleOpen}
            title={t('props.table.configureColumn', { defaultValue: 'Configure the column' })}
          >
            <Settings size={15} />
          </button>
        </span>
      </div>
      {open && (
        <div id={bodyId} className="apb-grid-col__body">
          <ColumnBasics ctx={ctx} />
          <CellDisplayFields ctx={ctx} />
          <RendererFields ctx={ctx} lists={lists} />
          {dateLike && (
            <p className="apb-grid-note">
              <strong>{t('props.columns.datePickerSettings', { defaultValue: 'Date picker settings' })}</strong>
              {t('props.columns.datePickerHint', {
                defaultValue:
                  'The built-in date picker is tuned for several date formats. For date, date + time and timestamp formats the matching picker is shown automatically.'
              })}
            </p>
          )}
          <div className="apb-grid-col__footer">
            <button type="button" className="apb-grid-btn apb-prop-button apb-prop-button--danger" onClick={onReset}>
              <Trash2 size={14} aria-hidden="true" /> {t('props.table.resetConfig', { defaultValue: 'Reset the configuration' })}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

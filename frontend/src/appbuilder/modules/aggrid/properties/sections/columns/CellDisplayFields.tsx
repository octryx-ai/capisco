import React from 'react';
import { useTranslation } from 'react-i18next';
import { PropField, ToggleField } from '../../../../../components/props';
import { DISPLAY_FORMAT_PLACEHOLDERS } from '../../../shared/displayFormat';
import type { ColumnContext } from './columnContext';

const PRESETS: Array<{ label: string; template: string }> = [
  { label: 'Country', template: '${textValue} (${sourceValue}, ${displayValue})' },
  { label: 'Currency', template: '${displayValue} | ${textValue} (${sourceValue})' },
  { label: 'Code | Text', template: '${sourceValue} | ${displayValue}' }
];

/** Renderers that draw the cell themselves - display format and separator do not apply to them. */
const SELF_DRAWING = ['flag', 'progress', 'badge', 'button', 'icon', 'colorScale'];

/** How the cell text is built: template, multi values, wrapping, translation, CSV export. */
export const CellDisplayFields: React.FC<{ ctx: ColumnContext }> = ({ ctx }) => {
  const { t } = useTranslation();
  const { column, config, update } = ctx;
  const renderer = config.useCustomRenderer || '';
  return (
    <div className="apb-grid-block">
      <h4 className="apb-grid-block__title">{t('props.columns.cellDisplay', { defaultValue: 'Cell display' })}</h4>
      <PropField
        id={`display-format-${column}`}
        label={t('props.columns.displayFormat', { defaultValue: 'Display format' })}
        hint={
          <>
            {t('props.columns.displayFormatPlaceholders', { defaultValue: 'Empty = unchanged display. Placeholders (fields kept by the mapping list):' })}{' '}
            {DISPLAY_FORMAT_PLACEHOLDERS.map((placeholder, index) => (
              <span key={placeholder.key}>
                {index > 0 ? ', ' : ''}
                <code>{'${' + placeholder.key + '}'}</code> ({t(`props.displayFormat.${placeholder.key}`, { defaultValue: placeholder.hint })})
              </span>
            ))}
            . {t('props.columns.displayFormatNoList', { defaultValue: 'Without a mapping list only ${sourceValue} carries data.' })}
          </>
        }
      >
        <input
          type="text"
          className="apb-prop-mono"
          value={config.displayFormat || ''}
          placeholder="${sourceValue} | ${displayValue}"
          onChange={e => update({ displayFormat: e.target.value })}
        />
      </PropField>
      <div className="apb-grid-presets">
        {PRESETS.map(preset => (
          <button
            key={preset.label}
            type="button"
            className="apb-grid-btn apb-prop-button"
            title={preset.template}
            onClick={() => update({ displayFormat: preset.template })}
          >
            {preset.label}
          </button>
        ))}
        {config.displayFormat && (
          <button type="button" className="apb-prop-link" onClick={() => update({ displayFormat: '' })}>
            {t('props.columns.clear', { defaultValue: 'Clear' })}
          </button>
        )}
      </div>
      <PropField
        id={`multi-value-separator-${column}`}
        label={t('props.columns.multiValueSeparator', { defaultValue: 'Multi-value separator' })}
        hint={t('props.columns.multiValueHint', {
          defaultValue:
            'Empty = single value. If set, the cell value is split on this separator and shown as separate entries below each other (row height grows automatically).'
        })}
      >
        <input type="text" value={config.multiValueSeparator || ''} placeholder=" | " onChange={e => update({ multiValueSeparator: e.target.value })} />
      </PropField>
      <ToggleField
        label={t('props.columns.wrapText', { defaultValue: 'Wrap text (automatic row height)' })}
        checked={config.wrapText === true}
        onChange={checked => update({ wrapText: checked })}
      />
      <ToggleField
        label={t('props.columns.translate', { defaultValue: "Translate text into the viewer's language" })}
        checked={config.translate === true}
        onChange={checked => update({ translate: checked })}
      />
      {/* Typically exportable: false on key, id and tooltip columns */}
      <ToggleField
        label={t('props.columns.includeInCsv', { defaultValue: 'Include in CSV export' })}
        checked={config.exportable !== false}
        onChange={checked => update({ exportable: checked })}
      />
      {SELF_DRAWING.includes(renderer) && (config.displayFormat || config.multiValueSeparator) && (
        <p className="apb-grid-note apb-grid-note--warn">
          {t('props.columns.displayFormatHint', {
            defaultValue:
              'Display format and multi-value separator only apply to the renderer types "{{default}}", "{{mapping}}" and "{{list}}". The selected renderer draws the cell itself and ignores them.',
            default: t('props.renderer.typeDefault', { defaultValue: 'Default' }),
            mapping: t('props.renderer.typeValueMapping', { defaultValue: 'Value mapping' }),
            list: t('props.renderer.typeMappingList', { defaultValue: 'Mapping list' })
          })}
        </p>
      )}
    </div>
  );
};

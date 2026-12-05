import React from 'react';
import { useTranslation } from 'react-i18next';
import { FormatProfilePicker } from '../../../../../components/common/FormatProfilePicker';
import { NumberPrecisionEditor } from '../../../../../components/common/NumberPrecisionEditor';
import { PropField, PropRow, SegmentedControl, ToggleField } from '../../../../../components/props';
import { translationHint } from '../../../../../components/props/displayText';
import { FORMAT_KEYS, inheritFormat } from '../../../../../utils/formatProfiles';
import { usePagePresentation } from '../../../../../utils/usePagePresentation';
import { localeDatePattern, validDisplayTimeZone } from '../../../../../utils/dateFormat';
import { columnAudience, type ColumnAudience } from '../../../shared/columnAudience';
import type { ColumnConfig } from '../../../shared/types';
import type { ColumnContext } from './columnContext';
import { timeZoneList } from '../../../../../../utils/timeZones';

const DATE_FORMATS = ['HH:mm:ss dd.MM.yyyy', 'dd.MM.yyyy HH:mm:ss', 'dd.MM.yyyy HH:mm', 'dd.MM.yyyy', 'yyyy-MM-dd HH:mm:ss', 'yyyy-MM-dd', 'HH:mm:ss'];

/**
 * Name, width, format and behaviour of one column - the first block of its
 * inline settings. Writes the same keys as the former detail box.
 */
export const ColumnBasics: React.FC<{ ctx: ColumnContext }> = ({ ctx }) => {
  const { t } = useTranslation();
  const fieldProfiles = usePagePresentation().formatProfiles || {};
  const { column, config, update, columnDataTypes, columns, componentId } = ctx;
  const cfg = inheritFormat(config || {}, fieldProfiles) as any;
  const fmt = (cfg.format ?? cfg.dataType ?? 'string') as string;
  const isTime = ['date', 'datetime', 'timestamp'].includes(fmt);
  const isNumber = ['number', 'currency', 'percent'].includes(fmt);
  const zoneListId = `grid-time-zones-${componentId}-${column}`;
  const titleHint = translationHint(config.title, t);

  return (
    <>
      <div data-props-legacy className="apb-props-legacy">
        <FormatProfilePicker
          value={config.formatProfileId || ''}
          overrides={FORMAT_KEYS.filter(key => (config as any)?.[key] !== undefined)}
          onChange={id => {
            const next = { ...config, formatProfileId: id };
            if (id) FORMAT_KEYS.forEach(key => ((next as any)[key] = undefined));
            update(next);
          }}
          onReset={() => {
            const next = { ...config };
            FORMAT_KEYS.forEach(key => ((next as any)[key] = undefined));
            update(next);
          }}
        />
      </div>

      <PropField label={t('props.table.displayName', { defaultValue: 'Display name' })} hint={titleHint || undefined}>
        <input type="text" value={config.title || ''} placeholder={column} onChange={e => update({ title: e.target.value })} />
      </PropField>

      <PropRow cols={3}>
        <PropField label={t('props.aggrid.width', { defaultValue: 'Width' })} unit="px">
          <input
            type="number"
            value={config.width || ''}
            placeholder={t('props.columns.auto', { defaultValue: 'Auto' })}
            onChange={e => update({ width: e.target.value })}
          />
        </PropField>
        <PropField label={t('props.aggrid.minWidth', { defaultValue: 'Min. width' })} unit="px">
          <input
            type="number"
            min={32}
            max={10000}
            value={config.minWidth ?? ''}
            onChange={e => update({ minWidth: e.target.value === '' ? undefined : Number(e.target.value) })}
          />
        </PropField>
        <PropField label={t('props.aggrid.flex', { defaultValue: 'Flex weight' })} hint={t('props.aggrid.flexHint', { defaultValue: 'Empty = fixed width' })}>
          <input
            type="number"
            min={0.1}
            max={100}
            step={0.1}
            value={config.flex ?? ''}
            onChange={e => update({ flex: e.target.value === '' ? undefined : Number(e.target.value) })}
          />
        </PropField>
      </PropRow>

      <PropRow cols={2}>
        <PropField label={t('props.common.format', { defaultValue: 'Format' })}>
          <select value={inheritFormat(config || {}, fieldProfiles).format || 'string'} onChange={e => update({ format: e.target.value })}>
            <option value="string">{t('props.common.typeText', { defaultValue: 'Text' })}</option>
            <option value="number">{t('props.common.typeNumber', { defaultValue: 'Number' })}</option>
            <option value="currency">{t('props.common.typeCurrency', { defaultValue: 'Currency' })}</option>
            <option value="percent">{t('props.common.typePercent', { defaultValue: 'Percent' })}</option>
            <option value="date">{t('props.common.typeDate', { defaultValue: 'Date' })}</option>
            <option value="datetime">{t('props.common.typeDateTime', { defaultValue: 'Date & time' })}</option>
            <option value="timestamp">{t('props.common.typeTimestamp', { defaultValue: 'Timestamp' })}</option>
          </select>
        </PropField>
        <PropField label={t('props.columns.dataTypeDetected', { defaultValue: 'Data type (detected)' })}>
          <select value={config.dataType || columnDataTypes[column] || 'string'} onChange={e => update({ dataType: e.target.value })}>
            <option value="string">{t('props.common.typeText', { defaultValue: 'Text' })}</option>
            <option value="number">{t('props.common.typeNumber', { defaultValue: 'Number' })}</option>
            <option value="date">{t('props.common.typeDate', { defaultValue: 'Date' })}</option>
            <option value="datetime">{t('props.common.typeDateTime', { defaultValue: 'Date & time' })}</option>
            <option value="timestamp">{t('props.common.typeTimestamp', { defaultValue: 'Timestamp' })}</option>
            <option value="boolean">{t('props.common.typeBoolean', { defaultValue: 'Boolean (yes/no)' })}</option>
          </select>
        </PropField>
      </PropRow>

      {isTime && (
        <>
          <PropField label={t('props.columns.dateFormat', { defaultValue: 'Date/time display format' })}>
            <select value={cfg.dateFormat || ''} onChange={e => update({ dateFormat: e.target.value })}>
              <option value="">
                {t('props.columns.dateFormatDefault', {
                  defaultValue: 'Default ({{format}})',
                  format: localeDatePattern(fmt === 'date' || fmt === 'datetime' ? fmt : 'timestamp')
                })}
              </option>
              {DATE_FORMATS.map(format => (
                <option key={format} value={format}>
                  {format}
                </option>
              ))}
            </select>
          </PropField>
          <PropField
            label={t('props.columns.displayTimeZone', { defaultValue: 'Display time zone' })}
            hint={t('props.columns.displayTimeZoneHint', {
              defaultValue: 'Only timestamps with UTC/offset are converted. Source times without a zone and existing numeric time values remain unchanged.'
            })}
            error={
              !validDisplayTimeZone(cfg.timeZone || '') ? t('props.columns.displayTimeZoneInvalid', { defaultValue: 'Invalid IANA time zone.' }) : undefined
            }
          >
            <input
              value={cfg.timeZone || ''}
              list={zoneListId}
              placeholder={t('props.columns.displayTimeZoneDefault', { defaultValue: 'Existing display' })}
              onChange={e => update({ timeZone: e.target.value })}
            />
          </PropField>
          {cfg.timeZone && (
            <ToggleField
              label={t('props.columns.showTimeZone', { defaultValue: 'Show the zone name after the time' })}
              checked={cfg.showTimeZone !== false}
              onChange={checked => update({ showTimeZone: checked ? undefined : false })}
            />
          )}
          <datalist id={zoneListId}>
            {timeZoneList().map(zone => (
              <option key={zone} value={zone} />
            ))}
          </datalist>
        </>
      )}

      {['number', 'currency'].includes(fmt) && (
        <div data-props-legacy className="apb-props-legacy">
          <NumberPrecisionEditor value={cfg} fields={columns} onChange={patch => update(patch as Partial<ColumnConfig>)} />
        </div>
      )}
      {isNumber && cfg.numberPrecision !== 'currency' && (
        <PropField
          label={t('props.aggrid.decimals', { defaultValue: 'Decimal places' })}
          hint={t('props.aggrid.decimalsHint', { defaultValue: 'e.g. 2 → 0.00; empty = as delivered' })}
        >
          <input
            type="number"
            min={0}
            max={8}
            value={cfg.decimals ?? ''}
            onChange={e => update({ decimals: e.target.value === '' ? undefined : Number(e.target.value) })}
          />
        </PropField>
      )}

      <SegmentedControl
        label={t('props.columns.alignment', { defaultValue: 'Alignment' })}
        value={cfg.align || ''}
        onChange={value => update({ align: value || undefined })}
        options={[
          { value: '', label: t('props.aggrid.alignLeft', { defaultValue: 'Left' }) },
          { value: 'center', label: t('props.columns.alignCenter', { defaultValue: 'Center' }) },
          { value: 'right', label: t('props.columns.alignRight', { defaultValue: 'Right' }) }
        ]}
      />

      <PropField label={t('props.aggrid.nullOrder.label', { defaultValue: 'Null ordering in server SQL' })}>
        <select
          value={config.sortNulls || 'grid'}
          onChange={e => update({ sortNulls: e.target.value === 'grid' ? undefined : (e.target.value as ColumnConfig['sortNulls']) })}
        >
          <option value="grid">{t('props.aggrid.nullOrder.grid', { defaultValue: 'Grid default (ASC first, DESC last)' })}</option>
          <option value="database">{t('props.aggrid.nullOrder.database', { defaultValue: 'Database default (no NULLS clause)' })}</option>
          <option value="first">{t('props.aggrid.nullOrder.first', { defaultValue: 'Nulls first' })}</option>
          <option value="last">{t('props.aggrid.nullOrder.last', { defaultValue: 'Nulls last' })}</option>
        </select>
      </PropField>

      <PropField
        label={t('props.columns.audience', { defaultValue: 'End-user columns' })}
        hint={t('props.columns.audienceHint', {
          defaultValue:
            'Only configured, permitted fields are offered to end users. Internal fields remain available as page context. Role restrictions always apply.'
        })}
      >
        <select
          value={columnAudience(config)}
          onChange={e => {
            const audience = e.target.value as ColumnAudience;
            update({ audience, hidden: audience !== 'default' });
          }}
        >
          <option value="default">{t('props.columns.audienceDefault', { defaultValue: 'Visible by default' })}</option>
          <option value="optional">{t('props.columns.audienceOptional', { defaultValue: 'Optional in column chooser' })}</option>
          <option value="internal">{t('props.columns.audienceInternal', { defaultValue: 'Internal · never selectable' })}</option>
        </select>
      </PropField>

      <ToggleField
        label={t('props.columns.sortable', { defaultValue: 'Sortable' })}
        checked={config.sortable !== false}
        onChange={checked => update({ sortable: checked })}
      />
      <ToggleField
        label={t('props.columns.filterable', { defaultValue: 'Filterable' })}
        checked={config.filterable !== false}
        onChange={checked => update({ filterable: checked })}
      />
      {config.filterable !== false && (
        <PropField
          label={t('props.columns.filterKind', { defaultValue: 'Column filter' })}
          hint={t('props.columns.filterKindHint', {
            defaultValue:
              'Auto: a list of values to tick for mapped, badge, country and tenant columns and for columns with up to 20 recurring values; otherwise by data type.'
          })}
        >
          <select
            value={config.filterKind || 'auto'}
            onChange={e => update({ filterKind: e.target.value === 'auto' ? undefined : (e.target.value as ColumnConfig['filterKind']) })}
          >
            <option value="auto">{t('props.columns.filterKindAuto', { defaultValue: 'Auto' })}</option>
            <option value="values">{t('props.columns.filterKindValues', { defaultValue: 'Value list' })}</option>
            <option value="text">{t('props.columns.filterKindText', { defaultValue: 'Text' })}</option>
            <option value="number">{t('props.columns.filterKindNumber', { defaultValue: 'Number' })}</option>
            <option value="date">{t('props.columns.filterKindDate', { defaultValue: 'Date' })}</option>
          </select>
        </PropField>
      )}
      <ToggleField
        label={t('props.columns.stickyLeft', { defaultValue: 'Sticky (pin to the left edge)' })}
        checked={config.sticky === true}
        onChange={checked => update({ sticky: checked })}
      />
    </>
  );
};

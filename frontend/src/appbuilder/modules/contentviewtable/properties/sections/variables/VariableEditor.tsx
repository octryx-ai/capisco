import React, { useId } from 'react';
import { ArrowDown, ArrowUp, ChevronRight, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { FormatProfilePicker } from '../../../../../components/common/FormatProfilePicker';
import { PropField, PropRow } from '../../../../../components/props';
import type { MappingListDto } from '../../../../../services/MappingListService';
import type { RowVariable, StringListFormatting, ValueType } from '../../../types';
import { detectValueTypeFromVariable, valueTypeLabel, valueTypeOptions } from '../../valueTypes';
import { StringListFields } from './StringListFields';
import { VariablePicker } from './VariablePicker';

export interface VariableEditorProps {
  variable: RowVariable;
  index: number;
  count: number;
  open: boolean;
  onToggle: () => void;
  availableVariables: string[];
  mappingLists: MappingListDto[];
  loadingMappingLists: boolean;
  onChange: (updates: Partial<RowVariable>) => void;
  onBindProfile: (profileId: string) => void;
  onMove: (offset: -1 | 1) => void;
  onRemove: () => void;
}

/**
 * One value of a row: the column it reads, its type or shared format, the
 * mapping that translates it and how lists are shown. Collapsed it is one
 * line - name, type, reorder, remove.
 */
export const VariableEditor: React.FC<VariableEditorProps> = ({
  variable,
  index,
  count,
  open,
  onToggle,
  availableVariables,
  mappingLists,
  loadingMappingLists,
  onChange,
  onBindProfile,
  onMove,
  onRemove
}) => {
  const { t } = useTranslation();
  const tr = t as any;
  const bodyId = useId();
  const overrides = [
    ...(variable.valueType ? ['valueType'] : []),
    ...(variable.mappingListId ? ['mappingListId'] : []),
    ...(variable.formatting?.number ? ['number'] : [])
  ];
  const updateStringList = (updates: Partial<StringListFormatting>) => {
    const formatting = variable.formatting || {};
    onChange({ formatting: { ...formatting, stringList: { ...(formatting.stringList || {}), ...updates } } });
  };

  return (
    <div className="apb-list-row" data-open={open ? 'true' : 'false'} data-prop-field>
      <div className="apb-list-row__head">
        <button type="button" className="apb-list-row__title" aria-expanded={open} aria-controls={bodyId} onClick={onToggle}>
          <ChevronRight size={14} aria-hidden="true" className="apb-prop-section__chevron" />
          <span className="apb-cvt-varbadge" data-prop-label>
            {variable.name || t('props.contentViewTable.variableN', { defaultValue: 'Variable {{n}}', n: index + 1 })}
          </span>
        </button>
        <span className="apb-cvt-badge">{variable.formatProfileId || valueTypeLabel(variable.valueType, tr) || '—'}</span>
        <button
          type="button"
          className="apb-props-iconbutton"
          disabled={index === 0}
          onClick={() => onMove(-1)}
          aria-label={t('props.contentViewTable.moveUp', { defaultValue: 'Move Up' })}
        >
          <ArrowUp size={14} />
        </button>
        <button
          type="button"
          className="apb-props-iconbutton"
          disabled={index === count - 1}
          onClick={() => onMove(1)}
          aria-label={t('props.contentViewTable.moveDown', { defaultValue: 'Move Down' })}
        >
          <ArrowDown size={14} />
        </button>
        <button
          type="button"
          className="apb-props-iconbutton apb-prop-button--danger"
          onClick={onRemove}
          aria-label={t('props.contentViewTable.removeVariable', { defaultValue: 'Remove Variable' })}
        >
          <Trash2 size={14} />
        </button>
      </div>
      <div id={bodyId} className="apb-list-row__body" hidden={!open}>
        <PropField label={t('variableName', { defaultValue: 'Variable name' })}>
          <VariablePicker
            value={variable.name}
            options={availableVariables}
            onChange={(name, picked) => onChange(picked ? { name, valueType: detectValueTypeFromVariable(name, variable.valueType) } : { name })}
          />
        </PropField>
        <FormatProfilePicker value={variable.formatProfileId || ''} onChange={onBindProfile} overrides={overrides} />
        <PropRow>
          <PropField label={t('valueType', { defaultValue: 'Value type' })}>
            <select value={variable.valueType} onChange={event => onChange({ valueType: event.target.value as ValueType })}>
              {valueTypeOptions(tr).map(type => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
          </PropField>
          <PropField label={t('variableLabelOptional', { defaultValue: 'Label (optional)' })}>
            <input
              type="text"
              value={variable.label || ''}
              placeholder={t('variableLabelPlaceholder', { defaultValue: 'Label shown to the reader' })}
              onChange={event => onChange({ label: event.target.value })}
            />
          </PropField>
        </PropRow>
        <PropField
          label={t('mappingList', { defaultValue: 'Mapping list' })}
          hint={t('mappingListHelp', { defaultValue: 'Values are translated via the selected mapping list (e.g. code to icon/label).' })}
        >
          <select
            value={variable.mappingListId || ''}
            disabled={loadingMappingLists}
            onChange={event => onChange({ mappingListId: event.target.value || undefined })}
          >
            <option value="">
              {loadingMappingLists
                ? t('props.contentViewTable.loadingMappingLists', { defaultValue: 'Loading mapping lists...' })
                : t('props.contentViewTable.selectAMappingList', { defaultValue: 'Select a mapping list...' })}
            </option>
            {mappingLists.map(list => (
              <option key={list.id} value={list.id}>
                {list.name} ({t('props.columns.entriesCount', { defaultValue: '{{n}} entries', n: list.items?.length || 0 })})
              </option>
            ))}
            {/* A stored list the service did not return stays visible instead of reading as "none". */}
            {variable.mappingListId && !mappingLists.some(list => String(list.id) === String(variable.mappingListId)) && (
              <option value={variable.mappingListId}>#{variable.mappingListId}</option>
            )}
          </select>
        </PropField>
        {variable.mappingListId && (
          <PropField
            label={t('props.contentViewTable.displayFormat', { defaultValue: 'Display format' })}
            hint={t('props.contentViewTable.displayFormatHint', {
              defaultValue: 'Placeholders: ${sourceValue}, ${displayValue}, ${textValue}. Applied when the mapping list resolves the value.'
            })}
          >
            <input
              type="text"
              className="apb-prop-mono"
              value={variable.displayFormat || ''}
              placeholder={t('props.contentViewTable.displayFormatPlaceholder', { defaultValue: 'e.g. ${sourceValue} | ${displayValue}' })}
              onChange={event => onChange({ displayFormat: event.target.value || undefined })}
            />
          </PropField>
        )}
        {variable.valueType === 'stringlist' && <StringListFields config={variable.formatting?.stringList} onChange={updateStringList} />}
      </div>
    </div>
  );
};

import React from 'react';
import { useTranslation } from 'react-i18next';
import { List, Plus } from 'lucide-react';
import { PropField } from '../../../../../components/props';
import type { MappingListDto } from '../../../../../services/MappingListService';
import type { ColumnConfig, ValueMapping } from '../../../shared/types';
import type { ColumnContext } from './columnContext';
import { ValueMappingRow } from './ValueMappingRow';
import type { TFunc } from '../../../../../../utils/translateFunction';

export interface MappingListsState {
  lists: MappingListDto[];
  loading: boolean;
  /** Opens "Save as a list" for this column's mappings. */
  onSaveAsList: (column: string) => void;
}

const listOptions = (state: MappingListsState, t: TFunc) => (
  <>
    {state.loading && <option disabled>{t('props.columns.loadingLists', { defaultValue: 'Loading lists...' })}</option>}
    {state.lists.map(list => (
      <option key={list.id} value={list.id}>
        {list.name} ({t('props.columns.entriesCount', { defaultValue: '{{n}} entries', n: list.items?.length || 0 })})
      </option>
    ))}
  </>
);

/** Renderer "Value mapping": an optional central list, reference presentation and the local mappings. */
export const ValueMappingsFields: React.FC<{ ctx: ColumnContext; lists: MappingListsState }> = ({ ctx, lists }) => {
  const { t } = useTranslation();
  const { column, config, update } = ctx;
  const mappings = config.valueMappings || [];
  const write = (next: ValueMapping[]) => update({ valueMappings: next });
  return (
    <>
      <PropField
        id={`mapping-list-${column}`}
        label={t('props.columns.mappingListOptional', { defaultValue: 'Mapping list (optional)' })}
        hint={t('props.columns.mappingListHint', {
          defaultValue: 'A list may be combined with the local mappings below: local entries win, values without a local entry fall back to the list.'
        })}
      >
        <select value={config.mappingListId || ''} onChange={e => update({ mappingListId: e.target.value })}>
          <option value="">{t('props.columns.noMappingList', { defaultValue: 'No list - local mappings only' })}</option>
          {listOptions(lists, t)}
        </select>
      </PropField>
      <PropField label={t('filter.inputMode', { defaultValue: 'Filter input' })}>
        <select value={config.filterInput || 'auto'} onChange={e => update({ filterInput: e.target.value as any })}>
          <option value="auto">{t('filter.inputAuto', { defaultValue: 'Automatic (data type)' })}</option>
          <option value="value">{t('filter.inputValue', { defaultValue: 'Values and ranges' })}</option>
          <option value="reference">{t('filter.inputReference', { defaultValue: 'Reference choices' })}</option>
        </select>
      </PropField>
      <PropField label={t('workbench.referencePresentation', { defaultValue: 'Reference presentation' })}>
        <select value={config.referencePresentation || ''} onChange={e => update({ referencePresentation: (e.target.value as any) || undefined })}>
          <option value="">{t('workbench.referenceLegacy', { defaultValue: 'Existing rendering' })}</option>
          <option value="compact">{t('workbench.referenceCompact', { defaultValue: 'Compact icon and text' })}</option>
          <option value="plain">{t('workbench.referencePlain', { defaultValue: 'Text only' })}</option>
        </select>
      </PropField>
      {config.referencePresentation && (
        <>
          <PropField label={t('workbench.referenceLabel', { defaultValue: 'Reference text' })}>
            <select value={config.referenceLabel || 'display'} onChange={e => update({ referenceLabel: e.target.value as ColumnConfig['referenceLabel'] })}>
              <option value="display">{t('props.renderer.displayValue', { defaultValue: 'Display value' })}</option>
              <option value="text">{t('props.renderer.textValue', { defaultValue: 'Text value' })}</option>
              <option value="source">{t('props.aggrid.sourceValue', { defaultValue: 'Source value' })}</option>
            </select>
          </PropField>
          <PropField label={t('workbench.referenceLookup', { defaultValue: 'Reference lookup' })}>
            <select value={config.referenceLookup || 'source'} onChange={e => update({ referenceLookup: e.target.value as ColumnConfig['referenceLookup'] })}>
              <option value="source">{t('props.aggrid.sourceValue', { defaultValue: 'Source value' })}</option>
              <option value="source-or-label">{t('props.aggrid.sourceOrLabel', { defaultValue: 'Source or list label' })}</option>
            </select>
          </PropField>
          <PropField label={t('workbench.referencePrecedence', { defaultValue: 'Mapping authority' })}>
            <select
              value={config.mappingPrecedence || 'reference'}
              onChange={e => update({ mappingPrecedence: e.target.value as ColumnConfig['mappingPrecedence'] })}
            >
              <option value="reference">{t('props.aggrid.precedenceReference', { defaultValue: 'Current reference list' })}</option>
              <option value="local">{t('props.aggrid.precedenceLocal', { defaultValue: 'Local overrides' })}</option>
            </select>
          </PropField>
        </>
      )}

      <div className="apb-grid-block">
        <div className="apb-grid-toolbar">
          <h4 className="apb-grid-block__title apb-grid-toolbar__grow">{t('props.renderer.valueMappings', { defaultValue: 'Value mappings' })}</h4>
          {mappings.length > 0 && (
            <button
              type="button"
              className="apb-grid-btn apb-prop-button"
              title={t('props.renderer.saveAsListTitle', { defaultValue: 'Save the current mappings as a central list' })}
              onClick={() => lists.onSaveAsList(column)}
            >
              <List size={13} aria-hidden="true" /> {t('props.renderer.saveAsList', { defaultValue: 'Save as a list' })}
            </button>
          )}
        </div>
        {mappings.length === 0 && <p className="apb-prop-note">{t('props.aggrid.noMappings', { defaultValue: 'No local mappings yet.' })}</p>}
        <div>
          {mappings.map((mapping, index) => (
            <ValueMappingRow
              key={index}
              mapping={mapping}
              index={index}
              onChange={next => write(mappings.map((entry, i) => (i === index ? next : entry)))}
              onRemove={() => write(mappings.filter((_, i) => i !== index))}
            />
          ))}
        </div>
        <div>
          <button
            type="button"
            className="apb-grid-btn apb-prop-button"
            onClick={() => write([...mappings, { sourceValue: '', displayValue: '', textValue: '', customRenderer: '' }])}
          >
            <Plus size={14} aria-hidden="true" /> {t('props.renderer.addMapping', { defaultValue: 'Add a mapping' })}
          </button>
        </div>
      </div>
    </>
  );
};

/** Renderer "Mapping list": a centrally managed list only. */
export const MappingListFields: React.FC<{ ctx: ColumnContext; lists: MappingListsState }> = ({ ctx, lists }) => {
  const { t } = useTranslation();
  const { config, update } = ctx;
  return (
    <>
      <p className="apb-prop-note">
        {t('props.renderer.mappingListHint', { defaultValue: 'Use a centrally managed mapping list. Lists can be maintained in the list management.' })}
      </p>
      <PropField label={t('props.renderer.chooseMappingList', { defaultValue: 'Choose a mapping list' })}>
        <select value={config.mappingListId || ''} onChange={e => update({ mappingListId: e.target.value })}>
          <option value="">{t('props.renderer.pleaseChooseList', { defaultValue: 'Please choose a list...' })}</option>
          {listOptions(lists, t)}
        </select>
      </PropField>
      {config.mappingListId ? (
        <p className="apb-grid-note apb-grid-note--info">
          {t('props.renderer.listChosen', { defaultValue: '✓ List chosen. The mappings are loaded automatically from the central list.' })}
        </p>
      ) : (
        <div className="apb-grid-note apb-grid-note--warn">
          {t('props.renderer.noListChosen', { defaultValue: 'No list chosen yet.' })}
          <div>
            <button type="button" className="apb-grid-btn apb-prop-button" onClick={() => window.open('/app-builder/list-management', '_blank')}>
              {t('props.renderer.openListManagement', { defaultValue: 'Open the list management' })}
            </button>
          </div>
        </div>
      )}
    </>
  );
};

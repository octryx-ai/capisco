import React from 'react';
import { ListChecks, SlidersHorizontal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ComponentPropertiesProps } from './registry';
import { usePageQueryNames } from '../hooks/usePageData';
import { RecordConfigEditor } from './RecordConfigEditor';
import { DataSourceSection, PropField, PropSection, PropTitleSlot, ToggleField } from '../components/props';
import { parseJsonList } from '../components/props/list/jsonList';

/** Writes one property of a record widget, keeping all others. */
export const recordSetter =
  ({ component, containerId, onUpdateComponent }: ComponentPropertiesProps) =>
  (key: string, value: unknown) =>
    onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });

/**
 * The record family (record summary, milestones, country context,
 * indicator list, reference comparison): where the record comes from, its entries as a
 * structured list, and how it is shown. Widget-specific settings arrive as
 * `extras` (built from the props primitives) and sit in the display section;
 * `sections` adds whole cards after it.
 */
export function RecordProperties({
  component,
  containerId,
  onUpdateComponent,
  configKey,
  configLabel,
  extras,
  displaySummary,
  sections
}: ComponentPropertiesProps & {
  configKey: string;
  configLabel: string;
  extras?: React.ReactNode;
  /** Summary of the "Fields & display" card while it is collapsed. */
  displaySummary?: string;
  sections?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const names = usePageQueryNames();
  const p = component.properties || {};
  const update = (key: string, value: string) => onUpdateComponent(component.id, containerId, { properties: { ...p, [key]: value } });
  const listLabel = configLabel.replace(/\s*\(JSON.*\)/, '');
  const entries = parseJsonList(p[configKey]);
  const entriesSummary = entries.invalid
    ? t('props.record.invalidList', { defaultValue: 'Invalid list' })
    : t('props.panel.listCount', { defaultValue: '{{count}} entries', count: entries.rows.length });
  return (
    <>
      <DataSourceSection
        id={`${component.type}.data`}
        component={component}
        containerId={containerId}
        onUpdateComponent={onUpdateComponent}
        ownQuery={false}
        selectionSource
        summary={p.queryName ? undefined : t('props.common.selectedRow', { defaultValue: 'Selected row' })}
        labels={{
          pageQuery: t('props.common.pageQueryPreferred', { defaultValue: 'Page query' }),
          pageQueryHint: '',
          pageQueryNone: t('props.common.selectedRow', { defaultValue: 'Selected row' }),
          selectionSource: t('delimitedtable.props.listenToHint', { defaultValue: 'Selection variable' })
        }}
      >
        <PropField label={t('workbench.requiredQuery', { defaultValue: 'Required parent query (optional)' })}>
          <select value={p.requiredQuery || ''} onChange={e => update('requiredQuery', e.target.value)}>
            <option value="">{t('widget.none', { defaultValue: 'None' })}</option>
            {names.map(name => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </PropField>
      </DataSourceSection>
      <PropSection id={`${component.type}.entries`} defaultOpen icon={<ListChecks />} title={listLabel} summary={entriesSummary}>
        <RecordConfigEditor value={p[configKey]} configKey={configKey} label={listLabel} queryName={p.queryName} onChange={value => update(configKey, value)} />
      </PropSection>
      <PropSection
        id={`${component.type}.display`}
        defaultOpen
        icon={<SlidersHorizontal />}
        title={t('props.panel.fieldsSection', { defaultValue: 'Fields & display' })}
        summary={displaySummary}
      >
        <PropTitleSlot />
        <PropField label={t('workbench.editorPreview', { defaultValue: 'Editor preview (never used in viewer)' })}>
          <select value={p.editorPreview || ''} onChange={e => update('editorPreview', e.target.value)}>
            <option value="">{t('workbench.liveBinding', { defaultValue: 'Bound record' })}</option>
            <option value="sample">{t('workbench.previewSample', { defaultValue: 'Synthetic sample' })}</option>
            <option value="long">{t('workbench.previewLong', { defaultValue: 'Synthetic long values' })}</option>
            <option value="missing">{t('workbench.previewMissing', { defaultValue: 'Synthetic missing values' })}</option>
          </select>
        </PropField>
        <PropField label={t('props.common.emptyText', { defaultValue: 'Empty text' })}>
          <input
            value={p.emptyText || ''}
            placeholder={t('detailRow.selectRow', { defaultValue: 'Please select a row' })}
            onChange={e => update('emptyText', e.target.value)}
          />
        </PropField>
        <ToggleField
          label={t('recordSource.requireUnique')}
          checked={p.requireUnique === true}
          onChange={checked => onUpdateComponent(component.id, containerId, { properties: { ...p, requireUnique: checked } })}
        />
        {extras}
      </PropSection>
      {sections}
    </>
  );
}

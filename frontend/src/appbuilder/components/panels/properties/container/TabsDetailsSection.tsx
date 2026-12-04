import React from 'react';
import { PanelTop } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { JsonListEditor, PropField, PropSection, SegmentedControl, ToggleField } from '../../../props';
import { parseSectionTabs } from '../../../canvas/sectionTabs';
import type { ContainerSectionProps } from './containerTypes';

/** Columns containers: section tabs over the widgets, the start tab, table height, collapsible details. */
export const TabsDetailsSection: React.FC<ContainerSectionProps> = ({ container, update }) => {
  const { t } = useTranslation();
  const tabs = parseSectionTabs(container.sectionTabs);
  const sections = container.sectionMode === 'sections';
  const area = container.sectionScroll === 'area';
  const summary = [
    tabs.length
      ? t('props.container.summaryTabs', { defaultValue: '{{count}} tabs', count: tabs.length })
      : t('props.container.summaryNoTabs', { defaultValue: 'No tabs' }),
    tabs.length && sections ? t('props.container.summaryContinuous', { defaultValue: 'one scrolling page' }) : '',
    tabs.length && container.sectionScroll === 'area' ? t('props.container.summaryArea', { defaultValue: 'scrolls in its area' }) : '',
    container.collapsible ? t('props.container.summaryCollapsible', { defaultValue: 'details collapsible' }) : ''
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <PropSection id="container.tabs" icon={<PanelTop />} title={t('props.container.sectionTabs', { defaultValue: 'Tabs & details' })} summary={summary}>
      <JsonListEditor
        label={t('props.container.sectionTabsList', { defaultValue: 'Section tabs' })}
        value={container.sectionTabs || ''}
        maxRows={12}
        onChange={json => update({ sectionTabs: json })}
        hint={t('props.container.sectionTabsHint', {
          defaultValue: 'Widgets choose their tab in "Sections & detail groups". A tab only on some installations: fill in its stages.'
        })}
        newRow={() => ({ id: '', label: '' })}
        columns={[
          { key: 'id', label: t('props.container.tabId', { defaultValue: 'Tab id' }), placeholder: 'overview' },
          { key: 'label', label: t('props.panel.colLabel', { defaultValue: 'Label' }), placeholder: 't:…' },
          { key: 'stages', label: t('properties.shared.stages', { defaultValue: 'Stages' }), placeholder: 'non-prod', omitEmpty: true, wide: true },
          { key: 'visibleRoles', label: t('props.container.tabRoles', { defaultValue: 'Only for roles' }), placeholder: 'ADMIN', omitEmpty: true, wide: true }
        ]}
      />
      <SegmentedControl
        label={t('props.container.sectionMode', { defaultValue: 'Show the tabs' })}
        value={sections ? 'sections' : 'tabs'}
        layout="stacked"
        hint={
          sections
            ? t('props.container.sectionModeHint', {
                defaultValue:
                  'All tabs one below the other: the tab bar follows the scroll position, a click scrolls to the section, "#<tab id>" in the address opens it. Widgets without a tab come first. Page queries set to "load on first use" start when their section comes near.'
              })
            : undefined
        }
        onChange={value => update({ sectionMode: value === 'sections' ? 'sections' : undefined })}
        options={[
          { value: 'tabs', label: t('props.container.sectionModeTabs', { defaultValue: 'One tab at a time' }) },
          { value: 'sections', label: t('props.container.sectionModeSections', { defaultValue: 'One scrolling page (sections)' }) }
        ]}
      />
      {tabs.length > 0 && (
        <SegmentedControl
          label={t('props.container.sectionScroll', { defaultValue: 'What scrolls' })}
          value={area ? 'area' : 'page'}
          layout="stacked"
          hint={
            area
              ? t('props.container.sectionScrollHint', {
                  defaultValue:
                    'The container fills the rest of the window; what is above it and the tab bar stay in place, only the content below the tab bar scrolls. Viewer and preview; in the editor the page scrolls.'
                })
              : undefined
          }
          onChange={value => update({ sectionScroll: value === 'area' ? 'area' : undefined })}
          options={[
            { value: 'page', label: t('props.container.sectionScrollPage', { defaultValue: 'The whole page' }) },
            { value: 'area', label: t('props.container.sectionScrollArea', { defaultValue: 'Only the area below the tab bar' }) }
          ]}
        />
      )}
      {tabs.length > 0 && area && (
        <PropField
          label={t('props.container.areaMinHeight', { defaultValue: 'Minimum height of the area' })}
          unit="px"
          hint={t('props.container.areaMinHeightHint', { defaultValue: 'On a small window the page scrolls instead of making the area lower than this.' })}
        >
          <input
            type="number"
            min={120}
            max={2000}
            value={container.areaMinHeight ?? ''}
            placeholder="320"
            onChange={event => update({ areaMinHeight: event.target.value ? Number(event.target.value) : undefined })}
          />
        </PropField>
      )}
      {!area && (
        <ToggleField
          label={t('props.container.sectionTabsSticky', { defaultValue: 'Tab bar stays at the top while scrolling' })}
          checked={container.sectionTabsSticky ?? sections}
          onChange={checked => update({ sectionTabsSticky: checked })}
        />
      )}
      {sections && (
        <>
          <ToggleField
            label={t('props.container.sectionHeadings', { defaultValue: 'Tab label as heading above each section' })}
            checked={container.sectionHeadings !== false}
            onChange={checked => update({ sectionHeadings: checked ? undefined : false })}
          />
          <ToggleField
            label={t('props.container.sectionLazy', { defaultValue: 'Load a section only when it comes near' })}
            checked={container.sectionLazy !== false}
            onChange={checked => update({ sectionLazy: checked ? undefined : false })}
          />
        </>
      )}
      <PropField label={t('workbench.defaultSectionTab', { defaultValue: 'Default tab' })}>
        <select value={container.defaultSectionTab || ''} onChange={event => update({ defaultSectionTab: event.target.value })}>
          <option value="">{t('props.container.firstTab', { defaultValue: 'First tab' })}</option>
          {tabs.map(tab => (
            <option key={tab.id} value={tab.id}>
              {tab.id}
            </option>
          ))}
          {container.defaultSectionTab && !tabs.some(tab => tab.id === container.defaultSectionTab) && (
            <option value={container.defaultSectionTab}>{container.defaultSectionTab}</option>
          )}
        </select>
      </PropField>
      <PropField label={t('props.container.tableViewportHeight', { defaultValue: 'Maximum table height' })} unit="px">
        <input
          type="number"
          min={100}
          max={1200}
          value={container.tableViewportHeight || ''}
          onChange={event => update({ tableViewportHeight: event.target.value ? Number(event.target.value) : undefined })}
        />
      </PropField>
      <ToggleField
        label={t('editor.collapsibleDetails', { defaultValue: 'Collapse details in the viewer' })}
        checked={container.collapsible === true}
        onChange={checked => update({ collapsible: checked })}
      />
      {container.collapsible && (
        <PropField label={t('editor.detailsTitle', { defaultValue: 'Details title' })}>
          <input type="text" value={container.disclosureTitle || ''} onChange={event => update({ disclosureTitle: event.target.value })} />
        </PropField>
      )}
    </PropSection>
  );
};

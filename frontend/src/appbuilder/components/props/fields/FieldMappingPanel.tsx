import React from 'react';
import { useTranslation } from 'react-i18next';
import type { ComponentPropertiesProps } from '../../../modules/registry';
import { DataSourceSection, DataSourceSectionProps } from '../data/DataSourceSection';
import { FieldItem, Props } from './fieldSpec';
import { SpecSection } from './SpecSection';

type DataOptions = Omit<DataSourceSectionProps, 'id' | 'component' | 'containerId' | 'onUpdateComponent' | 'datasets'>;

export interface FieldMappingPanelProps {
  panel: ComponentPropertiesProps;
  /** Widget type, used for the card ids ("<type>.data", "<type>.fields"). */
  type: string;
  icon: React.ReactNode;
  /** DataSourceSection options and wording (row limit, selection source, labels). */
  data: DataOptions;
  /** Which source columns feed the chart. */
  fields: FieldItem[];
  /** Collapsed "Fields" header; default: the set field names. */
  summary?: string | ((props: Props) => string);
  /** Further cards (display, colours, ...). */
  children?: React.ReactNode;
}

/**
 * The common shape of the analytics widgets: where the rows come from, then
 * which columns mean what. Sankey, chord, radar, treemap ... differ only in
 * their field table, so each panel is that table and nothing else.
 */
export const FieldMappingPanel: React.FC<FieldMappingPanelProps> = ({ panel, type, icon, data, fields, summary, children }) => {
  const { t } = useTranslation();
  const { component, containerId, onUpdateComponent, datasets = [] } = panel;
  return (
    <>
      <DataSourceSection
        id={`${type}.data`}
        component={component}
        containerId={containerId}
        onUpdateComponent={onUpdateComponent}
        datasets={datasets}
        {...data}
      />
      <SpecSection
        id={`${type}.fields`}
        defaultOpen
        titleSlot
        icon={icon}
        title={t('props.panel.fieldsMapping', { defaultValue: 'Fields' })}
        items={fields}
        summary={summary}
        component={component}
        containerId={containerId}
        onUpdateComponent={onUpdateComponent}
      />
      {children}
    </>
  );
};

/** "from → to · amount": source/target/value fields as one line. */
export const flowSummary = (props: Props) => [[props.sourceField, props.targetField].filter(Boolean).join(' → '), props.valueField].filter(Boolean).join(' · ');

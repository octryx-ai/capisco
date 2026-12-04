import React from 'react';
import type { ComponentPropertiesProps } from '../../../modules/registry';
import { PropSection } from '../PropSection';
import { PropTitleSlot } from '../frameContext';
import { FieldItem, Props } from './fieldSpec';
import { SpecFields } from './SpecFields';
import { specSummary } from './specSummary';

export interface SpecSectionProps extends Pick<ComponentPropertiesProps, 'component' | 'containerId' | 'onUpdateComponent'> {
  /** Remembered open state, e.g. "sankey.fields". */
  id: string;
  title: string;
  icon: React.ReactNode;
  items: FieldItem[];
  /** Collapsed-header text: fixed, computed, or (default) the first set values. */
  summary?: string | ((props: Props) => string);
  /** Keys (in order) for the default summary. */
  summaryKeys?: string[];
  defaultOpen?: boolean;
  /** Put the frame's title/text field on top of this card. */
  titleSlot?: boolean;
  /** Extra content after the fields (widget-specific editors). */
  children?: React.ReactNode;
}

/**
 * One card of a widget panel described as data: a PropSection whose fields
 * come from a spec. The analytics widgets (chart, sankey, radar, ...) are
 * built from these, so the same field reads and writes the same way everywhere.
 */
export const SpecSection: React.FC<SpecSectionProps> = ({
  id, title, icon, items, summary, summaryKeys, defaultOpen, titleSlot, children, component, containerId, onUpdateComponent
}) => {
  const props = component.properties || {};
  const set = (key: string, value: unknown) =>
    onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  const text = typeof summary === 'function' ? summary(props) : summary ?? specSummary(items, props, { keys: summaryKeys });
  return (
    <PropSection id={id} title={title} icon={icon} summary={text} defaultOpen={defaultOpen}>
      {titleSlot && <PropTitleSlot />}
      <SpecFields items={items} props={props} set={set} />
      {children}
    </PropSection>
  );
};

import React from 'react';
import { ComponentPropertiesProps } from '../../registry';
import { DataQuerySection } from './DataQuerySection';
import { OpenEventSection } from './OpenEventSection';
import { TabSettingsSection } from './TabSettingsSection';

/** Dynamic tabs: data source and query, tab settings, the event that opens tabs. */
export const DynamicTabsProperties: React.FC<ComponentPropertiesProps> = props => {
  const { component, containerId, onUpdateComponent } = props;
  const p = component.properties || {};
  const updateProperty = (key: string, value: string) => {
    onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  };
  return <>
    <DataQuerySection {...props} updateProperty={updateProperty} />
    <TabSettingsSection p={p} updateProperty={updateProperty} />
    <OpenEventSection p={p} updateProperty={updateProperty} />
  </>;
};

import { useCallback, useMemo } from 'react';
import { ColumnConfig } from '../shared/types';
import { parseColumnConfigs } from '../shared/gridColumnDefinitions';

type ComponentLike = {
  properties?: Record<string, any>;
};

export interface ActionSettings {
  showCheckbox: boolean;
  showRowSelector: boolean;
  stickyCheckbox: boolean;
  stickyRowSelector: boolean;
}

export interface UseComponentConfigResult {
  getColumnConfigs: () => Record<string, ColumnConfig>;
  getActionSettings: () => ActionSettings;
}

export const useComponentConfig = (component: ComponentLike): UseComponentConfigResult => {
  const properties = component.properties ?? {};

  const getColumnConfigs = useCallback((): Record<string, ColumnConfig> => {
    return parseColumnConfigs(properties.columnConfigs);
  }, [properties.columnConfigs]);

  const getActionSettings = useCallback((): ActionSettings => {
    return {
      showCheckbox: properties.showCheckbox === 'true',
      showRowSelector: properties.showRowSelector === 'true',
      stickyCheckbox: properties.stickyCheckbox === 'true',
      stickyRowSelector: properties.stickyRowSelector === 'true'
    };
  }, [
    properties.showCheckbox,
    properties.showRowSelector,
    properties.stickyCheckbox,
    properties.stickyRowSelector
  ]);

  return useMemo(
    () => ({
      getColumnConfigs,
      getActionSettings
    }),
    [getColumnConfigs, getActionSettings]
  );
};

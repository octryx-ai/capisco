import { useMemo } from 'react';
import type { ComponentPropertiesProps } from '../../registry';
import type { ButtonModuleProperties, ButtonStyleConfig, ButtonSubAction, ButtonVariant, WorkflowTriggerConfig } from '../types';
import { VARIANT_PRESETS, normalizeButtonProperties } from '../buttonConfiguration';

/**
 * Reading and writing a button's settings - the same writes the panel always
 * made: normalised style / mainAction / subActions / dropdownBehavior next to
 * the raw properties, plain keys written as they are.
 */
export function useButtonConfig({ component, containerId, onUpdateComponent }: ComponentPropertiesProps) {
  const raw = (component.properties || {}) as Record<string, any>;
  const config = useMemo<ButtonModuleProperties>(
    () => normalizeButtonProperties(raw, component.variant),
    [raw, component.variant]
  );

  /** One raw property, written as is. */
  const setRaw = (key: string, value: unknown) =>
    onUpdateComponent(component.id, containerId, { properties: { ...raw, [key]: value } });

  const updateProperties = (
    mutator: (current: ButtonModuleProperties) => ButtonModuleProperties,
    extraComponentUpdates?: Partial<typeof component>
  ) => {
    const nextConfig = mutator(normalizeButtonProperties(raw, component.variant));
    onUpdateComponent(component.id, containerId, {
      ...(extraComponentUpdates || {}),
      properties: {
        ...raw,
        ...nextConfig,
        style: nextConfig.style,
        mainAction: nextConfig.mainAction,
        subActions: nextConfig.subActions,
        dropdownBehavior: nextConfig.dropdownBehavior
      }
    });
  };

  const setVariant = (variant: ButtonVariant) => {
    const preset = VARIANT_PRESETS[variant] || {};
    updateProperties(current => ({
      ...current,
      style: {
        ...current.style,
        variant,
        backgroundColor: preset.backgroundColor || current.style.backgroundColor,
        textColor: preset.textColor || current.style.textColor,
        borderColor: preset.borderColor || current.style.borderColor,
        hoverBackgroundColor: preset.hoverBackgroundColor || current.style.hoverBackgroundColor
      }
    }), { variant });
  };

  const setStyle = (changes: Partial<ButtonStyleConfig>) =>
    updateProperties(current => ({ ...current, style: { ...current.style, ...changes } }));

  const setMainAction = (changes: Partial<WorkflowTriggerConfig>) =>
    updateProperties(current => ({ ...current, mainAction: { ...current.mainAction, ...changes } }));

  const setSubAction = (id: string, changes: Partial<ButtonSubAction>) =>
    updateProperties(current => ({
      ...current,
      subActions: current.subActions?.map(action => action.id === id ? { ...action, ...changes } : action) || []
    }));

  const addSubAction = (label: string) => updateProperties(current => ({
    ...current,
    subActions: [...(current.subActions || []), {
      id: `button-sub-${Date.now()}`,
      label,
      workflowId: undefined,
      workflowName: undefined,
      workflowLabel: undefined,
      allowMultiSelect: current.mainAction?.allowMultiSelect ?? false,
      requiresSelection: current.mainAction?.requiresSelection ?? false,
      dataVariable: current.mainAction?.dataVariable,
      inputVariableName: current.mainAction?.inputVariableName,
      additionalPayload: '',
      confirmationRequired: false,
      confirmationMessage: ''
    }]
  }));

  const removeSubAction = (id: string) =>
    updateProperties(current => ({ ...current, subActions: (current.subActions || []).filter(action => action.id !== id) }));

  const setDropdownBehavior = (dropdownBehavior: 'menu' | 'split') =>
    updateProperties(current => ({ ...current, dropdownBehavior }));

  return { raw, config, setRaw, setVariant, setStyle, setMainAction, setSubAction, addSubAction, removeSubAction, setDropdownBehavior };
}

export type ButtonConfigApi = ReturnType<typeof useButtonConfig>;

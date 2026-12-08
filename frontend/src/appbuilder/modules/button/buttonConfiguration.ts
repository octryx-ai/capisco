import React from 'react';
import * as LucideIcons from 'lucide-react';
import * as FaIcons from 'react-icons/fa';
import * as MdIcons from 'react-icons/md';
import * as IoIcons from 'react-icons/io';
import * as HiIcons from 'react-icons/hi';
import * as BsIcons from 'react-icons/bs';
import * as FiIcons from 'react-icons/fi';
import { resolveAll } from '../../utils/textResolve';
import {
  ButtonModuleProperties,
  ButtonSize,
  ButtonStyleConfig,
  ButtonSubAction,
  ButtonVariant,
  WorkflowTriggerConfig,
  createDefaultButtonProperties,
  createDefaultMainAction,
  createDefaultStyleConfig,
  DEFAULT_DATA_VARIABLE_MULTI,
  DEFAULT_DATA_VARIABLE_SINGLE
} from './types';
import { translate } from '../../utils/translate';

export const VARIANT_PRESETS: Record<ButtonVariant, Partial<ButtonStyleConfig>> = {
  primary: {
    backgroundColor: 'var(--cs-accent, var(--apb-primary, #2d72d2))',
    hoverBackgroundColor: 'var(--cs-accent-hover, #215db0)',
    textColor: 'var(--cs-on-accent, #fff)',
    borderColor: 'var(--cs-accent, #2d72d2)'
  },
  secondary: {
    backgroundColor: 'var(--apb-surface, #ffffff)',
    hoverBackgroundColor: 'var(--apb-hover, #f3f4f6)',
    textColor: 'var(--apb-heading, #1f2937)',
    borderColor: 'var(--apb-border, #d1d5db)'
  },
  success: {
    backgroundColor: 'var(--cs-ok)',
    hoverBackgroundColor: 'color-mix(in srgb, var(--cs-ok) 85%, black)',
    textColor: 'var(--cs-on-ok, #fff)',
    borderColor: 'var(--cs-ok)'
  },
  danger: {
    backgroundColor: 'var(--cs-danger)',
    hoverBackgroundColor: 'color-mix(in srgb, var(--cs-danger) 85%, black)',
    textColor: 'var(--cs-on-danger, #fff)',
    borderColor: 'var(--cs-danger)'
  },
  // Both transparent, the difference is the border. The colours come from the
  // tile variables so that they follow light/dark mode - a fixed text colour
  // would be unreadable in whichever mode it was not made for.
  outline: {
    backgroundColor: 'transparent',
    hoverBackgroundColor: 'var(--apb-hover)',
    textColor: 'var(--apb-text, #4a5058)',
    borderColor: 'var(--apb-border, #e8e9ec)'
  },
  ghost: {
    backgroundColor: 'transparent',
    hoverBackgroundColor: 'var(--apb-hover)',
    textColor: 'var(--apb-text, #4a5058)',
    borderColor: 'transparent'
  },
  custom: {}
};

export const SIZE_STYLES: Record<ButtonSize, { padding: string; fontSize: string; gap: number }> = {
  sm: { padding: '4px 10px', fontSize: '12px', gap: 5 },
  md: { padding: '6px 12px', fontSize: '14px', gap: 6 },
  lg: { padding: '8px 16px', fontSize: '14px', gap: 8 },
  inline: { padding: '0', fontSize: '14px', gap: 6 }
};

export const parseMaybeJSON = <T,>(value: unknown, fallback: T): T => {
  if (value === undefined || value === null) {
    return fallback;
  }

  if (typeof value === 'string') {
    try {
      return JSON.parse(value) as T;
    } catch (error) {
      console.warn('Failed to parse JSON for button module value:', error);
      return fallback;
    }
  }

  return value as T;
};

export const normalizeTriggerConfig = (input: unknown, defaults: WorkflowTriggerConfig): WorkflowTriggerConfig => {
  const parsed = parseMaybeJSON<WorkflowTriggerConfig>(input, {} as WorkflowTriggerConfig);
  const base = { ...defaults };

  const allowMulti = parsed.allowMultiSelect ?? base.allowMultiSelect ?? false;
  const requiresSelection = parsed.requiresSelection ?? base.requiresSelection ?? false;
  const dataVariable = parsed.dataVariable
    ?? (allowMulti ? DEFAULT_DATA_VARIABLE_MULTI : DEFAULT_DATA_VARIABLE_SINGLE)
    ?? base.dataVariable;

  return {
    ...base,
    ...parsed,
    allowMultiSelect: allowMulti,
    requiresSelection,
    dataVariable,
    inputVariableName: parsed.inputVariableName || base.inputVariableName || (allowMulti ? 'selectedRows' : 'selectedRow')
  };
};

export const ensureSubActions = (value: unknown, template: WorkflowTriggerConfig): ButtonSubAction[] => {
  const parsed = parseMaybeJSON<ButtonSubAction[]>(value, []);
  if (!Array.isArray(parsed)) {
    return [];
  }

  return parsed.map((action, index) => ({
    ...normalizeTriggerConfig(action, template),
    id: action?.id || `button-sub-${index}-${Date.now()}`,
    label: action?.label || translate('widget.button.actionN', 'Action {{n}}', { n: index + 1 }),
    icon: action?.icon
  }));
};

export const normalizeStyle = (
  styleInput: unknown,
  variantFromComponent?: string
): ButtonStyleConfig => {
  const defaults = createDefaultStyleConfig();
  const parsed = parseMaybeJSON<ButtonStyleConfig>(styleInput, {} as ButtonStyleConfig);
  const effectiveVariant = (parsed.variant || variantFromComponent || defaults.variant) as ButtonVariant;
  const preset = VARIANT_PRESETS[effectiveVariant] || VARIANT_PRESETS.primary;

  const backgroundColor = parsed.backgroundColor || preset.backgroundColor || defaults.backgroundColor;
  const textColor = parsed.textColor || preset.textColor || defaults.textColor;
  const borderColor = parsed.borderColor || preset.borderColor || backgroundColor;
  const hoverBackgroundColor = parsed.hoverBackgroundColor || preset.hoverBackgroundColor || backgroundColor;
  const size = parsed.size || defaults.size || 'md';

  return {
    ...defaults,
    ...preset,
    ...parsed,
    variant: effectiveVariant,
    backgroundColor,
    hoverBackgroundColor,
    textColor,
    borderColor,
    size,
    iconPosition: parsed.iconPosition || defaults.iconPosition || 'left',
    borderRadius: parsed.borderRadius || defaults.borderRadius || '6px'
  };
};

export const normalizeButtonProperties = (
  rawProperties: any,
  legacyVariant?: string
): ButtonModuleProperties => {
  const defaults = createDefaultButtonProperties();
  const props = typeof rawProperties === 'object' && rawProperties !== null
    ? rawProperties
    : {};

  const style = normalizeStyle(props.style ?? props.styles, legacyVariant);
  const mainAction = normalizeTriggerConfig(props.mainAction, createDefaultMainAction());
  const subActions = ensureSubActions(props.subActions, mainAction);

  return {
    style,
    mainAction,
    subActions,
    dropdownBehavior: props.dropdownBehavior || defaults.dropdownBehavior || 'menu'
  };
};

export const resolveIcon = (iconName?: string, color?: string, size = 16): React.ReactNode => {
  if (!iconName) {
    return null;
  }

  const LucideIcon = (LucideIcons as Record<string, any>)[iconName];
  if (LucideIcon) {
    // style, not the stroke attribute: the colour may be a CSS variable.
    return React.createElement(LucideIcon, { size, style: color ? { color } : undefined });
  }

  const prefix = iconName.slice(0, 2).toLowerCase();
  try {
    let IconComponent = null;
    switch (prefix) {
      case 'fa':
        IconComponent = (FaIcons as Record<string, any>)[iconName];
        break;
      case 'md':
        IconComponent = (MdIcons as Record<string, any>)[iconName];
        break;
      case 'io':
        IconComponent = (IoIcons as Record<string, any>)[iconName];
        break;
      case 'hi':
        IconComponent = (HiIcons as Record<string, any>)[iconName];
        break;
      case 'bs':
        IconComponent = (BsIcons as Record<string, any>)[iconName];
        break;
      case 'fi':
        IconComponent = (FiIcons as Record<string, any>)[iconName];
        break;
      default:
        break;
    }
    if (IconComponent) {
      return React.createElement(IconComponent, { size, color });
    }
  } catch (error) {
    console.warn('Icon library not available for button icon', iconName, error);
  }

  return null;
};

const ensureArrayValue = (value: unknown): any[] => {
  if (Array.isArray(value)) {
    return value;
  }
  if (value === undefined || value === null) {
    return [];
  }
  return [value];
};

export const resolveSelectionData = (action: WorkflowTriggerConfig) => {
  const variableName = action.dataVariable || (action.allowMultiSelect ? DEFAULT_DATA_VARIABLE_MULTI : DEFAULT_DATA_VARIABLE_SINGLE);
  const globalValue = (window as any)[variableName];
  if (action.allowMultiSelect) {
    return ensureArrayValue(globalValue);
  }
  return globalValue ?? null;
};

/** Workflow input: the selection under its key, the request dialog's values, then the fixed additional payload, whose
 * texts may name page parameters (${param.dag}) so a button on a detail page passes what the page shows. */
export const buildPayload = (action: WorkflowTriggerConfig, selectionData: any, inputs?: Record<string, string>) => {
  const payload: Record<string, any> = {};
  const key = action.inputVariableName || (Array.isArray(selectionData) ? 'selectedRows' : 'selectedRow');

  if (key) {
    payload[key] = selectionData;
  }
  Object.assign(payload, inputs || {});

  if (action.additionalPayload) {
    try {
      const additional = typeof action.additionalPayload === 'string'
        ? JSON.parse(action.additionalPayload)
        : action.additionalPayload;
      Object.entries(additional || {}).forEach(([name, value]) => {
        payload[name] = typeof value === 'string' ? resolveAll(value, null) : value;
      });
    } catch (error) {
      console.warn('Failed to parse additional payload for button workflow configuration:', error);
    }
  }

  return payload;
};

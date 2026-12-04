import type { ButtonStyleConfig, ButtonVariant } from '../types';

export type Translate = (key: string, options: Record<string, unknown>) => string;

/*
 * The option lists the user reads. Functions of `t` rather than module constants: a constant is evaluated
 * once at import and would freeze whatever language happened to be loaded first.
 */
export const variantOptions = (t: Translate): Array<{ value: ButtonVariant; label: string }> => [
  { value: 'ghost', label: t('props.button.variantGhost', { defaultValue: 'Transparent (default)' }) },
  { value: 'outline', label: t('props.button.variantOutline', { defaultValue: 'Transparent with a border' }) },
  { value: 'primary', label: t('props.button.variantPrimary', { defaultValue: 'Filled - primary' }) },
  { value: 'secondary', label: t('props.button.variantSecondary', { defaultValue: 'Filled - secondary' }) },
  { value: 'success', label: t('props.button.variantSuccess', { defaultValue: 'Filled - success' }) },
  { value: 'danger', label: t('props.button.variantDanger', { defaultValue: 'Filled - danger' }) },
  { value: 'custom', label: t('props.button.variantCustom', { defaultValue: 'Custom colours' }) }
];

export const sizeOptions = (t: Translate): Array<{ value: NonNullable<ButtonStyleConfig['size']>; label: string }> => [
  { value: 'sm', label: t('props.common.optSmall', { defaultValue: 'Small' }) },
  { value: 'md', label: t('props.common.optMedium', { defaultValue: 'Medium' }) },
  { value: 'lg', label: t('props.common.optLarge', { defaultValue: 'Large' }) },
  { value: 'inline', label: t('props.button.sizeInline', { defaultValue: 'Inline (link-like, no padding)' }) }
];

export const iconPositions = (t: Translate): Array<{ value: NonNullable<ButtonStyleConfig['iconPosition']>; label: string }> => [
  { value: 'left', label: t('props.button.iconLeft', { defaultValue: 'Icon on the left' }) },
  { value: 'right', label: t('props.button.iconRight', { defaultValue: 'Icon on the right' }) },
  { value: 'only', label: t('props.button.iconOnly', { defaultValue: 'Icon only' }) }
];

/** JSON settings are stored as typed text; older pages may hold an object. */
export const jsonText = (value: unknown): string =>
  typeof value === 'string' ? value : value ? JSON.stringify(value) : '';

export const isOn = (value: unknown) => value === true || value === 'true';

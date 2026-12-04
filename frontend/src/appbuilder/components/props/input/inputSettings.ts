import type { ComponentPropertiesProps } from '../../../modules/registry';

/** Input widgets store flags as booleans; older pages hold "true"/"false" text. */
export const isOn = (value: unknown): boolean => value === true || value === 'true';

export type InputUpdate = (key: string, value: unknown) => void;

/** The properties of an input widget and the one way to change one of them. */
export function inputSettings({
  component,
  containerId,
  onUpdateComponent
}: Pick<ComponentPropertiesProps, 'component' | 'containerId' | 'onUpdateComponent'>) {
  const p: Record<string, any> = component.properties || {};
  const update: InputUpdate = (key, value) => onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  return { p, update };
}

/** The name other widgets and queries read the value under: ${input.<name>}. */
export const stateNameOf = (p: Record<string, any>, componentId: string): string => String(p.stateName || '').trim() || componentId;

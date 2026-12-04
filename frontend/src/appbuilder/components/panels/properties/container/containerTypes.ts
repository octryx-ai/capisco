import type { Container } from '../../../../types';

/** Writes part of the selected container (the store's onUpdateContainer, bound to its id). */
export type ContainerUpdate = (updates: Partial<Container>) => void;

export interface ContainerSectionProps {
  container: Container;
  update: ContainerUpdate;
}

/** Number field value: '' while empty, else the number - for inputs that clear to "not set". */
export const numberOrUndefined = (text: string): number | undefined => (text === '' ? undefined : Number(text));

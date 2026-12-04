import { ContainerComponent } from '../../../types';

/** Number of event handlers on a widget, for both the list and the per-event map shape. */
export const countEvents = (component: ContainerComponent): number => {
  const ev: any = (component as any).events;
  if (Array.isArray(ev)) return ev.length;
  if (ev && typeof ev === 'object') {
    return Object.values(ev).reduce<number>((sum, list) => sum + (Array.isArray(list) ? list.length : 0), 0);
  }
  return 0;
};

/** True when a widget reads a query/dataset or contains a `{{...}}` binding. */
export const hasDataBinding = (component: ContainerComponent): boolean => {
  const props: any = component.properties || {};
  if (props.queryName || props.datasetId || props.dataSourceId || props.pageQuery) return true;
  try {
    return JSON.stringify(props).includes('{{');
  } catch {
    return false;
  }
};

export const hasConditionalVisibility = (component: ContainerComponent): boolean =>
  Boolean((component as any).visibleWhen || component.properties?.visibleWhen || (component as any).props?.visibleWhen);

import type { TFunc } from '../../../../utils/translateFunction';
import type { Container, ContainerComponent } from '../../../types';
import { placementSummary } from '../../props/placement/placementSummary';
import { visibilityModeOf } from '../LayoutVisibilityFields';

const list = (value: unknown) => String(value ?? '').split(',').map(part => part.trim()).filter(Boolean);

/** "Columns 1–6 · Always · non-prod · ADMIN" for the collapsed "Layout & visibility" header. */
export function layoutVisibilitySummary(component: ContainerComponent, parent: Container | undefined, t: TFunc): string {
  const props = component.properties || {};
  const mode = visibilityModeOf(String(props.visibleWhen ?? ''));
  const parts = [
    placementSummary(component, parent, t),
    mode === 'always' ? t('properties.shared.always', { defaultValue: 'Always' })
      : mode === 'selection' ? t('properties.panel.summaryWhenSelection', { defaultValue: 'With selection' })
        : t('properties.panel.summaryCondition', { defaultValue: 'Condition' }),
    list(props.appStages).join(', '),
    [...list(props.visibleRoles), ...list(props.visibleGroups)].join(', ')
  ];
  return parts.filter(Boolean).join(' · ');
}

/** Number of events with at least one handler. */
export function boundEventCount(component: ContainerComponent): number {
  return Object.values(component.events || {}).filter(handlers => Array.isArray(handlers) && handlers.length > 0).length;
}

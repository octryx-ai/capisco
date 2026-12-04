import { Container, ContainerComponent } from '../../../types';
import { getComponentModule } from '../../../modules/registry';
import { resolveI18n } from '../../../utils/textResolve';

/** Display name of a widget: its title-like property (max 42 chars) or the palette type label. */
export const widgetLabel = (component: ContainerComponent, t: any): string => {
  const props: any = component.properties || (component as any).props || {};
  const explicit = props.title || props.label || props.text || props.heading || props.name || component.content;
  if (typeof explicit === 'string' && explicit.trim()) {
    const resolved = resolveI18n(explicit, t) || explicit;
    return resolved.trim().slice(0, 42);
  }
  const mod = getComponentModule(component.type);
  return t(`palette.type.${component.type}`, { defaultValue: mod?.label || component.type });
};

/** Section title (resolved when `t` is given), or an empty string when the section has none. */
export const containerLabel = (container: Container, t?: any): string => {
  const raw = container.disclosureTitle || (container as any).title || '';
  if (typeof raw !== 'string') return '';
  const resolved = t ? resolveI18n(raw, t) : raw;
  return (resolved || raw).trim();
};

/** Short layout pill text for a section row. */
export const sectionLayoutShort = (container: Container): string => (
  container.layoutType === 'columns'
    ? `${container.columnCount ?? 3} col`
    : container.layoutType === 'full-width'
      ? 'full'
      : 'grid'
);

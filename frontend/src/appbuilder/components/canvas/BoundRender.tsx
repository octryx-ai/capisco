import React from 'react';
import { ComponentModule, ComponentRenderProps } from '../../modules/registry';
import { resolveComponentBindings, useBindingContext, type BindingContext } from '../../utils/binding';
import type { ContainerComponent } from '../../types';
import { ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { resolveI18n } from '../../utils/textResolve';
import { RecordIcon } from '../../modules/RecordIcon';
import { isShown } from './ConditionalContainer';
import { OWN_FONT_SIZE_WIDGETS } from '../panels/properties/LayoutVisibilitySection';

/** Page-level binding pass; the module's templateProperties stay as written. */
const resolveWithTemplates = (component: ContainerComponent, ctx: BindingContext, keep?: string[]): ContainerComponent => {
  const properties = component.properties;
  const held = (keep || []).filter(key => properties && typeof properties[key] === 'string' && properties[key].includes('{{'));
  if (!held.length) return resolveComponentBindings(component, ctx);
  const rest = { ...properties };
  held.forEach(key => {
    delete rest[key];
  });
  const resolved = resolveComponentBindings({ ...component, properties: rest }, ctx);
  const restored = { ...(resolved.properties || {}) };
  held.forEach(key => {
    restored[key] = properties![key];
  });
  return { ...resolved, properties: restored };
};

/**
 * Renders a widget module and, in view mode, resolves the {{...}} bindings in content and properties (selection,
 * queries, params, user, vars); edit mode shows the templates. properties.visibleWhen hides the widget in the viewer
 * while its binding is falsy.
 */
export const BoundRender: React.FC<{ module: ComponentModule; rprops: ComponentRenderProps }> = ({ module, rprops }) => {
  const ctx = useBindingContext();
  const { t } = useTranslation();
  const component = rprops.editMode ? rprops.component : resolveWithTemplates(rprops.component, ctx, module.templateProperties);
  // properties.visibleWhen: data-driven visibility of one widget (the editor always shows it).
  const visibleWhen = rprops.component.properties?.visibleWhen;
  if (!rprops.editMode && typeof visibleWhen === 'string' && visibleWhen.trim() !== '' && !isShown(component.properties?.visibleWhen)) return null;
  const body = module.render({ ...rprops, component });
  const props = component.properties || {};
  const customPx =
    !OWN_FONT_SIZE_WIDGETS.has(component.type) && props.valueSize === 'custom' && Number(props.fontSizePx) > 0
      ? Math.max(10, Math.min(72, Math.round(Number(props.fontSizePx))))
      : null;
  const fontSizeMode = !OWN_FONT_SIZE_WIDGETS.has(component.type)
    ? props.valueSize === 'sm' || props.valueSize === 'md' || props.valueSize === 'lg'
      ? props.valueSize
      : customPx
        ? 'custom'
        : null
    : null;
  const wrapped = fontSizeMode ? (
    <div
      className={`apb-widget-font apb-widget-font--${fontSizeMode}`}
      style={customPx ? ({ '--apb-widget-font-size': `${customPx}px` } as React.CSSProperties) : undefined}
    >
      {body}
    </div>
  ) : (
    body
  );
  if (!rprops.editMode && component.properties?.collapsible === true)
    return (
      <details className="apb-detail-disclosure">
        <summary>
          <RecordIcon name={component.properties.disclosureIcon || 'file'} size={16} />
          <span>{resolveI18n(component.properties.disclosureTitle || component.content || t('editor.details', { defaultValue: 'Details' }), t)}</span>
          <ChevronDown size={14} />
        </summary>
        <div>{wrapped}</div>
      </details>
    );
  return <>{wrapped}</>;
};

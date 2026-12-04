import React, { useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { Container, ContainerComponent } from '../../appbuilder/types';
import { getComponentModule } from '../../appbuilder/modules/registry';
import { BoundRender } from '../../appbuilder/components/canvas/BoundRender';
import { FlowHeightProvider } from '../../appbuilder/components/canvas/flowSizing';
import { fixedHeightPx } from './registry';

/**
 * Draws one App Builder component on the paper with the App Builder's own module (bindings resolved as in the
 * viewer). Charts get their fixed print height; everything else its natural height.
 */
export const WidgetView: React.FC<{ component: ContainerComponent; pageId?: number; fixedHeight?: number | null }> = ({ component, pageId, fixedHeight }) => {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const flow = useMemo(() => ({ ref, fixed: true }), []);
  const module = getComponentModule(component.type);
  if (!module) {
    return <div className="rp-unknown">{t('reports.block.unknown', { defaultValue: 'Unknown block "{{type}}"', type: component.type })}</div>;
  }
  const body = <BoundRender module={module} rprops={{ component, editMode: false, pageId }} />;
  const height = fixedHeight === undefined ? fixedHeightPx(component) : fixedHeight;
  if (height) {
    return (
      <FlowHeightProvider value={flow}>
        <div ref={ref} className="rp-widget rp-widget--fixed" data-type={component.type} style={{ height }}>
          {body}
        </div>
      </FlowHeightProvider>
    );
  }
  return (
    <div className="rp-widget" data-type={component.type}>
      {body}
    </div>
  );
};

/** A section: its components side by side in `columnCount` columns (column / columnSpan as in the App Builder). */
export const SectionView: React.FC<{ section: Container; pageId?: number; renderComponent?: (c: ContainerComponent) => React.ReactNode }> = ({
  section,
  pageId,
  renderComponent
}) => {
  const count = Math.max(1, Math.min(6, Number(section.columnCount) || 2));
  const columns: ContainerComponent[][] = Array.from({ length: count }, () => []);
  const spans: number[] = Array(count).fill(1);
  (section.components || []).forEach((component, index) => {
    const column = Number.isInteger(component.column) ? Math.min(count - 1, Math.max(0, component.column as number)) : index % count;
    columns[column].push(component);
    const span = Number(component.columnSpan);
    if (Number.isInteger(span) && span > 1) spans[column] = Math.max(spans[column], Math.min(count - column, span));
  });
  // a column spanning several swallows the ones it covers
  const template: string[] = [];
  const shown: { index: number; span: number }[] = [];
  for (let i = 0; i < count;) {
    shown.push({ index: i, span: spans[i] });
    template.push(`${spans[i]}fr`);
    i += spans[i];
  }
  return (
    <div className="rp-section" style={{ gridTemplateColumns: template.join(' '), gap: `${Number(section.columnGap ?? 12)}px` }}>
      {shown.map(({ index }) => (
        <div key={index} className="rp-section__col">
          {columns[index].map(component => (
            <React.Fragment key={component.id}>
              {renderComponent ? renderComponent(component) : <WidgetView component={component} pageId={pageId} />}
            </React.Fragment>
          ))}
        </div>
      ))}
    </div>
  );
};

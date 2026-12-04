import React from 'react';
import { getComponentModule } from '../../../modules';
import type { ContainerComponent } from '../../../types';

interface ReadOnlyWidgetSummaryProps {
  component: ContainerComponent;
  queriesByName: Map<string, Record<string, any>>;
}

/** Static summary of a proposed widget: type, bound query, field bindings and the query SQL. */
export const ReadOnlyWidgetSummary: React.FC<ReadOnlyWidgetSummaryProps> = ({ component, queriesByName }) => {
  const mod = getComponentModule(component.type);
  const props: Record<string, any> = component.properties || {};
  const queryName = typeof props.queryName === 'string' ? props.queryName : '';
  const queryDef = queryName ? queriesByName.get(queryName) : undefined;
  const fieldBindings = [
    props.valueField ? `value: ${props.valueField}` : '',
    props.xField ? `x: ${props.xField}` : '',
    props.yFields ? `y: ${Array.isArray(props.yFields) ? props.yFields.join(', ') : props.yFields}` : '',
    props.chartType ? `variant: ${props.chartType}` : '',
  ].filter(Boolean);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div className="ab-gen-choice-row">
        {mod?.icon && <span style={{ display: 'inline-flex', color: 'var(--cs-accent)' }}>{mod.icon}</span>}
        <span className="ab-gen-decision-label">
          {mod?.label || component.type}
        </span>
        {queryName && <span className="ab-gen-choice-code">{queryName}</span>}
      </div>
      {fieldBindings.length > 0 && (
        <div className="ab-gen-reason">{fieldBindings.join(' · ')}</div>
      )}
      {queryDef?.sql && (
        <div
          className="ab-gen-reason"
          style={{
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
          title={String(queryDef.sql)}
        >
          {String(queryDef.sql)}
        </div>
      )}
    </div>
  );
};

import React from 'react';
import { Gauge } from 'lucide-react';

export default function WorkbenchQueryPlan({ plan, t }) {
  return (
    <div className="cx-table-card">
      <div className="data-management-sectionbar">
        <h3 className="data-management-sectionbar__title">
          <Gauge size={14} aria-hidden="true" /> {plan.message}
        </h3>
        <span className="query-workbench-meta">
          {plan.engine && (
            <span className="cx-badge" title={t('workbench.engine', { defaultValue: 'Database engine' })}
              data-testid="wb-plan-engine">{plan.engine}</span>
          )}
          <span className="cx-badge">{plan.tookMs} ms</span>
        </span>
      </div>
      <pre className="data-management-codeblock query-workbench-plan">{(plan.plan || []).join('\n')}</pre>
    </div>
  );
}

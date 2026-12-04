import React from 'react';
import { GitCompare, Loader2, Save, Zap } from 'lucide-react';

const TABS = [['model', 'Model'], ['plan', 'Plan'], ['drift', 'Drift'], ['history', 'Plans & runs']];

/** The open model's name, the environment it is compared against, its actions and its view tabs. */
export default function ModelActionBar({ model, objectCount, dirty, dataSources, environment,
                                         onEnvironment, busy, onDrift, onPlan, onSave, tab, onTab }) {
  return (
    <div className="cx-table-card" style={{ overflow: 'visible' }}>
      <div className="flex flex-wrap items-center gap-3" style={{ padding: '10px 16px' }}>
        <div className="mr-auto" style={{ minWidth: 0 }}>
          <div className="cx-table__name">{model.name}</div>
          <div className="cx-table__desc">
            schema {model.schema} · {objectCount} objects
            {dirty && <span className="cx-badge cx-badge--warn cx-badge--sm" style={{ marginLeft: 8 }}>unsaved</span>}
          </div>
        </div>
        {/* One group, so the controls wrap together instead of stranding one button on its own line. */}
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="environment" className="data-management-kpi__label">
            Against
          </label>
          <select id="environment" value={environment}
            onChange={e => onEnvironment(e.target.value)}
            className="data-management-select">
            {dataSources.map(d => (
              <option key={d.id} value={d.id}>
                {d.name}{d.schema ? ` / ${d.schema}` : ''}
              </option>
            ))}
          </select>
          <button type="button" onClick={onDrift} disabled={!environment || busy === 'drift'}
            className="cx-btn">
            {busy === 'drift' ? <Loader2 size={13} className="animate-spin" />
              : <GitCompare size={13} />} Drift
          </button>
          <button type="button" onClick={() => onPlan(false)}
            disabled={!environment || busy === 'plan'} className="cx-btn">
            {busy === 'plan' ? <Loader2 size={13} className="animate-spin" />
              : <Zap size={13} />} What would it take
          </button>
          <button type="button" onClick={onSave} disabled={!dirty || busy === 'save'}
            className="cx-btn cx-btn--primary">
            {busy === 'save' ? <Loader2 size={13} className="animate-spin" />
              : <Save size={13} />} Save model
          </button>
        </div>
      </div>

      <div className="data-management-tabs" role="tablist" aria-label="Model views"
        style={{ padding: '0 16px', marginBottom: 0, borderTop: '1px solid var(--apb-border)', borderBottom: 0 }}>
        {TABS.map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key}
            onClick={() => onTab(key)} className="data-management-tab">
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

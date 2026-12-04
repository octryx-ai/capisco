import React from 'react';

/** The stored models, one of which is open. */
export default function ModelListSidebar({ models, selected, onOpen }) {
  return (
    <aside className="cx-table-card">
      <div className="data-management-sectionbar">
        <span className="data-management-kpi__label">Models</span>
        {models.length > 0 && <span className="cx-badge cx-badge--sm">{models.length}</span>}
      </div>
      {models.length === 0 && (
        <div className="data-management-empty">
          <div className="data-management-empty__title">No models yet</div>
          <div className="data-management-empty__text">
            Adopt an existing schema rather than typing one - the reader
            produces exactly the description a model needs.
          </div>
        </div>
      )}
      {models.length > 0 && (
        <ul className="data-management-list">
          {models.map(m => (
            <li key={m.uuid}>
              <button type="button" onClick={() => onOpen(m.uuid)} className="data-management-list__item"
                aria-current={selected === m.uuid ? 'true' : undefined}>
                <span className="data-management-list__name">{m.name}</span>
                <span className="data-management-list__meta">
                  {m.dataSource} / {m.schema} · {m.objects} objects
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}

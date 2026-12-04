import React from 'react';
import { ChevronDown, ChevronRight, Layers, Table2 } from 'lucide-react';

export default function WorkbenchSchemaBrowser({ t, schema, tables, busy, openColumns, openTable, setSql, columns }) {
  return (
    <aside className="cx-table-card query-workbench-browser">
      <div className="data-management-sectionbar">
        <span className="data-management-kpi__label">{t('workbench.tablesLabel', { defaultValue: 'Tables' })}</span>
        <span className="inline-flex items-center gap-2" style={{ minWidth: 0 }}>
          <span className="data-management-mono data-management-muted data-management-truncate">{schema || 'public'}</span>
          <span className="cx-badge cx-badge--sm">{tables.length}</span>
        </span>
      </div>
      {busy === 'tables' && (
        <div className="data-management-empty" style={{ padding: '16px' }}>
          <div className="data-management-empty__text">{t('workbench.readingTables', { defaultValue: 'Reading…' })}</div>
        </div>
      )}
      <ul className="query-workbench-browser__list">
        {tables.map(tbl => (
          <li key={tbl.name}>
            <button type="button" onClick={() => openColumns(tbl.name)} className="query-workbench-tbl"
              aria-expanded={openTable === tbl.name ? 'true' : 'false'}>
              {openTable === tbl.name ? <ChevronDown size={13} aria-hidden="true" />
                : <ChevronRight size={13} aria-hidden="true" />}
              {tbl.kind === 'partitioned table'
                ? <Layers size={13} aria-hidden="true" />
                : <Table2 size={13} aria-hidden="true" />}
              <span className="query-workbench-tbl__name">{tbl.name}</span>
              <span className="query-workbench-tbl__rows">{Number(tbl.approx_rows).toLocaleString()}</span>
            </button>
            {openTable === tbl.name && (
              <div className="query-workbench-cols">
                <button type="button" className="data-management-link"
                  onClick={() => setSql(`SELECT *\nFROM ${schema ? `${schema}.` : ''}${tbl.name}`)}>
                  {t('workbench.selectFrom', { defaultValue: 'select from it' })}
                </button>
                <ul>
                  {(columns[tbl.name] || []).map(c => (
                    <li key={c.name}>
                      <span className="query-workbench-cols__name">{c.name}</span>
                      <span className="query-workbench-cols__type">{c.type}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </li>
        ))}
      </ul>
    </aside>
  );
}

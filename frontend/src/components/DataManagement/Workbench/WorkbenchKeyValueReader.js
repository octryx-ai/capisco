import React from 'react';
import { KeyRound, Lock, Play } from 'lucide-react';

export default function WorkbenchKeyValueReader({
  source,
  t,
  kvOperation,
  setKvOperation,
  kvTable,
  setKvTable,
  kvKey,
  setKvKey,
  readKeyValue,
  busy,
  busyIcon,
  kvResult
}) {
  return (
    <div className="cx-table-card">
      <div className="data-management-sectionbar">
        <h2 className="data-management-sectionbar__title">
          <KeyRound size={14} aria-hidden="true" /> {source.name}
        </h2>
        <span className="cx-badge">
          <Lock size={11} aria-hidden="true" />
          {t('workbench.readOnly', { defaultValue: 'Read only' })}
        </span>
      </div>
      <p className="data-management-sectionbar__help">
        {t('workbench.keyValue.help', {
          defaultValue:
            'A key-value store, not a table. It answers about keys and items, and a scan here walks the store rather than using an index - which on a large one is worth knowing before pressing it.'
        })}
      </p>
      <div className="query-workbench-form">
        <select
          value={kvOperation}
          onChange={e => setKvOperation(e.target.value)}
          className="cx-select cx-input--mono"
          aria-label={t('workbench.keyValue.operation', { defaultValue: 'Operation' })}
        >
          {['GET', 'HGETALL', 'SCAN', 'GET_ITEM', 'QUERY', 'EXISTS', 'TTL', 'TYPE'].map(o => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
        <input
          value={kvTable}
          onChange={e => setKvTable(e.target.value)}
          placeholder={t('workbench.keyValue.table', { defaultValue: 'table (DynamoDB)' })}
          className="cx-input"
        />
        <input
          value={kvKey}
          onChange={e => setKvKey(e.target.value)}
          placeholder={t('workbench.keyValue.key', { defaultValue: 'key or prefix' })}
          className="cx-input cx-input--grow"
        />
        <button type="button" onClick={readKeyValue} disabled={busy === 'kv'} className="cx-btn cx-btn--primary">
          {busyIcon('kv', Play)} {t('workbench.keyValue.read', { defaultValue: 'Read' })}
        </button>
      </div>
      {kvResult && (
        <div style={{ padding: '0 12px 12px' }}>
          <pre className="data-management-codeblock" style={{ maxHeight: 384 }}>
            {JSON.stringify(kvResult.result, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}

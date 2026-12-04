import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import api from '../../../services/api';
import { HOUSEKEEPING_API as API } from './housekeepingApi';
import { words } from './housekeepingText';

/**
 * Writes a retention rule for an external database: safety-relevant parts are fields, only the extra condition is free text.
 * Every check here is repeated on the server; the form only reports problems early.
 */
export default function DatasetRuleForm({ rule, dataSources, onSaved, onCancel }) {
  const { t } = useTranslation();
  const T = words(t);
  const [form, setForm] = useState(() => ({
    uuid: rule?.uuid || undefined,
    name: rule?.name || '',
    description: rule?.description || '',
    dataSourceId: rule?.dataSourceId || (dataSources[0]?.id ?? ''),
    tableName: rule?.tableName || '',
    timeColumn: rule?.timeColumn || '',
    keepDays: rule?.keepDays ?? 365,
    condition: rule?.condition || ''
  }));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(null);

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const save = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await api.post(`${API}/api/housekeeping/dataset-rules`, {
        ...form, keepDays: Number(form.keepDays)
      });
      onSaved();
    } catch (e) {
      setProblem(e?.response?.data?.message || T('housekeeping.form.saveFailed', 'Could not save this rule.'));
    } finally {
      setBusy(false);
    }
  };

  const field = 'w-full px-2 py-1 border rounded border-gray-300 dark:border-gray-600 '
    + 'bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100';
  const label = 'block text-xs text-gray-600 dark:text-gray-400 mb-1';

  return (
    <div className="border rounded-md p-4 mb-3 border-blue-300 dark:border-blue-700
      bg-blue-50/40 dark:bg-blue-950/30">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-semibold text-gray-900 dark:text-gray-100">
          {rule ? T('housekeeping.form.edit', 'Edit rule') : T('housekeeping.form.new', 'New rule')}
        </h3>
        <button type="button" onClick={onCancel}
                className="btn-icon">
          <X size={16} />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <span className={label}>{T('housekeeping.form.name', 'Name')}</span>
          <input className={field} value={form.name} onChange={set('name')} disabled={busy} />
        </div>
        <div>
          <span className={label}>{T('housekeeping.form.database', 'Database')}</span>
          <select className={field} value={form.dataSourceId}
                  onChange={set('dataSourceId')} disabled={busy}>
            {dataSources.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </div>
        <div>
          <span className={label}>{T('housekeeping.form.table', 'Table')}</span>
          <input className={field} value={form.tableName} onChange={set('tableName')}
                 disabled={busy} placeholder="schema.table" />
        </div>
        <div>
          <span className={label}>{T('housekeeping.form.timeColumn', 'Timestamp column')}</span>
          <input className={field} value={form.timeColumn} onChange={set('timeColumn')}
                 disabled={busy} />
        </div>
        <div>
          <span className={label}>{T('housekeeping.form.keepDays', 'Keep for … days (at least 30)')}</span>
          <input className={field} type="number" min="30" value={form.keepDays}
                 onChange={set('keepDays')} disabled={busy} />
        </div>
        <div>
          <span className={label}>{T('housekeeping.form.description', 'Description')}</span>
          <input className={field} value={form.description} onChange={set('description')}
                 disabled={busy} />
        </div>
      </div>

      <div className="mt-3">
        <span className={label}>
          {T('housekeeping.form.condition', 'And only where … (optional) — a condition, not a statement')}
        </span>
        <input className={`${field} font-mono text-sm`} value={form.condition}
               onChange={set('condition')} disabled={busy}
               placeholder="status &lt;&gt; 'OPEN'" />
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
          {T('housekeeping.form.composedAs', 'Composed as:')}{' '}
          DELETE FROM {form.tableName || T('housekeeping.form.tablePlaceholder', 'table')} WHERE{' '}
          {form.timeColumn || T('housekeeping.form.columnPlaceholder', 'column')} &lt;{' '}
          {T('housekeeping.form.nowMinus', '(now − {{days}} days)', { days: form.keepDays || '?' })}
          {form.condition ? ` AND (${form.condition})` : ''}
        </p>
      </div>

      {problem && (
        <p className="mt-3 text-sm text-red-700 dark:text-red-300">{problem}</p>
      )}

      <div className="mt-4 flex items-center gap-2">
        <button type="button" onClick={save} disabled={busy}
                className="btn-primary">
          {busy ? T('housekeeping.form.checking', 'Checking against the database…') : T('housekeeping.save', 'Save')}
        </button>
        <button type="button" onClick={onCancel}
                className="btn-link hover:underline">
          {T('housekeeping.form.cancel', 'Cancel')}
        </button>
        <span className="text-xs text-gray-500 dark:text-gray-400 ml-auto">
          {T('housekeeping.form.note', 'The rule is counted against the real database before it is saved,'
            + ' and starts switched to reporting only.')}
        </span>
      </div>
    </div>
  );
}

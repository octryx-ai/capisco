import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { History, Pencil } from 'lucide-react';
import { CxButton } from '../ui';
import { ObjectFieldInput } from './ObjectFieldInput';
import type { ObjectApi } from './objectApi';
import type { FieldHistoryEntry, FieldValue, ObjectFieldsView } from './objectTypes';

interface ObjectFieldsPanelProps {
  api: ObjectApi;
  workspace: string | null;
  type: string;
  id: string;
  /** Query string kept on links to other objects, e.g. the explicit workspace. */
  query?: string;
  /** Heading; the default is "Fields". */
  title?: string;
}

/**
 * The record fields of an object: read, change through the type's save workflow, and the history of changes.
 * Refused values come back per field and are shown next to it; nothing is written then.
 */
export const ObjectFieldsPanel: React.FC<ObjectFieldsPanelProps> = ({ api, workspace, type, id, query = '', title }) => {
  const { t } = useTranslation();
  const [view, setView] = useState<ObjectFieldsView | null>(null);
  const [draft, setDraft] = useState<Record<string, string> | null>(null);
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [history, setHistory] = useState<FieldHistoryEntry[] | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    api.fields(workspace, type, id).then(setView).catch(() => setView(null));
  }, [api, workspace, type, id]);
  useEffect(load, [load]);

  if (!view || !Array.isArray(view.fields) || view.fields.length === 0) return null;
  const editable = view.fields.some(f => f.field.editable);
  const start = () => {
    setDraft(Object.fromEntries(view.fields.map(f => [f.field.key, f.value || ''])));
    setProblems({});
    setMessage(null);
  };
  const save = () => {
    if (!draft) return;
    const changed = Object.fromEntries(view.fields.filter(f => f.field.editable && (f.value || '') !== draft[f.field.key])
      .map(f => [f.field.key, draft[f.field.key]]));
    if (!Object.keys(changed).length) {
      setDraft(null);
      return;
    }
    setSaving(true);
    api.saveFields(workspace, type, id, changed)
      .then(answer => {
        if (answer?.success === false) throw { response: { data: answer } };
        setDraft(null);
        setMessage({ ok: true, text: t('objects.fields.saved', { defaultValue: 'Saved.' }) });
        load();
        if (history) api.fieldHistory(workspace, type, id).then(setHistory).catch(() => undefined);
      })
      .catch(error => {
        const data = error?.response?.data || {};
        setProblems(data.problems || {});
        setMessage({ ok: false, text: String(data.error || t('objects.fields.refused', { defaultValue: 'Not saved: check the marked fields.' })) });
      })
      .finally(() => setSaving(false));
  };
  const historyValue = (value?: string | null, kind?: string) => {
    if (value == null || value === '') return '–';
    if (kind === 'FLAG') return value === 'true' ? t('objects.fields.yes', { defaultValue: 'Yes' }) : t('objects.fields.no', { defaultValue: 'No' });
    return value;
  };
  const toggleHistory = () => {
    if (history) setHistory(null);
    else api.fieldHistory(workspace, type, id).then(setHistory).catch(() => setHistory([]));
  };
  const shown = (f: FieldValue) => {
    if (f.value == null || f.value === '') return <span className="obj-muted">–</span>;
    if (f.field.kind === 'FLAG') return f.value === 'true' ? t('objects.fields.yes', { defaultValue: 'Yes' }) : t('objects.fields.no', { defaultValue: 'No' });
    if (f.field.kind === 'OBJECT' && f.field.targetType) {
      return <Link to={`/objects/${encodeURIComponent(f.field.targetType)}/${encodeURIComponent(f.value)}${query}`}>{f.display || f.value}</Link>;
    }
    return f.display || f.value;
  };

  return (
    <section className="obj-card obj-fields" aria-label={t('objects.fields.title', { defaultValue: 'Fields' })}>
      <div className="obj-fields__head">
        <h2 className="obj-card__title">{title || t('objects.fields.title', { defaultValue: 'Fields' })}</h2>
        <div className="obj-fields__tools">
          <button type="button" className="btn-ghost btn-sm" aria-pressed={!!history} onClick={toggleHistory}>
            <History className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
            {t('objects.fields.history', { defaultValue: 'History' })}
          </button>
          {editable && !draft && (
            <CxButton size="sm" kind="default" disabled={!view.workflow} onClick={start}
              title={view.workflow ? undefined : t('objects.fields.noWorkflow', { defaultValue: 'No workflow saves these fields yet.' })}>
              <Pencil className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
              {t('objects.fields.edit', { defaultValue: 'Edit' })}
            </CxButton>
          )}
        </div>
      </div>
      <dl className="obj-properties">
        {view.fields.map(f => (
          <div key={f.field.key}>
            <dt>
              {draft ? <label htmlFor={`objf-${f.field.key}`}>{f.field.label}{f.field.required ? ' *' : ''}</label> : f.field.label}
            </dt>
            <dd>
              {draft ? <ObjectFieldInput field={f.field} value={draft[f.field.key] ?? ''} shown={f.display} api={api} workspace={workspace}
                onChange={value => setDraft({ ...draft, [f.field.key]: value })} /> : shown(f)}
              {problems[f.field.key] && <span className="obj-error-inline obj-fields__problem">{problems[f.field.key]}</span>}
            </dd>
          </div>
        ))}
      </dl>
      {draft && (
        <div className="obj-fields__actions">
          <CxButton size="sm" kind="primary" disabled={saving} onClick={save}>{t('objects.fields.save', { defaultValue: 'Save' })}</CxButton>
          <CxButton size="sm" kind="default" disabled={saving} onClick={() => setDraft(null)}>{t('objects.fields.cancel', { defaultValue: 'Cancel' })}</CxButton>
        </div>
      )}
      {message && <p role="status" className={message.ok ? 'obj-ok' : 'obj-error-inline'}>{message.text}</p>}
      {history && (
        <ol className="obj-fields__history" aria-label={t('objects.fields.history', { defaultValue: 'History' })}>
          {history.length === 0 && <li className="obj-muted">{t('objects.fields.noHistory', { defaultValue: 'No changes yet.' })}</li>}
          {history.map((h, i) => (
            <li key={`${h.at}-${i}`}>
              <strong>{h.label}</strong>: {historyValue(h.before, h.kind)} → {historyValue(h.after, h.kind)}
              <span className="obj-muted"> · {h.by || '-'} · {new Date(h.at).toLocaleString()}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
};

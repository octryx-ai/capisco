import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { PageQueryDef } from '../../../store/slices/pageQuerySlice';
import { createTemplate, findByName, listTemplates, updateTemplate, type QueryTemplate, type QueryTemplateInput } from './queryLibraryApi';
import './queryLibrary.css';

/** Dataset ids are numbers on the server and strings in the page document; "" or junk is no dataset. */
export const toDatasetId = (value: unknown): number | null => {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

/** A SQL page query that can become a template: it has a statement and is not derived, a provider or a chart. */
export const canSaveToLibrary = (q: PageQueryDef): boolean =>
  !q.derive && q.kind !== 'provider' && q.kind !== 'chart' && q.kind !== 'cypher' && String(q.sql || '').trim().length > 0;

type Stage = { kind: 'form' } | { kind: 'confirm'; existing: QueryTemplate } | { kind: 'done'; name: string; updated: boolean };

/**
 * "Save to library" of one page query: name and description are asked, dataset and SQL are taken from the query.
 * A template of that name is updated - after the user confirmed it here - instead of failing on the unique name.
 */
export const SaveToLibrary: React.FC<{ query: PageQueryDef; onClose: () => void }> = ({ query, onClose }) => {
  const { t } = useTranslation();
  const [name, setName] = useState(query.name);
  const [description, setDescription] = useState(query.description || '');
  const [stage, setStage] = useState<Stage>({ kind: 'form' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const payload = (): QueryTemplateInput => ({
    name: name.trim(),
    description: description.trim() || null,
    datasetId: toDatasetId(query.datasetId),
    sql: query.sql || ''
  });

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try { await work(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!name.trim()) return;
    void run(async () => {
      const existing = findByName(await listTemplates(), name);
      if (existing) { setStage({ kind: 'confirm', existing }); return; }
      await createTemplate(payload());
      setStage({ kind: 'done', name: name.trim(), updated: false });
    });
  };

  const overwrite = (existing: QueryTemplate) => void run(async () => {
    await updateTemplate(existing.id, payload());
    setStage({ kind: 'done', name: name.trim(), updated: true });
  });

  if (stage.kind === 'done') {
    return (
      <div className="apb-pq-save" role="status">
        <p className="apb-pq-save__ok">
          {stage.updated
            ? t('queryLibrary.updated', { defaultValue: 'Template "{{name}}" updated in the library.', name: stage.name })
            : t('queryLibrary.saved', { defaultValue: 'Saved to the library as "{{name}}".', name: stage.name })}
        </p>
        <div className="apb-pq-save__actions">
          <button type="button" className="apb-prop-button" onClick={onClose}>{t('queryLibrary.close', { defaultValue: 'Close' })}</button>
        </div>
      </div>
    );
  }

  if (stage.kind === 'confirm') {
    return (
      <div className="apb-pq-save" role="alertdialog" aria-label={t('queryLibrary.replaceTitle', { defaultValue: 'Update template?' })}>
        <p className="apb-pq-save__question">
          {t('queryLibrary.replaceQuestion', {
            defaultValue: 'A template named "{{name}}" already exists. Update it with this query\'s dataset, SQL and description?',
            name: stage.existing.name
          })}
        </p>
        {error && <p role="alert" className="apb-pq-lib__error">{error}</p>}
        <div className="apb-pq-save__actions">
          <button type="button" className="apb-prop-button apb-pq-save__primary" disabled={busy} onClick={() => overwrite(stage.existing)}>
            {t('queryLibrary.update', { defaultValue: 'Update template' })}
          </button>
          <button type="button" className="apb-prop-button" disabled={busy} onClick={() => setStage({ kind: 'form' })}>
            {t('queryLibrary.back', { defaultValue: 'Back' })}
          </button>
        </div>
      </div>
    );
  }

  return (
    <form className="apb-pq-save" onSubmit={submit} aria-label={t('queryLibrary.saveTitle', { defaultValue: 'Save to library' })}>
      <label className="apb-pq-save__field">
        <span className="apb-prop-field__label">{t('queryLibrary.name', { defaultValue: 'Template name' })}</span>
        <input autoFocus value={name} onChange={e => setName(e.target.value)} required />
      </label>
      <label className="apb-pq-save__field">
        <span className="apb-prop-field__label">{t('queryLibrary.description', { defaultValue: 'Description' })}</span>
        <input value={description} onChange={e => setDescription(e.target.value)} />
      </label>
      <p className="apb-prop-field__hint">
        {t('queryLibrary.takes', { defaultValue: 'Dataset {{id}} and the SQL are taken from the query.', id: String(query.datasetId ?? '-') })}
      </p>
      {error && <p role="alert" className="apb-pq-lib__error">{error}</p>}
      <div className="apb-pq-save__actions">
        <button type="submit" className="apb-prop-button apb-pq-save__primary" disabled={busy || !name.trim()}>
          {t('queryLibrary.save', { defaultValue: 'Save' })}
        </button>
        <button type="button" className="apb-prop-button" disabled={busy} onClick={onClose}>
          {t('queryLibrary.cancel', { defaultValue: 'Cancel' })}
        </button>
      </div>
    </form>
  );
};

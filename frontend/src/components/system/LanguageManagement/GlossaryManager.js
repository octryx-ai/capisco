import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Pencil, Trash2, X } from 'lucide-react';
import LanguageService from '../../../services/LanguageService';
import { useConfirm } from '../../../context/ConfirmContext';
import { Field, Loading } from '../../ui';
import { CxEmpty, Notice, SettingsSection } from '../../ui/SettingsSection';
import i18nAdminApi, { errorText } from './i18nAdminApi';
import { SOURCE_LANGUAGE } from './LanguageOverview';

/** Marker for a failed load; the sentence is chosen at render time, so loading never depends on t. */
const LOAD_FAILED = Symbol('load-failed');
const EMPTY = { term: '', languageCode: '', translation: '', note: '' };

/**
 * Fixed terms for the machine translator: an English term and how it is to be
 * written in each language. One row per term, one column per language; a click
 * on a cell edits or adds that pair.
 */
const GlossaryManager = () => {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [entries, setEntries] = useState([]);
  const [languages, setLanguages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [form, setForm] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [list, langs] = await Promise.all([i18nAdminApi.glossary(), LanguageService.getAllLanguages()]);
      setEntries(list);
      setLanguages((langs || []).filter(l => l.languageCode !== SOURCE_LANGUAGE));
      setError(null);
    } catch (err) {
      setError(errorText(err) || LOAD_FAILED);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Columns: the registered languages, plus any code that only the glossary still knows.
  const columns = useMemo(() => {
    const known = languages.map(l => ({ code: l.languageCode, name: l.languageName }));
    entries.forEach(e => {
      if (e.languageCode !== SOURCE_LANGUAGE && !known.some(k => k.code === e.languageCode)) {
        known.push({ code: e.languageCode, name: e.languageCode });
      }
    });
    return known;
  }, [languages, entries]);

  // One row per term (the backend matches terms without regard to case).
  const terms = useMemo(() => {
    const byTerm = new Map();
    entries.forEach(e => {
      const id = e.term.toLowerCase();
      if (!byTerm.has(id)) byTerm.set(id, { term: e.term, cells: {} });
      byTerm.get(id).cells[e.languageCode] = e;
    });
    return [...byTerm.values()].sort((a, b) => a.term.localeCompare(b.term));
  }, [entries]);

  const openNew = () => setForm({ ...EMPTY, languageCode: columns[0]?.code || '' });

  const submit = async e => {
    e.preventDefault();
    setBusy(true);
    try {
      await i18nAdminApi.saveGlossary({
        term: form.term.trim(),
        languageCode: form.languageCode,
        translation: form.translation.trim(),
        note: form.note.trim()
      });
      setForm(null);
      await load();
    } catch (err) {
      setError(errorText(err) || t('languageAdmin.glossary.error.save', { defaultValue: 'The entry could not be saved.' }));
    } finally {
      setBusy(false);
    }
  };

  const remove = async entry => {
    const ok = await confirm({
      message: t('languageAdmin.glossary.deleteConfirm', {
        defaultValue: 'Delete the glossary entry "{{term}}" for {{language}}?',
        term: entry.term,
        language: entry.languageCode
      })
    });
    if (!ok) return;
    setBusy(true);
    try {
      await i18nAdminApi.deleteGlossary(entry.id);
      await load();
    } catch (err) {
      setError(errorText(err) || t('languageAdmin.glossary.error.delete', { defaultValue: 'The entry could not be deleted.' }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3" style={{ paddingTop: '12px' }}>
      {error && (
        <Notice tone="danger" role="alert">
          {error === LOAD_FAILED ? t('languageAdmin.glossary.error.load', { defaultValue: 'The glossary could not be loaded.' }) : error}
        </Notice>
      )}

      {form && (
        <SettingsSection
          title={form.id ? t('languageAdmin.common.edit', { defaultValue: 'Edit' }) : t('languageAdmin.glossary.add', { defaultValue: 'Add term' })}
          body="pad"
        >
          <form onSubmit={submit}>
            <div className="cx-field-grid">
              <Field label={t('languageAdmin.glossary.term', { defaultValue: 'Term (English)' })} required>
                <input
                  className="cx-input"
                  value={form.term}
                  maxLength={200}
                  required
                  disabled={!!form.id}
                  onChange={e => setForm({ ...form, term: e.target.value })}
                />
              </Field>
              <Field label={t('languageAdmin.glossary.language', { defaultValue: 'Language' })} required>
                <select
                  className="cx-select"
                  value={form.languageCode}
                  required
                  disabled={!!form.id}
                  onChange={e => setForm({ ...form, languageCode: e.target.value })}
                >
                  {columns.map(c => (
                    <option key={c.code} value={c.code}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t('languageAdmin.glossary.translation', { defaultValue: 'Translation' })} required>
                <input
                  className="cx-input"
                  value={form.translation}
                  maxLength={200}
                  required
                  onChange={e => setForm({ ...form, translation: e.target.value })}
                />
              </Field>
              <Field
                label={t('languageAdmin.glossary.note', { defaultValue: 'Note' })}
                hint={t('languageAdmin.glossary.noteHint', { defaultValue: 'Optional, e.g. when the term applies' })}
              >
                <input className="cx-input" value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} />
              </Field>
            </div>
            <div className="mt-3 flex justify-end gap-2">
              <button type="button" className="cx-btn" onClick={() => setForm(null)}>
                {t('languageAdmin.common.cancel', { defaultValue: 'Cancel' })}
              </button>
              <button className="cx-btn cx-btn--primary" type="submit" disabled={busy}>
                {busy ? t('languageAdmin.common.saving', { defaultValue: 'Saving…' }) : t('languageAdmin.common.save', { defaultValue: 'Save' })}
              </button>
            </div>
          </form>
        </SettingsSection>
      )}

      <SettingsSection
        title={t('languageAdmin.tab.glossary', { defaultValue: 'Glossary' })}
        help={t('languageAdmin.glossary.intro', { defaultValue: 'The machine translator always uses these terms exactly as written here.' })}
        body="flush"
        actions={
          <button type="button" className="cx-btn cx-btn--primary" onClick={() => (form ? setForm(null) : openNew())} disabled={!columns.length}>
            {form ? <X size={13} /> : <Plus size={13} />}
            {form ? t('languageAdmin.common.cancel', { defaultValue: 'Cancel' }) : t('languageAdmin.glossary.add', { defaultValue: 'Add term' })}
          </button>
        }
      >
        {loading ? (
          <Loading label={t('languageAdmin.glossary.loading', { defaultValue: 'Loading glossary…' })} />
        ) : (
          <div className="overflow-x-auto">
            <table className="cx-table">
              <caption className="sr-only">{t('languageAdmin.tab.glossary', { defaultValue: 'Glossary' })}</caption>
              <thead>
                <tr>
                  <th scope="col">{t('languageAdmin.glossary.term', { defaultValue: 'Term (English)' })}</th>
                  {columns.map(c => (
                    <th scope="col" key={c.code}>
                      {c.name} ({c.code})
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {!terms.length && (
                  <tr>
                    <td colSpan={columns.length + 1}>
                      <CxEmpty title={t('languageAdmin.glossary.none', { defaultValue: 'No terms yet.' })}>
                        {t('languageAdmin.glossaryEmpty', { defaultValue: 'Add a term to make the machine translator write it the same way every time.' })}
                      </CxEmpty>
                    </td>
                  </tr>
                )}
                {terms.map(row => (
                  <tr key={row.term.toLowerCase()}>
                    <td>
                      <span className="cx-table__name">{row.term}</span>
                    </td>
                    {columns.map(c => {
                      const entry = row.cells[c.code];
                      if (!entry) {
                        return (
                          <td key={c.code}>
                            <button
                              type="button"
                              className="cx-btn cx-btn--icon"
                              disabled={busy}
                              onClick={() => setForm({ ...EMPTY, term: row.term, languageCode: c.code })}
                              title={t('languageAdmin.glossary.addFor', { defaultValue: 'Add translation' })}
                              aria-label={t('languageAdmin.glossary.addFor', { defaultValue: 'Add translation' })}
                            >
                              <Plus size={13} />
                            </button>
                          </td>
                        );
                      }
                      return (
                        <td key={c.code}>
                          <span className="inline-flex items-center gap-1">
                            <span title={entry.note || undefined}>{entry.translation}</span>
                            <button
                              type="button"
                              className="cx-btn cx-btn--icon"
                              disabled={busy}
                              onClick={() =>
                                setForm({
                                  id: entry.id,
                                  term: entry.term,
                                  languageCode: entry.languageCode,
                                  translation: entry.translation || '',
                                  note: entry.note || ''
                                })
                              }
                              title={t('languageAdmin.common.edit', { defaultValue: 'Edit' })}
                              aria-label={t('languageAdmin.common.edit', { defaultValue: 'Edit' })}
                            >
                              <Pencil size={13} />
                            </button>
                            <button
                              type="button"
                              className="cx-btn cx-btn--icon cx-btn--danger"
                              disabled={busy}
                              onClick={() => remove(entry)}
                              title={t('languageAdmin.common.delete', { defaultValue: 'Delete' })}
                              aria-label={t('languageAdmin.common.delete', { defaultValue: 'Delete' })}
                            >
                              <Trash2 size={13} />
                            </button>
                          </span>
                          {entry.note && (
                            <span className="cx-table__desc" style={{ maxWidth: '16rem' }}>
                              {entry.note}
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SettingsSection>
    </div>
  );
};

export default GlossaryManager;

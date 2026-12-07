import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import LanguageService from '../../../services/LanguageService';
import { useConfirm } from '../../../context/ConfirmContext';
import { Loading, PageHeader } from '../../ui/Layout';
import { CxDialog, CxDialogSection, CxField, CxFieldGrid } from '../../ui/CxDialog';
import { CxIconButton, CxTableCard } from '../../ui/CxTable';
import { Notice } from '../../ui/SettingsSection';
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
  const [search, setSearch] = useState('');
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
    setError(null);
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

  const query = search.trim().toLowerCase();
  const visible = query ? terms.filter(term => term.term.toLowerCase().includes(query) || Object.values(term.cells).some(entry => entry.translation?.toLowerCase().includes(query))) : terms;
  const errorMessage = error === LOAD_FAILED ? t('languageAdmin.glossary.error.load', { defaultValue: 'The glossary could not be loaded.' }) : error;

  return (
    <div className="space-y-3" style={{ paddingTop: '12px' }}>
      {error && !form && (
        <Notice tone="danger" role="alert">
          {errorMessage}
        </Notice>
      )}

      {form && (
        <CxDialog
          title={form.id ? t('languageAdmin.common.edit', { defaultValue: 'Edit' }) : t('languageAdmin.glossary.add', { defaultValue: 'Add term' })}
          onClose={() => setForm(null)}
          onSubmit={submit}
          closeDisabled={busy}
          closeLabel={t('languageAdmin.common.close', { defaultValue: 'Close' })}
          error={errorMessage}
          footer={
            <>
              <button type="button" className="cx-btn" disabled={busy} onClick={() => setForm(null)}>
                {t('languageAdmin.common.cancel', { defaultValue: 'Cancel' })}
              </button>
              <button className="cx-btn cx-btn--primary" type="submit" disabled={busy}>
                {busy ? t('languageAdmin.common.saving', { defaultValue: 'Saving…' }) : t('languageAdmin.common.save', { defaultValue: 'Save' })}
              </button>
            </>
          }
        >
          <CxDialogSection>
            <CxFieldGrid>
              <CxField htmlFor="language-admin-term" label={t('languageAdmin.glossary.term', { defaultValue: 'Term (English)' })} required>
                <input
                  id="language-admin-term"
                  className="cx-dlg-input"
                  value={form.term}
                  maxLength={200}
                  required
                  disabled={!!form.id}
                  onChange={e => setForm({ ...form, term: e.target.value })}
                />
              </CxField>
              <CxField htmlFor="language-admin-language" label={t('languageAdmin.glossary.language', { defaultValue: 'Language' })} required>
                <select
                  id="language-admin-language"
                  className="cx-dlg-input"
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
              </CxField>
              <CxField htmlFor="language-admin-translation" label={t('languageAdmin.glossary.translation', { defaultValue: 'Translation' })} required>
                <input
                  id="language-admin-translation"
                  className="cx-dlg-input"
                  value={form.translation}
                  maxLength={200}
                  required
                  onChange={e => setForm({ ...form, translation: e.target.value })}
                />
              </CxField>
              <CxField
                htmlFor="language-admin-note"
                label={t('languageAdmin.glossary.note', { defaultValue: 'Note' })}
                help={t('languageAdmin.glossary.noteHint', { defaultValue: 'Optional, e.g. when the term applies' })}
              >
                <input id="language-admin-note" className="cx-dlg-input" value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} />
              </CxField>
            </CxFieldGrid>
          </CxDialogSection>
        </CxDialog>
      )}

      <PageHeader
        title={t('languageAdmin.tab.glossary', { defaultValue: 'Glossary' })}
        count={visible.length}
        search={{
          value: search,
          onChange: setSearch,
          placeholder: t('languageAdmin.translations.search', { defaultValue: 'Search' })
        }}
        description={t('languageAdmin.glossary.intro', { defaultValue: 'The machine translator always uses these terms exactly as written here.' })}
      >
        <button type="button" className="cx-btn cx-btn--primary" onClick={openNew} disabled={!columns.length}>
          <Plus size={13} aria-hidden="true" />
          {t('languageAdmin.glossary.add', { defaultValue: 'Add term' })}
        </button>
      </PageHeader>
      {loading ? (
        <Loading label={t('languageAdmin.glossary.loading', { defaultValue: 'Loading glossary…' })} />
      ) : (
        <CxTableCard
          caption={t('languageAdmin.tab.glossary', { defaultValue: 'Glossary' })}
          columns={[
            { label: t('languageAdmin.glossary.term', { defaultValue: 'Term (English)' }) },
            ...columns.map(c => ({ label: c.name === c.code ? c.code : `${c.name} (${c.code})` }))
          ]}
          hasRows={visible.length > 0}
          empty={query ? t('languageAdmin.common.noMatches', { defaultValue: 'No matches' }) : t('languageAdmin.glossary.none', { defaultValue: 'No terms yet.' })}
        >
          {visible.map(row => (
            <tr key={row.term.toLowerCase()}>
              <td>
                <span className="cx-table__name">{row.term}</span>
              </td>
              {columns.map(c => {
                const entry = row.cells[c.code];
                if (!entry) {
                  return (
                    <td key={c.code}>
                      <CxIconButton
                        disabled={busy}
                        onClick={() => setForm({ ...EMPTY, term: row.term, languageCode: c.code })}
                        label={t('languageAdmin.glossary.addFor', { defaultValue: 'Add translation' })}
                        icon={<Plus size={13} />}
                      />
                    </td>
                  );
                }
                return (
                  <td key={c.code}>
                    <span className="inline-flex items-center gap-1">
                      <span title={entry.note || undefined}>{entry.translation}</span>
                      <CxIconButton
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
                        label={t('languageAdmin.common.edit', { defaultValue: 'Edit' })}
                        icon={<Pencil size={13} />}
                      />
                      <CxIconButton
                        disabled={busy}
                        onClick={() => remove(entry)}
                        label={t('languageAdmin.common.delete', { defaultValue: 'Delete' })}
                        icon={<Trash2 size={13} />}
                        danger
                      />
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
        </CxTableCard>
      )}
    </div>
  );
};

export default GlossaryManager;

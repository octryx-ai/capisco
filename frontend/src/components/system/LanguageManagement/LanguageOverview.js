import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Pencil, Trash2, Check, X, Star, RefreshCw, Loader2 } from 'lucide-react';
import LanguageService from '../../../services/LanguageService';
import { useConfirm } from '../../../context/ConfirmContext';
import { Status, Field, Loading } from '../../ui';
import { CxEmpty, Notice, SettingsSection } from '../../ui/SettingsSection';
import i18nAdminApi, { errorText } from './i18nAdminApi';

/** English is the source every other language is translated from. */
export const SOURCE_LANGUAGE = 'en';
const POLL_MS = 2000;
const isRunning = job => job && (job.state === 'queued' || job.state === 'running');
/** Marker for a failed load; the sentence is chosen at render time, so loading never depends on t. */
const LOAD_FAILED = Symbol('load-failed');
const EMPTY_FORM = { languageCode: '', languageName: '', active: true, defaultLanguage: false };

/**
 * The languages of the installation: what is registered, how far each one is
 * translated, and the "synchronise" button that lets the machine translator
 * fill what is missing or outdated. Registering a language starts that
 * translation by itself; while a job runs its progress is polled.
 */
const LanguageOverview = () => {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [languages, setLanguages] = useState([]);
  const [stats, setStats] = useState({});
  const [jobs, setJobs] = useState({});
  const [translator, setTranslator] = useState({ available: false, model: '' });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [form, setForm] = useState(null); // null = closed, else {id?, ...fields}
  const mounted = useRef(true);

  // Set on every mount: React's development double mount would otherwise leave it false and the list never loads.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  /** The backend's answer, or the given sentence when it said nothing readable. */
  const describe = (err, fallback) => errorText(err) || fallback;

  const loadStats = useCallback(async code => {
    try {
      const s = await i18nAdminApi.stats(code);
      if (mounted.current) setStats(prev => ({ ...prev, [code]: s }));
    } catch {
      // A language without numbers still shows; the columns stay empty.
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [list, tr] = await Promise.all([LanguageService.getAllLanguages(), i18nAdminApi.translator().catch(() => ({ available: false, model: '' }))]);
      if (!mounted.current) return;
      const sorted = [...(list || [])].sort((a, b) =>
        a.languageCode === SOURCE_LANGUAGE ? -1 : b.languageCode === SOURCE_LANGUAGE ? 1 : a.languageCode.localeCompare(b.languageCode)
      );
      setLanguages(sorted);
      setTranslator(tr);
      setError(null);
      await Promise.all(
        sorted.map(async l => {
          await loadStats(l.languageCode);
          if (l.languageCode === SOURCE_LANGUAGE) return;
          try {
            const job = await i18nAdminApi.syncState(l.languageCode);
            if (mounted.current) setJobs(prev => ({ ...prev, [l.languageCode]: job }));
          } catch {
            /* no job information - the button still works */
          }
        })
      );
    } catch (err) {
      setError(describe(err, LOAD_FAILED));
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, [loadStats]);

  useEffect(() => {
    load();
  }, [load]);

  // Poll every running job; when one ends, its numbers are read again.
  const running = Object.keys(jobs).filter(code => isRunning(jobs[code]));
  const runningKey = running.sort().join(',');
  useEffect(() => {
    if (!runningKey) return undefined;
    const codes = runningKey.split(',');
    const timer = setInterval(() => {
      codes.forEach(async code => {
        try {
          const job = await i18nAdminApi.syncState(code);
          if (!mounted.current) return;
          setJobs(prev => ({ ...prev, [code]: job }));
          if (!isRunning(job)) loadStats(code);
        } catch {
          /* next tick tries again */
        }
      });
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [runningKey, loadStats]);

  const startSync = async code => {
    setError(null);
    try {
      const job = await i18nAdminApi.startSync(code);
      setJobs(prev => ({ ...prev, [code]: job || { language: code, state: 'queued', total: 0, done: 0, failed: 0 } }));
    } catch (err) {
      setError(describe(err, t('languageAdmin.sync.error.start', { defaultValue: 'The synchronisation could not be started.' })));
    }
  };

  const update = async (language, changes) => {
    setBusy(true);
    try {
      await LanguageService.updateLanguage(language.id, { ...language, ...changes });
      await load();
    } catch (err) {
      setError(describe(err, t('languageAdmin.lang.error.save', { defaultValue: 'The language could not be saved.' })));
    } finally {
      setBusy(false);
    }
  };

  const remove = async language => {
    const ok = await confirm({
      message: t('languageAdmin.lang.deleteConfirm', {
        defaultValue: 'Delete the language {{name}} ({{code}})? All its texts - machine and manual translations - are removed as well.',
        name: language.languageName,
        code: language.languageCode
      })
    });
    if (!ok) return;
    setBusy(true);
    try {
      await LanguageService.deleteLanguage(language.id);
      setJobs(prev => {
        const next = { ...prev };
        delete next[language.languageCode];
        return next;
      });
      await load();
    } catch (err) {
      setError(describe(err, t('languageAdmin.lang.error.delete', { defaultValue: 'The language could not be deleted.' })));
    } finally {
      setBusy(false);
    }
  };

  const submit = async e => {
    e.preventDefault();
    const code = form.languageCode.trim().toLowerCase();
    const payload = { languageCode: code, languageName: form.languageName.trim(), active: form.active, defaultLanguage: form.defaultLanguage };
    setBusy(true);
    setError(null);
    try {
      if (form.id) {
        await LanguageService.updateLanguage(form.id, payload);
        setNotice(null);
      } else {
        await LanguageService.createLanguage({ ...payload, active: true, defaultLanguage: false });
        if (code !== SOURCE_LANGUAGE) {
          setNotice(
            translator.available
              ? t('languageAdmin.lang.created.translating', {
                  defaultValue: '{{name}} was added. The machine translation of all texts is running.',
                  name: payload.languageName
                })
              : t('languageAdmin.lang.created.noTranslator', {
                  defaultValue: '{{name}} was added. No translator is configured, so the language starts empty.',
                  name: payload.languageName
                })
          );
          if (translator.available) setJobs(prev => ({ ...prev, [code]: { language: code, state: 'queued', total: 0, done: 0, failed: 0 } }));
        }
      }
      setForm(null);
      await load();
    } catch (err) {
      setError(describe(err, t('languageAdmin.lang.error.save', { defaultValue: 'The language could not be saved.' })));
    } finally {
      setBusy(false);
    }
  };

  const syncCell = language => {
    const code = language.languageCode;
    const job = jobs[code];
    const runningNow = isRunning(job);
    const disabled = !translator.available || runningNow;
    const tooltip = !translator.available
      ? t('languageAdmin.sync.translatorUnavailable', { defaultValue: 'No machine translator is configured.' })
      : t('languageAdmin.sync.tooltip', {
          defaultValue: 'Translate missing and outdated texts with {{model}}. Manual translations are kept.',
          model: translator.model || '-'
        });
    return (
      <div className="flex flex-col gap-1">
        <span title={tooltip} className="inline-flex">
          <button type="button" className="cx-btn" onClick={() => startSync(code)} disabled={disabled}>
            {runningNow ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
            {t('languageAdmin.sync.button', { defaultValue: 'Synchronise' })}
          </button>
        </span>
        {job && (
          <span style={{ fontSize: '11px', color: 'var(--apb-muted)' }}>
            {runningNow &&
              (job.state === 'queued'
                ? t('languageAdmin.sync.state.queued', { defaultValue: 'Waiting to start…' })
                : t('languageAdmin.sync.state.running', { defaultValue: 'Translating: {{done}} of {{total}}', done: job.done ?? 0, total: job.total ?? 0 }))}
            {job.state === 'done' &&
              t('languageAdmin.sync.state.done', { defaultValue: 'Done: {{done}} of {{total}}', done: job.done ?? 0, total: job.total ?? 0 })}
            {job.state === 'failed' && (
              <span className="text-red-700 dark:text-red-300">{t('languageAdmin.sync.state.failed', { defaultValue: 'Synchronisation failed' })}</span>
            )}
            {job.failed > 0 && (
              <span className="text-red-700 dark:text-red-300">
                {' · '}
                {t('languageAdmin.sync.failedCount', { defaultValue: '{{n}} failed', n: job.failed })}
              </span>
            )}
            {job.message && (
              <span className="block" title={job.message}>
                {job.message}
              </span>
            )}
          </span>
        )}
      </div>
    );
  };

  const numbers = language => {
    const s = stats[language.languageCode];
    if (!s) return { translated: '–', outdated: '–', manual: '–', manualOutdated: '–' };
    if (language.languageCode === SOURCE_LANGUAGE) return { translated: s.sourceKeys, outdated: '–', manual: s.manual, manualOutdated: '–' };
    return { translated: `${s.sourceKeys - s.missing} / ${s.sourceKeys}`, outdated: s.outdated, manual: s.manual, manualOutdated: s.manualOutdated };
  };

  return (
    <div className="space-y-3" style={{ paddingTop: '12px' }}>
      {error && (
        <Notice tone="danger" role="alert">
          {error === LOAD_FAILED
            ? t('languageAdmin.lang.error.load', { defaultValue: 'The languages could not be loaded.' })
            : error === 'i18n.translatorUnavailable'
              ? t('languageAdmin.sync.translatorUnavailable', { defaultValue: 'No machine translator is configured.' })
              : error}
        </Notice>
      )}
      {notice && (
        <Notice tone="info" role="status" onClose={() => setNotice(null)} closeLabel={t('languageAdmin.common.close', { defaultValue: 'Close' })}>
          {notice}
        </Notice>
      )}

      {form && (
        <SettingsSection
          title={form.id ? t('languageAdmin.common.edit', { defaultValue: 'Edit' }) : t('languageAdmin.lang.add', { defaultValue: 'Add language' })}
          help={
            !form.id
              ? t('languageAdmin.lang.addHint', { defaultValue: 'After saving, all texts are translated into the new language automatically.' })
              : undefined
          }
          body="pad"
        >
          <form onSubmit={submit}>
            <div className="cx-field-grid">
              <Field
                label={t('languageAdmin.lang.code', { defaultValue: 'Code' })}
                required
                hint={t('languageAdmin.lang.codeHint', { defaultValue: 'ISO code, e.g. es, fr, ja' })}
              >
                <input
                  className="cx-input cx-input--mono"
                  value={form.languageCode}
                  maxLength={10}
                  required
                  disabled={!!form.id}
                  onChange={e => setForm({ ...form, languageCode: e.target.value })}
                />
              </Field>
              <Field label={t('languageAdmin.lang.name', { defaultValue: 'Name' })} required>
                <input className="cx-input" value={form.languageName} required onChange={e => setForm({ ...form, languageName: e.target.value })} />
              </Field>
              {form.id && (
                <label className="flex items-center gap-2" style={{ fontSize: '12px', alignSelf: 'center' }}>
                  <input type="checkbox" checked={form.active} onChange={e => setForm({ ...form, active: e.target.checked })} />
                  {t('languageAdmin.lang.active', { defaultValue: 'Active' })}
                </label>
              )}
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
        title={t('languageAdmin.tab.languages', { defaultValue: 'Languages' })}
        help={
          <>
            {t('languageAdmin.lang.intro', {
              defaultValue: 'English is the source of all texts. A new language is translated by machine; manual corrections are kept and never overwritten.'
            })}{' '}
            {translator.available
              ? t('languageAdmin.lang.translatorReady', { defaultValue: 'Translator: {{model}}.', model: translator.model || '-' })
              : t('languageAdmin.sync.translatorUnavailable', { defaultValue: 'No machine translator is configured.' })}
          </>
        }
        body="flush"
        actions={
          <button type="button" className="cx-btn cx-btn--primary" onClick={() => setForm(form ? null : { ...EMPTY_FORM })}>
            {form ? <X size={13} /> : <Plus size={13} />}
            {form ? t('languageAdmin.common.cancel', { defaultValue: 'Cancel' }) : t('languageAdmin.lang.add', { defaultValue: 'Add language' })}
          </button>
        }
      >
        {loading && !languages.length ? (
          <Loading label={t('languageAdmin.lang.loading', { defaultValue: 'Loading languages…' })} />
        ) : (
          <div className="overflow-x-auto">
            <table className="cx-table" style={{ tableLayout: 'auto' }}>
              <caption className="sr-only">{t('languageAdmin.tab.languages', { defaultValue: 'Languages' })}</caption>
              <thead>
                <tr>
                  <th scope="col">{t('languageAdmin.lang.code', { defaultValue: 'Code' })}</th>
                  <th scope="col">{t('languageAdmin.lang.name', { defaultValue: 'Name' })}</th>
                  <th scope="col">{t('languageAdmin.lang.status', { defaultValue: 'Status' })}</th>
                  <th scope="col">{t('languageAdmin.lang.default', { defaultValue: 'Default' })}</th>
                  <th scope="col" style={{ textAlign: 'right' }}>
                    {t('languageAdmin.lang.translated', { defaultValue: 'Translated' })}
                  </th>
                  <th scope="col" style={{ textAlign: 'right' }}>
                    {t('languageAdmin.lang.outdated', { defaultValue: 'Outdated' })}
                  </th>
                  <th scope="col" style={{ textAlign: 'right' }}>
                    {t('languageAdmin.lang.manual', { defaultValue: 'Manual' })}
                  </th>
                  <th scope="col" style={{ textAlign: 'right' }}>
                    {t('languageAdmin.lang.manualOutdated', { defaultValue: 'Manual, source changed' })}
                  </th>
                  <th scope="col">{t('languageAdmin.sync.column', { defaultValue: 'Synchronisation' })}</th>
                  <th scope="col" style={{ textAlign: 'right' }}>
                    {t('languageAdmin.common.actions', { defaultValue: 'Actions' })}
                  </th>
                </tr>
              </thead>
              <tbody>
                {!languages.length && (
                  <tr>
                    <td colSpan={10}>
                      <CxEmpty title={t('languageAdmin.lang.none', { defaultValue: 'No languages registered.' })} />
                    </td>
                  </tr>
                )}
                {languages.map(language => {
                  const isSource = language.languageCode === SOURCE_LANGUAGE;
                  const n = numbers(language);
                  return (
                    <tr key={language.id}>
                      <td>
                        <span className="cx-mono">{language.languageCode}</span>
                      </td>
                      <td>
                        <span className="cx-table__name">{language.languageName}</span>
                      </td>
                      <td>
                        <Status tone={language.active ? 'ok' : 'idle'}>
                          {language.active
                            ? t('languageAdmin.lang.active', { defaultValue: 'Active' })
                            : t('languageAdmin.lang.inactive', { defaultValue: 'Inactive' })}
                        </Status>
                      </td>
                      <td>
                        <span className="inline-flex items-center gap-1">
                          {language.defaultLanguage ? (
                            <span className="cx-badge cx-badge--info cx-badge--sm">{t('languageAdmin.lang.default', { defaultValue: 'Default' })}</span>
                          ) : null}
                          {isSource && <span className="cx-badge cx-badge--sm">{t('languageAdmin.lang.source', { defaultValue: 'Source' })}</span>}
                        </span>
                      </td>
                      <td className="tabular-nums whitespace-nowrap" style={{ textAlign: 'right' }}>
                        {n.translated}
                      </td>
                      <td className="tabular-nums whitespace-nowrap" style={{ textAlign: 'right' }}>
                        {n.outdated}
                      </td>
                      <td className="tabular-nums whitespace-nowrap" style={{ textAlign: 'right' }}>
                        {n.manual}
                      </td>
                      <td className="tabular-nums whitespace-nowrap" style={{ textAlign: 'right' }}>
                        {n.manualOutdated > 0 ? <span className="cx-badge cx-badge--warn cx-badge--sm">{n.manualOutdated}</span> : n.manualOutdated}
                      </td>
                      <td>
                        {isSource ? (
                          <span className="cx-muted" style={{ fontSize: '12px' }}>
                            {t('languageAdmin.lang.sourceHint', { defaultValue: 'Source language' })}
                          </span>
                        ) : (
                          syncCell(language)
                        )}
                      </td>
                      <td className="whitespace-nowrap" style={{ textAlign: 'right' }}>
                        <span className="cx-table__actions">
                          {!language.defaultLanguage && (
                            <button
                              type="button"
                              className="cx-btn cx-btn--icon"
                              disabled={busy}
                              onClick={() => update(language, { defaultLanguage: true })}
                              title={t('languageAdmin.lang.setDefault', { defaultValue: 'Set as default' })}
                              aria-label={t('languageAdmin.lang.setDefault', { defaultValue: 'Set as default' })}
                            >
                              <Star size={13} />
                            </button>
                          )}
                          {!isSource && (
                            <button
                              type="button"
                              className="cx-btn cx-btn--icon"
                              disabled={busy}
                              onClick={() => update(language, { active: !language.active })}
                              title={
                                language.active
                                  ? t('languageAdmin.lang.deactivate', { defaultValue: 'Deactivate' })
                                  : t('languageAdmin.lang.activate', { defaultValue: 'Activate' })
                              }
                              aria-label={
                                language.active
                                  ? t('languageAdmin.lang.deactivate', { defaultValue: 'Deactivate' })
                                  : t('languageAdmin.lang.activate', { defaultValue: 'Activate' })
                              }
                            >
                              {language.active ? <X size={13} /> : <Check size={13} />}
                            </button>
                          )}
                          <button
                            type="button"
                            className="cx-btn cx-btn--icon"
                            disabled={busy}
                            onClick={() =>
                              setForm({
                                id: language.id,
                                languageCode: language.languageCode,
                                languageName: language.languageName,
                                active: language.active,
                                defaultLanguage: language.defaultLanguage
                              })
                            }
                            title={t('languageAdmin.common.edit', { defaultValue: 'Edit' })}
                            aria-label={t('languageAdmin.common.edit', { defaultValue: 'Edit' })}
                          >
                            <Pencil size={13} />
                          </button>
                          {!language.defaultLanguage && !isSource && (
                            <button
                              type="button"
                              className="cx-btn cx-btn--icon cx-btn--danger"
                              disabled={busy}
                              onClick={() => remove(language)}
                              title={t('languageAdmin.common.delete', { defaultValue: 'Delete' })}
                              aria-label={t('languageAdmin.common.delete', { defaultValue: 'Delete' })}
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SettingsSection>
    </div>
  );
};

export default LanguageOverview;

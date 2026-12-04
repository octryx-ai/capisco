import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Search, AlertTriangle, Undo2, ChevronLeft, ChevronRight, Save, X } from 'lucide-react';
import LanguageService from '../../../services/LanguageService';
import { Loading } from '../../ui';
import { CxEmpty, Notice } from '../../ui/SettingsSection';
import i18nAdminApi, { errorText } from './i18nAdminApi';
import { SOURCE_LANGUAGE } from './LanguageOverview';

const PAGE_SIZE = 50;
const DEBOUNCE_MS = 300;
/** Marker for a failed load; the sentence is chosen at render time, so loading never depends on t. */
const LOAD_FAILED = Symbol('load-failed');

/** Badge per status: small square badges, colour only where it means something. */
const BADGE = {
  machine: 'cx-badge cx-badge--sm cx-badge--info',
  manual: 'cx-badge cx-badge--sm cx-badge--warn',
  missing: 'cx-badge cx-badge--sm cx-badge--danger',
  source: 'cx-badge cx-badge--sm'
};

/** This page edits registered translations beside their English source with server-side search and pagination. Manual edits survive synchronisation and are flagged when the source changes. */
const TranslationManager = ({ initialLanguage = '', initialQuery = '' }) => {
  const { t } = useTranslation();
  const [languages, setLanguages] = useState([]);
  const [language, setLanguage] = useState('');
  const [stats, setStats] = useState(null);
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState(initialQuery);
  const [q, setQ] = useState(initialQuery.trim());
  const [page, setPage] = useState(0);
  const [data, setData] = useState({ rows: [], total: 0 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(null); // { key, value }
  const [savingKey, setSavingKey] = useState(null);
  const request = useRef(0);

  const isSource = language === SOURCE_LANGUAGE;

  useEffect(() => {
    LanguageService.getAllLanguages().then(list => {
      const all = list || [];
      setLanguages(all);
      const first = all.find(l => l.languageCode === initialLanguage) || all.find(l => l.languageCode !== SOURCE_LANGUAGE) || all[0];
      if (first) setLanguage(first.languageCode);
    });
  }, []);

  // Search waits until typing pauses; a new search starts at the first page.
  useEffect(() => {
    const timer = setTimeout(() => {
      const next = query.trim();
      if (next !== q) {
        setQ(next);
        setPage(0);
        setEditing(null);
      }
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query, q]);

  /** A new language or filter starts at the first page. English knows only "all" and "manual". */
  const changeLanguage = code => {
    setLanguage(code);
    if (code === SOURCE_LANGUAGE && filter !== 'all' && filter !== 'manual') setFilter('all');
    setPage(0);
    setEditing(null);
  };
  const changeFilter = id => {
    setFilter(id);
    setPage(0);
    setEditing(null);
  };

  const loadStats = useCallback(async () => {
    if (!language) return;
    try {
      setStats(await i18nAdminApi.stats(language));
    } catch {
      setStats(null);
    }
  }, [language]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const loadRows = useCallback(async () => {
    if (!language) return;
    const run = ++request.current;
    setLoading(true);
    try {
      const result = await i18nAdminApi.entries({ language, filter, q, page, size: PAGE_SIZE });
      if (run !== request.current) return;
      setData({ rows: result.rows || [], total: result.total || 0 });
      setError(null);
    } catch (err) {
      if (run !== request.current) return;
      setData({ rows: [], total: 0 });
      setError(errorText(err) || LOAD_FAILED);
    } finally {
      if (run === request.current) setLoading(false);
    }
  }, [language, filter, q, page]);

  useEffect(() => {
    loadRows();
  }, [loadRows]);

  const patchRow = (key, changes) => setData(prev => ({ ...prev, rows: prev.rows.map(r => (r.key === key ? { ...r, ...changes } : r)) }));

  const save = async () => {
    if (!editing) return;
    const value = editing.value;
    if (!value.trim()) {
      setError(t('languageAdmin.translations.error.empty', { defaultValue: 'A text cannot be empty.' }));
      return;
    }
    setSavingKey(editing.key);
    try {
      await i18nAdminApi.saveEntry(language, editing.key, value);
      patchRow(editing.key, isSource ? { source: value, value, status: 'manual', outdated: false } : { value, status: 'manual', outdated: false });
      setEditing(null);
      setError(null);
      loadStats();
    } catch (err) {
      const code = errorText(err);
      setError(
        code === 'i18n.helpMarkers'
          ? t('languageAdmin.translations.error.helpMarkers', {
              defaultValue:
                'Keep every numbered marker of the English text, in the same order: they show where bold text, links and code begin and end in the help page.'
            })
          : code === 'i18n.helpSourceInEditor'
            ? t('languageAdmin.translations.error.helpSourceInEditor', { defaultValue: 'The English text of a help page is written in the help editor.' })
            : code || t('languageAdmin.translations.error.save', { defaultValue: 'The text could not be saved.' })
      );
    } finally {
      setSavingKey(null);
    }
  };

  const release = async row => {
    setSavingKey(row.key);
    try {
      await i18nAdminApi.releaseEntry(language, row.key);
      patchRow(row.key, { status: 'machine' });
      setError(null);
      loadStats();
    } catch (err) {
      setError(errorText(err) || t('languageAdmin.translations.error.release', { defaultValue: 'The text could not be handed back.' }));
    } finally {
      setSavingKey(null);
    }
  };

  const onEditorKey = e => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setEditing(null);
    }
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      save();
    }
  };

  const chips = isSource
    ? [
        { id: 'all', label: t('languageAdmin.translations.filter.all', { defaultValue: 'All' }), count: stats?.sourceKeys },
        { id: 'manual', label: t('languageAdmin.translations.filter.manual', { defaultValue: 'Manual' }), count: stats?.manual }
      ]
    : [
        { id: 'all', label: t('languageAdmin.translations.filter.all', { defaultValue: 'All' }), count: stats?.sourceKeys },
        { id: 'missing', label: t('languageAdmin.translations.filter.missing', { defaultValue: 'Missing' }), count: stats?.missing },
        { id: 'outdated', label: t('languageAdmin.translations.filter.outdated', { defaultValue: 'Outdated' }), count: stats?.outdated },
        { id: 'machine', label: t('languageAdmin.translations.filter.machine', { defaultValue: 'Machine' }), count: stats?.machine },
        { id: 'manual', label: t('languageAdmin.translations.filter.manual', { defaultValue: 'Manual' }), count: stats?.manual },
        {
          id: 'manualOutdated',
          label: t('languageAdmin.translations.filter.manualOutdated', { defaultValue: 'Manual – source changed' }),
          count: stats?.manualOutdated
        }
      ];

  const statusLabel = status =>
    ({
      machine: t('languageAdmin.translations.status.machine', { defaultValue: 'machine' }),
      manual: t('languageAdmin.translations.status.manual', { defaultValue: 'manual' }),
      missing: t('languageAdmin.translations.status.missing', { defaultValue: 'missing' }),
      source: t('languageAdmin.translations.status.source', { defaultValue: 'source' })
    })[status] || status;

  const statusCell = row => (
    <span className="inline-flex flex-wrap items-center gap-1">
      <span className={BADGE[row.status] || BADGE.source}>{statusLabel(row.status)}</span>
      {row.outdated && row.status === 'manual' && !isSource && (
        <span
          className="inline-flex items-center gap-1 text-xs"
          style={{ color: 'var(--cs-warn-ink)' }}
          title={t('languageAdmin.translations.sourceChangedHint', {
            defaultValue: 'The English source changed after this text was written by hand. Please check it.'
          })}
        >
          <AlertTriangle size={12} /> {t('languageAdmin.translations.sourceChanged', { defaultValue: 'source changed' })}
        </span>
      )}
      {row.outdated && row.status !== 'manual' && (
        <span
          className="text-xs"
          style={{ color: 'var(--apb-muted)' }}
          title={t('languageAdmin.translations.outdatedHint', { defaultValue: 'The English source changed; the next synchronisation translates it again.' })}
        >
          {t('languageAdmin.translations.outdated', { defaultValue: 'outdated' })}
        </span>
      )}
      {row.updatedBy && row.status === 'manual' && (
        <span className="text-xs" style={{ color: 'var(--apb-muted)' }}>
          {row.updatedBy}
        </span>
      )}
    </span>
  );

  /** The editable cell: a click opens the editor, Ctrl+Enter saves, Escape cancels. */
  const editableCell = (row, text) => {
    if (editing?.key === row.key) {
      return (
        <div className="flex flex-col gap-1" style={{ minWidth: '16rem' }}>
          <textarea
            autoFocus
            className="cx-input w-full"
            rows={Math.min(8, Math.max(2, Math.ceil((editing.value || '').length / 60)))}
            value={editing.value}
            onChange={e => setEditing({ ...editing, value: e.target.value })}
            onKeyDown={onEditorKey}
            aria-label={t('languageAdmin.translations.editLabel', { defaultValue: 'Text for {{key}}', key: row.key })}
          />
          <div className="flex items-center gap-2">
            <button type="button" className="cx-btn cx-btn--primary" onClick={save} disabled={savingKey === row.key}>
              <Save size={13} /> {t('languageAdmin.common.save', { defaultValue: 'Save' })}
            </button>
            <button type="button" className="cx-btn" onClick={() => setEditing(null)}>
              <X size={13} /> {t('languageAdmin.common.cancel', { defaultValue: 'Cancel' })}
            </button>
            <span style={{ fontSize: '11px', color: 'var(--apb-muted)' }}>
              {t('languageAdmin.translations.editKeys', { defaultValue: 'Ctrl+Enter saves, Escape cancels' })}
            </span>
          </div>
        </div>
      );
    }
    return (
      <button
        type="button"
        className="w-full text-left"
        onMouseEnter={e => {
          e.currentTarget.style.background = 'var(--apb-hover)';
        }}
        onMouseLeave={e => {
          e.currentTarget.style.background = 'transparent';
        }}
        onClick={() => setEditing({ key: row.key, value: text || '' })}
        title={t('languageAdmin.translations.clickToEdit', { defaultValue: 'Click to edit' })}
        style={{
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
          padding: '2px 4px',
          margin: '-2px -4px',
          borderRadius: 'var(--apb-radius-sm)',
          border: 0,
          background: 'transparent',
          color: 'var(--apb-text)',
          fontSize: '12px'
        }}
      >
        {text ? (
          text
        ) : (
          <span className="italic" style={{ color: 'var(--apb-muted)' }}>
            {t('languageAdmin.translations.empty', { defaultValue: 'no translation yet' })}
          </span>
        )}
      </button>
    );
  };

  const usedIn = row => {
    const list = (row.usedIn || []).join(', ');
    return (
      <span className="block truncate" style={{ fontSize: '11px', color: 'var(--apb-muted)' }} title={list}>
        {list || '–'}
      </span>
    );
  };

  const from = data.total === 0 ? 0 : page * PAGE_SIZE + 1;
  const to = Math.min(data.total, (page + 1) * PAGE_SIZE);
  const columns = isSource ? 4 : 6;

  return (
    <div className="space-y-3" style={{ paddingTop: '12px' }}>
      {error && (
        <Notice tone="danger" role="alert">
          {error === LOAD_FAILED ? t('languageAdmin.translations.error.load', { defaultValue: 'The texts could not be loaded.' }) : error}
        </Notice>
      )}

      <div className="cx-table-card">
        <div className="flex flex-wrap items-center" style={{ gap: '8px', padding: '8px 12px', borderBottom: '1px solid var(--apb-border)' }}>
          <select
            className="cx-select"
            value={language}
            onChange={e => changeLanguage(e.target.value)}
            aria-label={t('languageAdmin.translations.language', { defaultValue: 'Language' })}
            title={t('languageAdmin.translations.language', { defaultValue: 'Language' })}
          >
            {languages.map(l => (
              <option key={l.languageCode} value={l.languageCode}>
                {l.languageName} ({l.languageCode})
                {l.languageCode === SOURCE_LANGUAGE ? ` – ${t('languageAdmin.lang.source', { defaultValue: 'Source' })}` : ''}
              </option>
            ))}
          </select>
          <div className="cx-search" style={{ flex: '1 1 16rem', maxWidth: '26rem' }}>
            <Search size={13} aria-hidden="true" />
            <input
              type="search"
              style={{ width: '100%' }}
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder={t('languageAdmin.translations.searchPlaceholder', { defaultValue: 'Search key, English text or translation…' })}
              aria-label={t('languageAdmin.translations.search', { defaultValue: 'Search' })}
            />
          </div>
          <div className="cx-seg" role="group" aria-label={t('languageAdmin.translations.filter.label', { defaultValue: 'Filter' })}>
            {chips.map(chip => (
              <button key={chip.id} type="button" aria-pressed={filter === chip.id} onClick={() => changeFilter(chip.id)}>
                {chip.label}
                {chip.count !== undefined && chip.count !== null ? (
                  <span className="tabular-nums" style={{ marginLeft: '5px', opacity: 0.75 }}>
                    {chip.count}
                  </span>
                ) : null}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="cx-table" style={{ minWidth: '900px' }}>
            <caption className="sr-only">{t('languageAdmin.tab.translations', { defaultValue: 'Translations' })}</caption>
            <colgroup>
              <col style={{ width: isSource ? '28%' : '20%' }} />
              <col />
              {!isSource && <col />}
              <col style={{ width: '150px' }} />
              <col style={{ width: '14%' }} />
              {!isSource && <col style={{ width: '104px' }} />}
            </colgroup>
            <thead>
              <tr>
                <th scope="col">{t('languageAdmin.translations.col.key', { defaultValue: 'Key' })}</th>
                <th scope="col">{t('languageAdmin.translations.col.english', { defaultValue: 'English' })}</th>
                {!isSource && <th scope="col">{t('languageAdmin.translations.col.translation', { defaultValue: 'Translation' })}</th>}
                <th scope="col">{t('languageAdmin.translations.col.status', { defaultValue: 'Status' })}</th>
                <th scope="col">{t('languageAdmin.translations.col.usedIn', { defaultValue: 'Used in' })}</th>
                {!isSource && (
                  <th scope="col" style={{ textAlign: 'right' }}>
                    {t('languageAdmin.common.actions', { defaultValue: 'Actions' })}
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {loading && !data.rows.length && (
                <tr>
                  <td colSpan={columns}>
                    <Loading inline label={t('languageAdmin.translations.loading', { defaultValue: 'Loading texts…' })} />
                  </td>
                </tr>
              )}
              {!loading && !data.rows.length && (
                <tr>
                  <td colSpan={columns}>
                    <CxEmpty title={t('languageAdmin.translations.none', { defaultValue: 'No texts match.' })} />
                  </td>
                </tr>
              )}
              {data.rows.map(row => (
                <tr key={row.key}>
                  <td style={{ verticalAlign: 'top', wordBreak: 'break-all' }}>
                    <span className="cx-mono" style={{ fontSize: '11px', color: 'var(--apb-muted)' }}>
                      {row.key}
                    </span>
                  </td>
                  <td style={{ verticalAlign: 'top' }}>
                    {isSource ? (
                      editableCell(row, row.source ?? row.value)
                    ) : (
                      <span style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{row.source}</span>
                    )}
                  </td>
                  {!isSource && <td style={{ verticalAlign: 'top' }}>{editableCell(row, row.value)}</td>}
                  <td style={{ verticalAlign: 'top' }}>{statusCell(row)}</td>
                  <td style={{ verticalAlign: 'top' }}>{usedIn(row)}</td>
                  {!isSource && (
                    <td style={{ verticalAlign: 'top', textAlign: 'right' }}>
                      {row.status === 'manual' && (
                        <button
                          type="button"
                          className="cx-btn"
                          disabled={savingKey === row.key}
                          onClick={() => release(row)}
                          title={t('languageAdmin.translations.release', { defaultValue: 'Hand back to the machine translation' })}
                        >
                          <Undo2 size={13} /> {t('languageAdmin.translations.releaseButton', { defaultValue: 'Release' })}
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div
          className="flex items-center justify-between"
          style={{ gap: '8px', padding: '8px 12px', borderTop: '1px solid var(--apb-border)', fontSize: '12px' }}
        >
          <span className="tabular-nums" style={{ color: 'var(--apb-muted)' }}>
            {t('languageAdmin.translations.range', { defaultValue: '{{from}}–{{to}} of {{total}}', from, to, total: data.total })}
          </span>
          <span className="inline-flex" style={{ gap: '4px' }}>
            <button
              type="button"
              className="cx-btn cx-btn--icon"
              onClick={() => setPage(p => Math.max(0, p - 1))}
              disabled={page === 0 || loading}
              aria-label={t('languageAdmin.translations.prev', { defaultValue: 'Previous page' })}
            >
              <ChevronLeft size={13} />
            </button>
            <button
              type="button"
              className="cx-btn cx-btn--icon"
              onClick={() => setPage(p => p + 1)}
              disabled={to >= data.total || loading}
              aria-label={t('languageAdmin.translations.next', { defaultValue: 'Next page' })}
            >
              <ChevronRight size={13} />
            </button>
          </span>
        </div>
      </div>
    </div>
  );
};

export default TranslationManager;

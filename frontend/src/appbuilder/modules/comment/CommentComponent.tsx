import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Trash2, Send } from 'lucide-react';
import { ComponentRenderProps } from '../registry';
import { getBackendUrl, getAuthHeaders } from '../../utils/backend';
import { resolveI18n, substituteVars, substituteVarsInTitle, hasUnresolvedVars } from '../../utils/textResolve';
import { serverError } from '../../utils/serverError';
import { sqlForVars, datasetFetch } from '../../utils/registeredQuery';
import { DATA_CHANGED_EVENT } from '../../utils/pageDataRefresh';

/**
 * Comment history for a business object.
 *
 * Two sources, deliberately marked as separate:
 *  - imported history: read-only via dataset + query (properties.dataset/query)
 *  - this application: its own notes via /api/notes, identified by the same
 *    key pair (entityKey/entityValue)
 *
 * Only the user's own notes can be deleted - the imported history is untouched.
 */
interface Entry {
  id: string;
  text: string;
  authorName: string;
  timestamp: string;
  fromExternalSystem: boolean;
  /** Where an imported entry comes from (sourceField of the row, else sourceLabel). */
  source?: string;
}

const time = (value: any): string => {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
};

export const CommentComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const [selectedRow, setSelectedRow] = useState<any>(null);
  const [external, setExternal] = useState<Entry[]>([]);
  const [own, setOwn] = useState<Entry[]>([]);
  const [draftText, setDraftText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoadingState] = useState(false);

  const listenTo = component.properties?.listenTo || 'capiscoSelectedRow';
  const entityKey = component.properties?.entityKey || '';
  const deletable = component.properties?.deletable !== 'false';
  const sourceField = String(component.properties?.sourceField || 'source');
  const defaultSource = resolveI18n(component.properties?.sourceLabel, t) || t('comment.externalSource', { defaultValue: 'External system' });

  useEffect(() => {
    const read = () => setSelectedRow((window as any)[listenTo] || null);
    read();
    const handler = () => read();
    document.addEventListener('row-selected', handler);
    const interval = setInterval(read, 1000);
    return () => {
      document.removeEventListener('row-selected', handler);
      clearInterval(interval);
    };
  }, [listenTo]);

  // The value the comments hang off (e.g. the record id from the URL)
  const entityValue = useMemo(() => {
    const template = component.properties?.entityValue || '';
    if (!template) return '';
    return hasUnresolvedVars(template, selectedRow) ? '' : substituteVars(template, selectedRow).trim();
  }, [component.properties?.entityValue, selectedRow]);

  const loadOwn = useCallback(async () => {
    if (!entityKey || !entityValue) {
      setOwn([]);
      return;
    }
    try {
      const url = `${getBackendUrl()}/api/notes?key=${encodeURIComponent(entityKey)}&value=${encodeURIComponent(entityValue)}`;
      const resp = await fetch(url, { headers: getAuthHeaders(true), credentials: 'include' });
      if (!resp.ok) throw await serverError(resp);
      const rows = await resp.json();
      setOwn(
        (Array.isArray(rows) ? rows : []).map((r: any) => ({
          id: `note-${r.id}`,
          text: r.text,
          authorName: r.author || '',
          timestamp: time(r.createdAt),
          fromExternalSystem: false
        }))
      );
    } catch (err) {
      setError(t('comment.loadNotesError', { defaultValue: 'Failed to load notes: ' }) + (err instanceof Error ? err.message : String(err)));
    }
  }, [entityKey, entityValue, t]);

  const loadExternal = useCallback(async () => {
    const datasetId = component.properties?.dataset;
    const query = component.properties?.query;
    if (!datasetId || !query || hasUnresolvedVars(query, selectedRow)) {
      setExternal([]);
      return;
    }
    try {
      setLoadingState(true);
      const resp = await datasetFetch(`${getBackendUrl()}/api/datasets/${datasetId}/query`, {
        method: 'POST',
        headers: { ...getAuthHeaders(true), 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: sqlForVars(query, selectedRow), limit: 200 }),
        credentials: 'include'
      });
      if (!resp.ok) throw await serverError(resp);
      const result = await resp.json();
      setExternal(
        (result.rows || []).map((r: any, i: number) => ({
          id: `external-${i}`,
          text: r.text ?? r.commenttext ?? '',
          authorName: r.authorName ?? r.author ?? r.loginname ?? '',
          timestamp: time(r.timestamp ?? r.createdon ?? r.created_at),
          fromExternalSystem: true,
          source: String(r[sourceField] ?? '').trim() || defaultSource
        }))
      );
    } catch (err) {
      setError(t('comment.loadHistoryError', { defaultValue: 'Failed to load history: ' }) + (err instanceof Error ? err.message : String(err)));
    } finally {
      setLoadingState(false);
    }
  }, [component.properties?.dataset, component.properties?.query, selectedRow, t, sourceField, defaultSource]);

  useEffect(() => {
    if (editMode) return;
    loadExternal();
    loadOwn();
    // A form or workflow that wrote a note reloads the history (data-changed, see utils/pageDataRefresh)
    const reload = () => {
      loadExternal();
      loadOwn();
    };
    document.addEventListener(DATA_CHANGED_EVENT, reload);
    return () => document.removeEventListener(DATA_CHANGED_EVENT, reload);
  }, [editMode, loadExternal, loadOwn]);

  const save = async () => {
    if (!draftText.trim() || !entityKey || !entityValue) return;
    try {
      const resp = await fetch(`${getBackendUrl()}/api/notes`, {
        method: 'POST',
        headers: { ...getAuthHeaders(true), 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: entityKey, value: entityValue, text: draftText.trim() }),
        credentials: 'include'
      });
      if (!resp.ok) throw await serverError(resp);
      setDraftText('');
      setError(null);
      await loadOwn();
    } catch (err) {
      setError(t('comment.saveNoteError', { defaultValue: 'Failed to save note: ' }) + (err instanceof Error ? err.message : String(err)));
    }
  };

  const remove = async (id: string) => {
    try {
      const resp = await fetch(`${getBackendUrl()}/api/notes/${id.replace('note-', '')}`, {
        method: 'DELETE',
        headers: getAuthHeaders(true),
        credentials: 'include'
      });
      if (!resp.ok) throw await serverError(resp);
      await loadOwn();
    } catch (err) {
      setError(t('comment.deleteNoteError', { defaultValue: 'Failed to delete note: ' }) + (err instanceof Error ? err.message : String(err)));
    }
  };

  const entries = useMemo(() => [...own, ...external].sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1)), [own, external]);
  const title = substituteVarsInTitle(resolveI18n(component.content, t), selectedRow);

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {title && <div style={{ fontSize: '14px', fontWeight: 600, padding: '8px 10px', color: 'var(--apb-heading, #16181d)' }}>{title}</div>}

      {error && <div style={{ padding: '6px 10px', fontSize: '12px', color: 'var(--cs-danger-ink)' }}>{error}</div>}

      <div style={{ flex: 1, overflowY: 'auto', padding: '0 10px' }}>
        {loading && (
          <div style={{ fontSize: '12px', color: 'var(--apb-muted, #656c7a)' }}>{t('comment.loadingHistory', { defaultValue: 'Loading history...' })}</div>
        )}
        {!loading && entries.length === 0 && (
          <div style={{ fontSize: '14px', color: 'var(--apb-muted, #656c7a)' }}>
            {entityValue ? t('comment.noComments', { defaultValue: 'No comments yet' }) : t('table.selectRow', { defaultValue: 'Please select a row' })}
          </div>
        )}
        {entries.map(entry => (
          <div
            key={entry.id}
            style={{
              borderBottom: '1px solid var(--apb-border-row)',
              padding: '8px 0',
              display: 'flex',
              gap: '8px',
              alignItems: 'flex-start'
            }}
          >
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: '14px', color: 'var(--apb-heading, #16181d)', whiteSpace: 'pre-wrap' }}>{entry.text}</div>
              <div style={{ fontSize: '11px', color: 'var(--apb-muted, #656c7a)', marginTop: '2px' }}>
                {entry.authorName} · {entry.timestamp}
                {entry.fromExternalSystem && (
                  <span
                    style={{
                      marginLeft: '6px',
                      padding: '0 5px',
                      borderRadius: 'var(--apb-radius)',
                      background: 'var(--apb-surface-alt, #f3f4f6)',
                      color: 'var(--apb-muted, #656c7a)'
                    }}
                  >
                    {entry.source}
                  </span>
                )}
              </div>
            </div>
            {deletable && !entry.fromExternalSystem && (
              <button
                onClick={() => remove(entry.id)}
                title={t('comment.deleteNote', { defaultValue: 'Delete note' })}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--apb-muted, #656c7a)' }}
              >
                <Trash2 size={14} />
              </button>
            )}
          </div>
        ))}
      </div>

      {entityValue && (
        <div style={{ display: 'flex', gap: '6px', padding: '8px 10px', borderTop: '1px solid var(--apb-border, #e8e9ec)' }}>
          <input
            type="text"
            value={draftText}
            onChange={e => setDraftText(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') save();
            }}
            placeholder={t('comment.addNote', { defaultValue: 'Add a note...' })}
            style={{ flex: 1, padding: '5px 8px', border: '1px solid var(--apb-border, #e8e9ec)', borderRadius: 'var(--apb-radius-sm)', fontSize: '14px' }}
          />
          <button
            onClick={save}
            disabled={!draftText.trim()}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              padding: '5px 10px',
              border: 'none',
              borderRadius: 'var(--apb-radius-sm)',
              fontSize: '14px',
              background: draftText.trim() ? 'var(--cs-accent)' : 'var(--apb-surface-alt)',
              color: draftText.trim() ? 'var(--cs-on-accent, #fff)' : 'var(--apb-placeholder)',
              cursor: draftText.trim() ? 'pointer' : 'not-allowed'
            }}
          >
            <Send size={13} /> {t('common.save', { defaultValue: 'Save' })}
          </button>
        </div>
      )}
    </div>
  );
};

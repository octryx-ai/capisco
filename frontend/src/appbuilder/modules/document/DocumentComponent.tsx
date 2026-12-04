import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, Trash2, Upload } from 'lucide-react';
import { ComponentRenderProps } from '../registry';
import { getBackendUrl, getAuthHeaders } from '../../utils/backend';
import { resolveI18n, substituteVars, substituteVarsInTitle, hasUnresolvedVars } from '../../utils/textResolve';
import { serverError } from '../../utils/serverError';

/** File attachments for a business object. The reference is the same key pair as for the comments. */
interface Anhang {
  id: number;
  filename: string;
  sizeBytes: number;
  uploadedBy: string;
  uploadedAt: string;
}

const size = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
};

const time = (value: string): string => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
};

export const DocumentComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const [selectedRow, setSelectedRow] = useState<any>(null);
  const [attachments, setAttachments] = useState<Anhang[]>([]);
  const [error, setError] = useState<string | null>(null);
  const fileField = useRef<HTMLInputElement>(null);

  const listenTo = component.properties?.listenTo || 'capiscoSelectedRow';
  const entityKey = component.properties?.entityKey || '';
  const deletable = component.properties?.deletable !== 'false';
  const showUpload = component.properties?.showUploadButton !== 'false';
  const allowed = (component.properties?.allowedExtensions || '')
    .split(',').map((e: string) => e.trim().toLowerCase()).filter(Boolean);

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

  const entityValue = useMemo(() => {
    const template = component.properties?.entityValue || '';
    if (!template) return '';
    return hasUnresolvedVars(template, selectedRow) ? '' : substituteVars(template, selectedRow).trim();
  }, [component.properties?.entityValue, selectedRow]);

  const load = useCallback(async () => {
    if (!entityKey || !entityValue) { setAttachments([]); return; }
    try {
      const url = `${getBackendUrl()}/api/attachments?key=${encodeURIComponent(entityKey)}&value=${encodeURIComponent(entityValue)}`;
      const resp = await fetch(url, { headers: getAuthHeaders(true), credentials: 'include' });
      if (!resp.ok) throw await serverError(resp);
      setAttachments(await resp.json());
      setError(null);
    } catch (err) {
      setError(t('document.loadError', { defaultValue: 'Failed to load attachments: ' }) + (err instanceof Error ? err.message : String(err)));
    }
  }, [entityKey, entityValue, t]);

  useEffect(() => { if (!editMode) load(); }, [editMode, load]);

  const upload = async (file: File) => {
    const extension = file.name.includes('.') ? file.name.split('.').pop()!.toLowerCase() : '';
    if (allowed.length > 0 && !allowed.includes(extension)) {
      setError(t('document.invalidFileType', { defaultValue: 'Only the following file types are allowed: {{types}}', types: allowed.join(', ') }));
      return;
    }
    try {
      const payload = new FormData();
      payload.append('key', entityKey);
      payload.append('value', entityValue);
      payload.append('file', file);
      const resp = await fetch(`${getBackendUrl()}/api/attachments`, {
        method: 'POST', headers: getAuthHeaders(false), body: payload, credentials: 'include'
      });
      if (!resp.ok) {
        const body = await resp.json().catch(() => null);
        throw new Error(body?.error || `Status ${resp.status}`);
      }
      setError(null);
      await load();
    } catch (err) {
      setError(t('document.uploadError', { defaultValue: 'Upload failed: ' }) + (err instanceof Error ? err.message : String(err)));
    }
  };

  const downloadFile = async (anhang: Anhang) => {
    try {
      const resp = await fetch(`${getBackendUrl()}/api/attachments/${anhang.id}/content`, {
        headers: getAuthHeaders(true), credentials: 'include'
      });
      if (!resp.ok) throw await serverError(resp);
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = anhang.filename;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(t('document.downloadError', { defaultValue: 'Download failed: ' }) + (err instanceof Error ? err.message : String(err)));
    }
  };

  const remove = async (anhang: Anhang) => {
    try {
      const resp = await fetch(`${getBackendUrl()}/api/attachments/${anhang.id}`, {
        method: 'DELETE', headers: getAuthHeaders(true), credentials: 'include'
      });
      if (!resp.ok) throw await serverError(resp);
      await load();
    } catch (err) {
      setError(t('document.deleteError', { defaultValue: 'Delete failed: ' }) + (err instanceof Error ? err.message : String(err)));
    }
  };

  const title = substituteVarsInTitle(resolveI18n(component.content, t), selectedRow);

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {title && <div style={{ fontSize: '14px', fontWeight: 600, padding: '8px 10px', color: 'var(--apb-heading, #16181d)' }}>{title}</div>}
      {error && <div style={{ padding: '6px 10px', fontSize: '12px', color: 'var(--cs-danger-ink)' }}>{error}</div>}

      <div style={{ flex: 1, overflowY: 'auto', padding: '0 10px' }}>
        {attachments.length === 0 && (
          <div style={{ fontSize: '14px', color: 'var(--apb-muted, #656c7a)' }}>
            {entityValue
              ? t('document.noAttachments', { defaultValue: 'No attachments' })
              : t('table.selectRow', { defaultValue: 'Please select a row' })}
          </div>
        )}
        {attachments.map(anhang => (
          <div key={anhang.id} style={{
            display: 'flex', alignItems: 'center', gap: '8px',
            padding: '6px 0', borderBottom: '1px solid var(--apb-border-row)'
          }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: '14px', color: 'var(--apb-heading, #16181d)', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {anhang.filename}
              </div>
              <div style={{ fontSize: '11px', color: 'var(--apb-muted, #656c7a)' }}>
                {size(anhang.sizeBytes)} · {anhang.uploadedBy} · {time(anhang.uploadedAt)}
              </div>
            </div>
            <button onClick={() => downloadFile(anhang)} title={t('document.download', { defaultValue: 'Download' })}
                    style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--apb-primary, #2f5ba8)' }}>
              <Download size={14} />
            </button>
            {deletable && (
              <button onClick={() => remove(anhang)} title={t('document.delete', { defaultValue: 'Delete' })}
                      style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--apb-muted, #656c7a)' }}>
                <Trash2 size={14} />
              </button>
            )}
          </div>
        ))}
      </div>

      {showUpload && entityValue && (
        <div style={{ padding: '8px 10px', borderTop: '1px solid var(--apb-border, #e8e9ec)' }}>
          <input
            ref={fileField}
            type="file"
            style={{ display: 'none' }}
            onChange={(e) => { const file = e.target.files?.[0]; if (file) upload(file); e.target.value = ''; }}
          />
          <button
            onClick={() => fileField.current?.click()}
            style={{
              color: 'var(--apb-text, #4a5058)', display: 'flex', alignItems: 'center', gap: '5px', padding: '5px 10px',
              border: '1px solid var(--apb-border, #e8e9ec)', borderRadius: 'var(--apb-radius-sm)', background: 'var(--apb-surface, #ffffff)',
              fontSize: '14px', cursor: 'pointer'
            }}
          >
            <Upload size={13} /> {t('document.addFile', { defaultValue: 'Add file' })}
          </button>
        </div>
      )}
    </div>
  );
};

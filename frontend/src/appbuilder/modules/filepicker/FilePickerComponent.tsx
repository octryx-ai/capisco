import React, { useState, useRef, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Paperclip, X } from 'lucide-react';
import { ComponentRenderProps } from '../registry';
import { resolveI18n } from '../../utils/textResolve';

/**
 * File selection without upload: the selection is only exposed in the state; transporting it (an endpoint)
 * is the business of a downstream action. The file names are published as the bindable value (as a string
 * the array becomes a comma-separated list).
 */
const publishSelection = (componentId: string, stateName: string | undefined, names: string[], files: File[]) => {
  const w = window as any;
  w.appBuilderInputs = { ...(w.appBuilderInputs || {}), [componentId]: names };
  w.appBuilderActionInputs = { ...(w.appBuilderActionInputs || {}), [componentId]: names };
  w.appBuilderInputFiles = { ...(w.appBuilderInputFiles || {}), [componentId]: files };
  if (stateName) {
    w.appBuilderInputs[stateName] = names;
    w.appBuilderActionInputs[stateName] = names;
    w.appBuilderInputFiles[stateName] = files;
  }
  document.dispatchEvent(
    new CustomEvent('appbuilder-input-changed', {
      detail: { componentId, name: stateName || componentId, value: names, files }
    })
  );
};

const formatSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const FilePickerComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const p = component.properties || {};
  const stateName = (p.stateName as string) || undefined;
  const required = p.required === true || p.required === 'true';
  const disabled = p.disabled === true || p.disabled === 'true';
  const multiple = p.multiple === true || p.multiple === 'true';
  const maxFiles = Number(p.maxFiles) > 0 ? Number(p.maxFiles) : 0;
  const maxSizeMb = Number(p.maxSizeMb) > 0 ? Number(p.maxSizeMb) : 0;

  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);

  const commit = useCallback(
    (picked: File[]) => {
      setTouched(true);
      if (maxFiles > 0 && picked.length > maxFiles) {
        setError(t('widget.filepicker.maxFiles', { defaultValue: 'At most {{n}} file(s) allowed.', n: maxFiles }));
        return;
      }
      if (maxSizeMb > 0) {
        const tooBig = picked.find(f => f.size > maxSizeMb * 1024 * 1024);
        if (tooBig) {
          setError(
            t('widget.filepicker.tooBig', {
              defaultValue: '"{{name}}" exceeds {{size}} MB.',
              name: tooBig.name,
              size: maxSizeMb
            })
          );
          return;
        }
      }
      setError(null);
      setFiles(picked);
      publishSelection(
        component.id,
        stateName,
        picked.map(f => f.name),
        picked
      );
    },
    [component.id, stateName, maxFiles, maxSizeMb]
  );

  const clear = () => {
    setFiles([]);
    setError(null);
    if (inputRef.current) inputRef.current.value = '';
    publishSelection(component.id, stateName, [], []);
  };

  const label = resolveI18n(p.label, t);
  const help = resolveI18n(p.helpText, t);
  const buttonLabel =
    resolveI18n(p.buttonLabel, t) ||
    (multiple ? t('widget.filepicker.chooseFiles', { defaultValue: 'Choose files' }) : t('widget.filepicker.chooseFile', { defaultValue: 'Choose file' }));
  const invalid = required && touched && !editMode && files.length === 0;

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '6px' }}>
      {label && (
        <label style={{ fontSize: '12px', fontWeight: 500, color: 'var(--apb-text, #4a5058)' }}>
          {label}
          {required && <span style={{ color: 'var(--cs-danger-ink)' }}> *</span>}
        </label>
      )}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <button
          type="button"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '6px 12px',
            fontSize: '14px',
            color: 'var(--apb-text, #4a5058)',
            backgroundColor: 'var(--apb-surface-sunken, #f9fafb)',
            border: `1px solid ${invalid ? 'var(--cs-danger)' : 'var(--apb-border-field)'}`,
            borderRadius: 'var(--apb-radius-sm)',
            cursor: disabled ? 'default' : 'pointer'
          }}
        >
          <Paperclip size={14} />
          {buttonLabel}
        </button>
        {files.length > 0 && (
          <button
            type="button"
            onClick={clear}
            title={t('widget.filepicker.clear', { defaultValue: 'Clear the selection' })}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              background: 'none',
              border: 'none',
              color: 'var(--apb-muted, #656c7a)',
              cursor: 'pointer',
              padding: '2px'
            }}
          >
            <X size={14} />
          </button>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        multiple={multiple}
        accept={p.accept || undefined}
        disabled={disabled}
        onChange={e => commit(Array.from(e.target.files || []))}
        style={{ display: 'none' }}
      />
      {files.length > 0 ? (
        <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '2px' }}>
          {files.map((f, i) => (
            <li
              key={`${f.name}-${i}`}
              style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', fontSize: '12px', color: 'var(--apb-text, #4a5058)' }}
            >
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span>
              <span style={{ color: 'var(--apb-muted, #656c7a)', whiteSpace: 'nowrap' }}>{formatSize(f.size)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <span style={{ fontSize: '12px', color: 'var(--apb-muted, #656c7a)' }}>
          {editMode
            ? t('widget.filepicker.noneYetSample', { defaultValue: 'No file chosen yet (sample view)' })
            : t('widget.filepicker.noneChosen', { defaultValue: 'No file chosen' })}
        </span>
      )}
      {error ? (
        <span style={{ fontSize: '11px', color: 'var(--cs-danger-ink)' }}>{error}</span>
      ) : invalid ? (
        <span style={{ fontSize: '11px', color: 'var(--cs-danger-ink)' }}>{t('widget.selectionRequired', { defaultValue: 'Selection required' })}</span>
      ) : help ? (
        <span style={{ fontSize: '11px', color: 'var(--apb-muted, #656c7a)' }}>{help}</span>
      ) : null}
    </div>
  );
};

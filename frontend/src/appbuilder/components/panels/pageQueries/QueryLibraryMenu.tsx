import React, { useCallback, useEffect, useState } from 'react';
import { Check, Database, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { deleteTemplate, findByName, listTemplates, updateTemplate, type QueryTemplate } from './queryLibraryApi';
import './queryLibrary.css';

type RowMode = { id: number; kind: 'rename'; value: string } | { id: number; kind: 'delete' } | null;

/**
 * "From library" and "+ Query": the two ways to start a page query; the menu adopts, renames or deletes library templates.
 * The list reloads on every opening, so a template just saved from a query shows up.
 */
export const QueryLibraryMenu: React.FC<{ onAdd: () => void; onApply: (template: QueryTemplate) => void }> = ({ onAdd, onApply }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [library, setLibrary] = useState<QueryTemplate[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [row, setRow] = useState<RowMode>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setLibrary(await listTemplates());
      setError(null);
    } catch (e) {
      setLibrary([]);
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) {
      setRow(null);
      return;
    }
    void load();
  }, [open, load]);

  const rename = async (template: QueryTemplate, value: string) => {
    const name = value.trim();
    if (!name || name === template.name) {
      setRow(null);
      return;
    }
    const clash = findByName(library, name);
    if (clash && clash.id !== template.id) {
      setError(t('queryLibrary.nameTaken', { defaultValue: 'A template named "{{name}}" already exists.', name }));
      return;
    }
    try {
      await updateTemplate(template.id, { name, description: template.description ?? null, datasetId: template.datasetId ?? null, sql: template.sql ?? null });
      setRow(null);
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const remove = async (template: QueryTemplate) => {
    try {
      await deleteTemplate(template.id);
      setRow(null);
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="apb-pq-actions">
      <button
        type="button"
        className="apb-prop-button"
        aria-expanded={open}
        onClick={() => setOpen(current => !current)}
        title={t('editor.fromLibraryTitle', { defaultValue: 'Adopt a template from the query library' })}
      >
        <Database size={14} aria-hidden="true" /> {t('editor.fromLibrary', { defaultValue: 'From library' })}
      </button>
      <button type="button" className="apb-prop-button" onClick={onAdd} title={t('editor.newQueryTitle', { defaultValue: 'Create empty query' })}>
        <Plus size={14} aria-hidden="true" /> {t('editor.queryButton', { defaultValue: 'Query' })}
      </button>
      {open && (
        <div
          className="apb-pq-library"
          role="dialog"
          aria-label={t('queryLibrary.title', { defaultValue: 'Query library' })}
          onKeyDown={e => {
            if (e.key === 'Escape' && !row) setOpen(false);
          }}
        >
          {error && (
            <p role="alert" className="apb-pq-lib__error">
              {error}
            </p>
          )}
          {loading && library.length === 0 && <p className="apb-prop-note">{t('queryLibrary.loading', { defaultValue: 'Loading templates…' })}</p>}
          {!loading && library.length === 0 && !error && (
            <p className="apb-prop-note">{t('queryLibrary.empty', { defaultValue: 'No templates yet. Save a page query to the library from its row.' })}</p>
          )}
          {library.length > 0 && (
            <ul className="apb-pq-lib__list">
              {library.map(template => {
                const editing = row?.id === template.id ? row : null;
                if (editing?.kind === 'rename') {
                  return (
                    <li key={template.id} className="apb-pq-lib__row apb-pq-lib__row--edit">
                      <input
                        autoFocus
                        className="apb-pq-lib__input"
                        value={editing.value}
                        aria-label={t('queryLibrary.newName', { defaultValue: 'New name' })}
                        onChange={e => setRow({ ...editing, value: e.target.value })}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void rename(template, editing.value);
                          }
                          if (e.key === 'Escape') {
                            e.stopPropagation();
                            setRow(null);
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="apb-props-iconbutton"
                        onClick={() => void rename(template, editing.value)}
                        title={t('queryLibrary.saveName', { defaultValue: 'Save name' })}
                        aria-label={t('queryLibrary.saveName', { defaultValue: 'Save name' })}
                      >
                        <Check size={13} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="apb-props-iconbutton"
                        onClick={() => setRow(null)}
                        title={t('queryLibrary.cancel', { defaultValue: 'Cancel' })}
                        aria-label={t('queryLibrary.cancel', { defaultValue: 'Cancel' })}
                      >
                        <X size={13} aria-hidden="true" />
                      </button>
                    </li>
                  );
                }
                if (editing?.kind === 'delete') {
                  return (
                    <li key={template.id} className="apb-pq-lib__row apb-pq-lib__row--confirm">
                      <span className="apb-pq-lib__question">
                        {t('queryLibrary.deleteQuestion', { defaultValue: 'Delete "{{name}}"? Pages that adopted it keep their copy.', name: template.name })}
                      </span>
                      <span className="apb-pq-lib__confirm">
                        <button type="button" className="apb-prop-button apb-pq-lib__danger" onClick={() => void remove(template)}>
                          {t('queryLibrary.delete', { defaultValue: 'Delete' })}
                        </button>
                        <button type="button" className="apb-prop-button" onClick={() => setRow(null)}>
                          {t('queryLibrary.cancel', { defaultValue: 'Cancel' })}
                        </button>
                      </span>
                    </li>
                  );
                }
                return (
                  <li key={template.id} className="apb-pq-lib__row">
                    <button
                      type="button"
                      className="apb-pq-library__item"
                      title={t('queryLibrary.adopt', { defaultValue: 'Add as a page query' })}
                      onClick={() => {
                        onApply(template);
                        setOpen(false);
                      }}
                    >
                      <span className="apb-pq-library__name">{template.name}</span>
                      {template.description && <span className="apb-prop-field__hint">{template.description}</span>}
                    </button>
                    <span className="apb-pq-lib__tools">
                      <button
                        type="button"
                        className="apb-props-iconbutton"
                        onClick={() => {
                          setError(null);
                          setRow({ id: template.id, kind: 'rename', value: template.name });
                        }}
                        title={t('queryLibrary.rename', { defaultValue: 'Rename' })}
                        aria-label={t('queryLibrary.renameN', { defaultValue: 'Rename {{name}}', name: template.name })}
                      >
                        <Pencil size={12} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="apb-props-iconbutton apb-prop-link--danger"
                        onClick={() => {
                          setError(null);
                          setRow({ id: template.id, kind: 'delete' });
                        }}
                        title={t('queryLibrary.delete', { defaultValue: 'Delete' })}
                        aria-label={t('queryLibrary.deleteN', { defaultValue: 'Delete {{name}}', name: template.name })}
                      >
                        <Trash2 size={12} aria-hidden="true" />
                      </button>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};

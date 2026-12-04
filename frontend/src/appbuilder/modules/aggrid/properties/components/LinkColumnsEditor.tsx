import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2, Link as LinkIcon } from 'lucide-react';
import { getBackendUrl, getAuthHeaders } from '../../../../utils/backend';
import { PropField, PropRow } from '../../../../components/props';

/**
 * Structured editing for link columns (replaces the raw JSON field). The storage format stays
 * component.properties.linkColumns (JSON), with the same semantics as the renderer in useTableColumns:
 * internal: {"<column>": {"pageId": <id>, "params": {"urlParam": "rowField"}, "label"?, "labelField"?}}
 */

interface PageOption {
  id: number;
  name: string;
}

let cachedPages: PageOption[] | null = null;
let pagesPromise: Promise<PageOption[]> | null = null;
const loadPages = (): Promise<PageOption[]> => {
  if (cachedPages) return Promise.resolve(cachedPages);
  if (pagesPromise) return pagesPromise;
  pagesPromise = fetch(`${getBackendUrl()}/api/appbuilder/v2/design/1/pages`, { headers: getAuthHeaders(), credentials: 'include' })
    .then(r => (r.ok ? r.json() : []))
    .then((list: any[]) => {
      cachedPages = (Array.isArray(list) ? list : []).map(p => ({ id: p.id, name: p.name || `Page ${p.id}` }));
      pagesPromise = null;
      return cachedPages;
    })
    .catch(() => {
      pagesPromise = null;
      return [];
    });
  return pagesPromise;
};

interface Props {
  component: any;
  containerId: string;
  onUpdateComponent: (id: string, containerId: string, updates: any) => void;
  columns: string[];
}

export const LinkColumnsEditor: React.FC<Props> = ({ component, containerId, onUpdateComponent, columns }) => {
  const { t } = useTranslation();
  const [pages, setPages] = useState<PageOption[]>(cachedPages || []);

  const parse = (): Record<string, any> => {
    try {
      const raw = component.properties?.linkColumns;
      if (!raw) return {};
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  };
  const linkColumns = parse();
  const entries = Object.entries(linkColumns);

  useEffect(() => {
    if (!cachedPages) loadPages().then(setPages);
  }, []);

  const save = (next: Record<string, any>) => {
    onUpdateComponent(component.id, containerId, {
      properties: { ...component.properties, linkColumns: Object.keys(next).length ? JSON.stringify(next) : '' }
    });
  };

  const updateEntry = (col: string, cfg: any) => save({ ...linkColumns, [col]: cfg });
  const removeEntry = (col: string) => {
    const next = { ...linkColumns };
    delete next[col];
    save(next);
  };
  const renameEntry = (oldCol: string, newCol: string) => {
    if (!newCol || newCol === oldCol) return;
    const next: Record<string, any> = {};
    Object.entries(linkColumns).forEach(([k, v]) => {
      next[k === oldCol ? newCol : k] = v;
    });
    save(next);
  };
  const addEntry = () => {
    const free = columns.find(c => !linkColumns[c]) || '';
    save({ ...linkColumns, [free || `column${entries.length + 1}`]: { pageId: undefined, params: {} } });
  };

  const columnSelect = (value: string, onChange: (v: string) => void, extra: Record<string, unknown> = {}) =>
    columns.length > 0 ? (
      <select value={value} onChange={e => onChange(e.target.value)} {...extra}>
        {!columns.includes(value) && <option value={value}>{value}</option>}
        {columns.map(c => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </select>
    ) : (
      <input type="text" value={value} onChange={e => onChange(e.target.value)} {...extra} />
    );

  return (
    <div className="apb-list-editor" data-prop-field>
      <p className="apb-prop-field__hint">
        {t('editor.linkColumnsHelp', {
          defaultValue: t('props.linkColumns.hint', { defaultValue: 'Cell values become links that open a page with parameters taken from the row.' })
        })}
      </p>

      {entries.map(([col, cfg]) => {
        const isExternal = Boolean(cfg?.url);
        const params: Record<string, string> = cfg?.params || {};
        const paramList = Object.entries(params);
        return (
          <div key={col} className="apb-list-row" data-open="true">
            <div className="apb-list-row__head">
              <span className="apb-list-row__title apb-grid-static">
                <LinkIcon size={14} aria-hidden="true" />
                <span>{col}</span>
              </span>
              <button
                type="button"
                className="apb-props-iconbutton"
                onClick={() => removeEntry(col)}
                title={t('common.delete', { defaultValue: 'Delete' })}
                aria-label={`${t('common.delete', { defaultValue: 'Delete' })}: ${col}`}
              >
                <Trash2 size={14} />
              </button>
            </div>
            <div className="apb-list-row__body">
              <PropRow cols={2}>
                <PropField label={t('editor.linkColumn', { defaultValue: 'Column' })}>{columnSelect(col, v => renameEntry(col, v))}</PropField>
                <PropField label={t('editor.linkType', { defaultValue: 'Link type' })}>
                  <select
                    value={isExternal ? 'url' : 'page'}
                    onChange={e => {
                      const labels = { label: cfg?.label, labelField: cfg?.labelField };
                      if (e.target.value === 'url') updateEntry(col, { ...labels, url: cfg?.url || '', target: '_blank' });
                      else updateEntry(col, { ...labels, pageId: cfg?.pageId, params: cfg?.params || {} });
                    }}
                  >
                    <option value="page">{t('linkTypePage', { defaultValue: 'App Builder page' })}</option>
                    <option value="url">{t('linkTypeExternal', { defaultValue: 'External URL' })}</option>
                  </select>
                </PropField>
              </PropRow>

              <PropRow cols={2}>
                <PropField id={`link-label-field-${component.id}-${col}`} label={t('editor.linkLabelField', { defaultValue: 'Display field' })}>
                  <select value={cfg?.labelField || ''} onChange={e => updateEntry(col, { ...cfg, labelField: e.target.value || undefined })}>
                    <option value="">{t('editor.linkLabelCell', { defaultValue: 'Formatted cell value' })}</option>
                    {cfg?.labelField && !columns.includes(cfg.labelField) && <option value={cfg.labelField}>{cfg.labelField}</option>}
                    {columns.map(field => (
                      <option key={field} value={field}>
                        {field}
                      </option>
                    ))}
                  </select>
                </PropField>
                <PropField id={`link-label-fallback-${component.id}-${col}`} label={t('editor.linkLabelFallback', { defaultValue: 'Link text / fallback' })}>
                  <input value={cfg?.label || ''} onChange={e => updateEntry(col, { ...cfg, label: e.target.value || undefined })} />
                </PropField>
              </PropRow>
              <p className="apb-prop-field__hint">
                {t('editor.linkLabelFieldHint', {
                  defaultValue: 'Display a readable reference while the link keeps its original keys. A missing display field uses the fallback text.'
                })}
              </p>

              {isExternal ? (
                <PropField label={t('urlTemplate', { defaultValue: 'URL template' })}>
                  <input
                    type="text"
                    className="apb-prop-mono"
                    value={cfg.url || ''}
                    placeholder={'https://service/orders?id=${order_id}'}
                    onChange={e => updateEntry(col, { ...cfg, url: e.target.value })}
                  />
                </PropField>
              ) : (
                <>
                  <PropField label={t('linkTargetPage', { defaultValue: 'Target page' })}>
                    <select
                      value={String(cfg?.pageId ?? '')}
                      onChange={e => updateEntry(col, { ...cfg, pageId: e.target.value ? Number(e.target.value) : undefined })}
                    >
                      <option value="">{t('selectPage', { defaultValue: 'Select page...' })}</option>
                      {pages.map(p => (
                        <option key={p.id} value={p.id}>
                          {p.name} (#{p.id})
                        </option>
                      ))}
                    </select>
                  </PropField>
                  <div className="apb-kv-table" role="group" aria-label={t('linkParams', { defaultValue: 'Parameters' })}>
                    <span className="apb-prop-field__label" data-prop-label>
                      {t('linkParams', { defaultValue: 'Parameters' })}
                    </span>
                    {paramList.map(([pName, field], idx) => (
                      <div key={idx} className="apb-grid-inline">
                        <input
                          type="text"
                          value={pName}
                          aria-label={t('linkParamName', { defaultValue: 'URL parameter' })}
                          placeholder={t('linkParamName', { defaultValue: 'URL parameter' })}
                          onChange={e => {
                            const next: Record<string, string> = {};
                            paramList.forEach(([k, v], i) => {
                              next[i === idx ? e.target.value : k] = v;
                            });
                            updateEntry(col, {
                              ...cfg,
                              params: next,
                              requiredParams: (cfg.requiredParams || []).map((key: string) => (key === pName ? e.target.value : key))
                            });
                          }}
                        />
                        {columns.length > 0 ? (
                          <select
                            value={field}
                            aria-label={t('linkParamField', { defaultValue: 'Row field' })}
                            onChange={e => updateEntry(col, { ...cfg, params: { ...params, [pName]: e.target.value } })}
                          >
                            {!columns.includes(field) && <option value={field}>{field || t('linkParamField', { defaultValue: 'Row field' })}</option>}
                            {columns.map(c => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="text"
                            value={field}
                            aria-label={t('linkParamField', { defaultValue: 'Row field' })}
                            placeholder={t('linkParamField', { defaultValue: 'Row field' })}
                            onChange={e => updateEntry(col, { ...cfg, params: { ...params, [pName]: e.target.value } })}
                          />
                        )}
                        <label className="apb-grid-check">
                          <input
                            type="checkbox"
                            disabled={!pName}
                            checked={(cfg.requiredParams || []).includes(pName)}
                            onChange={e =>
                              updateEntry(col, {
                                ...cfg,
                                requiredParams: e.target.checked
                                  ? [...new Set([...(cfg.requiredParams || []), pName])]
                                  : (cfg.requiredParams || []).filter((key: string) => key !== pName)
                              })
                            }
                          />
                          {t('workbench.editor.linkRequired', { defaultValue: 'Required' })}
                        </label>
                        <button
                          type="button"
                          className="apb-props-iconbutton"
                          aria-label={t('props.aggrid.removeParam', { defaultValue: 'Remove parameter {{name}}', name: pName })}
                          onClick={() => {
                            const next = { ...params };
                            delete next[pName];
                            updateEntry(col, { ...cfg, params: next, requiredParams: (cfg.requiredParams || []).filter((key: string) => key !== pName) });
                          }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))}
                    <div>
                      <button
                        type="button"
                        className="apb-grid-btn apb-prop-button"
                        onClick={() => updateEntry(col, { ...cfg, params: { ...params, '': columns[0] || '' } })}
                      >
                        <Plus size={13} aria-hidden="true" /> {t('addParam', { defaultValue: 'Add parameter' })}
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        );
      })}

      <div className="apb-list-editor__actions">
        <button type="button" className="apb-grid-btn apb-prop-button" onClick={addEntry}>
          <Plus size={14} aria-hidden="true" /> {t('editor.addLinkColumn', { defaultValue: 'Add link column' })}
        </button>
      </div>
    </div>
  );
};

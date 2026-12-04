import React, { useEffect, useState } from 'react';
import { ExternalLink, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import axios from 'axios';
import type { ConcatenationSettings, TableRow } from '../../types';
import { getBackendUrl, getAuthHeaders } from '../../../../utils/backend';
import { PropField, PropSection, SegmentedControl, ToggleField } from '../../../../components/props';
import { linkSummary } from '../contentViewTableSummaries';

interface LinkSettingsSectionProps {
  row: TableRow;
  onUpdateConcatenation: (concatenation: ConcatenationSettings) => void;
}

interface PageOption {
  id: number;
  name: string;
}

// Load the page list once per editor session (design 1 = the default design)
let cachedPages: PageOption[] | null = null;
let pagesPromise: Promise<PageOption[]> | null = null;

const loadPages = (): Promise<PageOption[]> => {
  if (cachedPages) return Promise.resolve(cachedPages);
  if (pagesPromise) return pagesPromise;
  pagesPromise = axios
    .get(`${getBackendUrl()}/api/appbuilder/v2/design/1/pages`, { headers: getAuthHeaders() })
    .then(res => {
      const list = Array.isArray(res.data) ? res.data : [];
      cachedPages = list.map((p: any) => ({ id: p.id, name: p.name || `Page ${p.id}` }));
      return cachedPages;
    })
    .catch(() => {
      pagesPromise = null;
      return [];
    });
  return pagesPromise;
};

type LinkSettings = NonNullable<ConcatenationSettings['link']>;

/**
 * The row's value as a link: an external URL template, or an App Builder page
 * with parameters taken from the data row. Fixed parameters (constParams) are
 * kept as stored.
 */
export const LinkSettingsSection: React.FC<LinkSettingsSectionProps> = ({ row, onUpdateConcatenation }) => {
  const { t } = useTranslation();
  const concatenation = row.concatenation || {};
  const link: LinkSettings = concatenation.link || { enabled: false, urlTemplate: '' };
  const linkType = link.linkType || 'external';
  const [pages, setPages] = useState<PageOption[]>(cachedPages || []);
  // Local editing list: allows rows with a still empty parameter name, which
  // cannot exist in the stored params object (key -> field).
  const [paramEntries, setParamEntries] = useState<Array<[string, string]>>(Object.entries(link.params || {}));

  useEffect(() => {
    if (link.enabled && linkType === 'page' && !cachedPages) loadPages().then(setPages);
  }, [link.enabled, linkType]);

  const updateLink = (updates: Partial<LinkSettings>) => onUpdateConcatenation({ ...concatenation, link: { ...link, ...updates } });
  const updateParams = (entries: Array<[string, string]>) => {
    setParamEntries(entries);
    const params: Record<string, string> = {};
    entries.forEach(([key, value]) => {
      if (key) params[key] = value;
    });
    updateLink({ params });
  };
  const setEntry = (index: number, entry: [string, string]) => updateParams(paramEntries.map((current, i) => (i === index ? entry : current)));

  return (
    <PropSection id="cvt.row.link" icon={<ExternalLink />} title={t('link', { defaultValue: 'Link' })} summary={linkSummary(row, t as any)}>
      <ToggleField
        label={t('enableLink', { defaultValue: 'Enable link' })}
        checked={!!link.enabled}
        onChange={() => onUpdateConcatenation({ ...concatenation, link: { ...link, enabled: !link.enabled } })}
      />
      {link.enabled && (
        <>
          <SegmentedControl<'external' | 'page'>
            label={t('linkType', { defaultValue: 'Link type' })}
            value={linkType}
            onChange={value => updateLink({ linkType: value })}
            options={[
              { value: 'external', label: t('linkTypeExternal', { defaultValue: 'External URL' }) },
              { value: 'page', label: t('linkTypePage', { defaultValue: 'App Builder page' }) }
            ]}
          />
          {linkType === 'external' && (
            <>
              <PropField
                label={t('urlTemplate', { defaultValue: 'URL template' })}
                hint={t('urlTemplateHelp', { defaultValue: 'Use {fieldName} placeholders to insert values from the selected data row.' })}
              >
                <input
                  type="text"
                  className="apb-prop-mono"
                  value={link.urlTemplate}
                  placeholder={t('urlTemplatePlaceholder', { defaultValue: 'https://example.com/details?id={field}' })}
                  onChange={event => updateLink({ urlTemplate: event.target.value })}
                />
              </PropField>
              <SegmentedControl<'_blank' | '_self'>
                label={t('target', { defaultValue: 'Open in' })}
                value={link.target || '_blank'}
                onChange={value => updateLink({ target: value })}
                options={[
                  { value: '_blank', label: t('newWindow', { defaultValue: 'New window' }) },
                  { value: '_self', label: t('sameWindow', { defaultValue: 'Same window' }) }
                ]}
              />
            </>
          )}
          {linkType === 'page' && (
            <>
              <PropField label={t('linkTargetPage', { defaultValue: 'Target page' })}>
                <select
                  value={String(link.pageId ?? '')}
                  onChange={event => updateLink({ pageId: event.target.value ? Number(event.target.value) : undefined })}
                >
                  <option value="">{t('selectPage', { defaultValue: 'Select page...' })}</option>
                  {pages.map(page => (
                    <option key={page.id} value={page.id}>
                      {page.name} (#{page.id})
                    </option>
                  ))}
                  {link.pageId !== undefined && link.pageId !== '' && !pages.some(page => String(page.id) === String(link.pageId)) && (
                    <option value={String(link.pageId)}>#{link.pageId}</option>
                  )}
                </select>
              </PropField>
              <div className="apb-list-editor" data-prop-field>
                <div className="apb-prop-field__labelrow">
                  <span className="apb-prop-field__label" data-prop-label>
                    {t('linkParams', { defaultValue: 'Parameters' })}
                  </span>
                </div>
                {paramEntries.length > 0 && (
                  <div className="apb-kv-table">
                    <div className="apb-kv-table__head" aria-hidden="true">
                      <span>{t('linkParamName', { defaultValue: 'URL parameter' })}</span>
                      <span>{t('linkParamField', { defaultValue: 'Row field' })}</span>
                      <span />
                    </div>
                    {paramEntries.map(([name, field], index) => (
                      <div key={index} className="apb-kv-table__row">
                        <input
                          type="text"
                          className="apb-prop-mono"
                          value={name}
                          aria-label={`${t('linkParamName', { defaultValue: 'URL parameter' })} ${index + 1}`}
                          onChange={event => setEntry(index, [event.target.value, field])}
                        />
                        <input
                          type="text"
                          className="apb-prop-mono"
                          value={field}
                          aria-label={`${t('linkParamField', { defaultValue: 'Row field' })} ${index + 1}`}
                          onChange={event => setEntry(index, [name, event.target.value])}
                        />
                        <button
                          type="button"
                          className="apb-props-iconbutton apb-prop-button--danger"
                          aria-label={t('remove', { defaultValue: 'Remove' })}
                          onClick={() => updateParams(paramEntries.filter((_, i) => i !== index))}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <p className="apb-prop-field__hint">
                  {t('linkParamsHelp', {
                    defaultValue: 'Each parameter is appended to the target page URL. The value is taken from the given field of the selected data row.'
                  })}
                </p>
                <div className="apb-list-editor__actions">
                  <button type="button" className="apb-prop-button" onClick={() => updateParams([...paramEntries, ['', '']])}>
                    <Plus size={14} aria-hidden="true" /> {t('addParam', { defaultValue: 'Add parameter' })}
                  </button>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </PropSection>
  );
};

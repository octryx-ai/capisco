import React, { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PropField } from '../PropField';
import { PropRow } from '../PropRow';
import { KeyValueEditor } from './KeyValueEditor';

type Link = Record<string, unknown>;

export interface PageLinkEditorProps {
  label: string;
  /** The stored link: JSON text {"pageId":12,"params":{"id":"record_id"}} or an object. */
  value: unknown;
  onChange: (json: string) => void;
  /** Known row fields, offered as the source of a parameter. */
  fieldOptions?: string[];
  hint?: React.ReactNode;
}

/** The link as an object; null when the text is not a JSON object (only the raw editor may change it then). */
export function parseLink(value: unknown): Link | null {
  if (value === undefined || value === null || (typeof value === 'string' && !value.trim())) return {};
  try {
    const parsed = typeof value === 'string' ? JSON.parse(value) : value;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Link : null;
  } catch {
    return null;
  }
}

/** The settings this editor shows; any other key of the link is kept as it is. */
const EDITED = ['pageId', 'openIn', 'params', 'constParams', 'requiredParams'];

const isEmpty = (v: unknown) => v === '' || v === undefined || v === null || (Array.isArray(v) && v.length === 0)
  || (typeof v === 'object' && !Array.isArray(v) && Object.keys(v as object).length === 0);

/** Emptied settings of this editor are dropped; nothing left means "no link" (empty text). Indented stays indented. */
export function serializeLink(link: Link, previous: unknown): string {
  const kept = Object.fromEntries(Object.entries(link).filter(([key, v]) => !(EDITED.includes(key) && isEmpty(v))));
  if (Object.keys(kept).length === 0) return '';
  return typeof previous === 'string' && /\n\s/.test(previous) ? JSON.stringify(kept, null, 2) : JSON.stringify(kept);
}

/** "12 · id, case" for section summaries; empty when there is no link. */
export function pageLinkSummary(value: unknown): string {
  const link = parseLink(value);
  if (!link || link.pageId === undefined || link.pageId === '') return '';
  const params = link.params && typeof link.params === 'object' ? Object.keys(link.params as object) : [];
  return [`→ ${String(link.pageId)}`, params.join(', ')].filter(Boolean).join(' · ');
}

const namesOf = (text: string) => text.split(',').map(part => part.trim()).filter(Boolean);

const parseObject = (json: string): Link => {
  try { return json.trim() ? JSON.parse(json) : {}; } catch { return {}; }
};

/**
 * "Opens page" settings (list rows, timeline dots ...): target page, page
 * parameters filled from the row, fixed parameters, required parameters and
 * where it opens - the shape utils/pageLink reads. Settings it does not show
 * stay in the link unchanged.
 */
export const PageLinkEditor: React.FC<PageLinkEditorProps> = ({ label, value, onChange, fieldOptions = [], hint }) => {
  const { t } = useTranslation();
  const id = useId();
  const [raw, setRaw] = useState(false);
  const link = parseLink(value);
  const set = (key: string, next: unknown) => onChange(serializeLink({ ...(link || {}), [key]: next }, value));
  const required = Array.isArray(link?.requiredParams) ? (link!.requiredParams as unknown[]).map(String).join(', ') : '';
  // Typed text of the required list, so a trailing comma survives until the next name is typed.
  const [requiredText, setRequiredText] = useState(required);
  useEffect(() => { if (namesOf(requiredText).join(', ') !== required) setRequiredText(required); }, [required]);
  const rawText = typeof value === 'string' ? value : value ? JSON.stringify(value, null, 2) : '';

  return (
    <div className="apb-list-editor" data-prop-field role="group" aria-labelledby={`${id}-label`}>
      <div className="apb-prop-field__labelrow">
        <span id={`${id}-label`} className="apb-prop-field__label" data-prop-label>{label}</span>
      </div>
      {hint && <p className="apb-prop-field__hint">{hint}</p>}
      {link === null ? (
        <p role="alert" className="apb-prop-field__error">
          {t('props.panel.kvInvalid', { defaultValue: 'Not a valid JSON object for this setting. Correct it in Advanced JSON; the saved value is kept.' })}
        </p>
      ) : <>
        <PropRow>
          <PropField label={t('props.panel.linkPageId', { defaultValue: 'Page ID' })}>
            <input type="text" inputMode="numeric" value={link.pageId === undefined ? '' : String(link.pageId)} placeholder="12"
              onChange={event => {
                const text = event.target.value.trim();
                set('pageId', /^\d+$/.test(text) ? Number(text) : text);
              }} />
          </PropField>
          <PropField label={t('props.panel.linkOpenIn', { defaultValue: 'Opens in' })}>
            <select value={link.openIn === 'window' ? 'window' : String(link.openIn || '')}
              onChange={event => set('openIn', event.target.value)}>
              <option value="">{t('props.panel.linkOpenInPage', { defaultValue: 'the page' })}</option>
              <option value="window">{t('props.panel.linkOpenInWindow', { defaultValue: 'a window over this page' })}</option>
              {link.openIn && link.openIn !== 'window' && <option value={String(link.openIn)}>{String(link.openIn)}</option>}
            </select>
          </PropField>
        </PropRow>
        <KeyValueEditor label={t('props.panel.linkParams', { defaultValue: 'Parameters from the row' })} allowRaw={false}
          keyLabel={t('props.panel.linkParam', { defaultValue: 'Parameter' })} valueLabel={t('props.panel.colField', { defaultValue: 'Field' })}
          keyPlaceholder="id" valuePlaceholder="record_id" fieldOptions={fieldOptions}
          value={link.params ?? ''} onChange={json => set('params', parseObject(json))} />
        <KeyValueEditor label={t('props.panel.linkConstParams', { defaultValue: 'Fixed parameters' })} allowRaw={false}
          keyLabel={t('props.panel.linkParam', { defaultValue: 'Parameter' })} valueLabel={t('props.panel.colValue', { defaultValue: 'Value' })}
          value={link.constParams ?? ''} onChange={json => set('constParams', parseObject(json))} />
        <PropField label={t('props.panel.linkRequired', { defaultValue: 'Required parameters (comma-separated)' })}
          hint={t('props.panel.linkRequiredHint', { defaultValue: 'Rows that leave one of these empty open nothing.' })}>
          <input type="text" value={requiredText} placeholder="id"
            onChange={event => { setRequiredText(event.target.value); set('requiredParams', namesOf(event.target.value)); }} />
        </PropField>
      </>}
      <div className="apb-list-editor__actions">
        <span />
        <button type="button" className="apb-prop-link" aria-expanded={raw || link === null} onClick={() => setRaw(!raw)}>
          {t('workbench.advancedJSON', { defaultValue: 'Advanced JSON' })}
        </button>
      </div>
      {(raw || link === null) && (
        <div className="apb-list-cell apb-list-cell--wide">
          <label htmlFor={`${id}-raw`} className="apb-prop-field__label">{t('workbench.rawConfig', { defaultValue: 'Configuration JSON' })}</label>
          <textarea id={`${id}-raw`} className="apb-prop-code" rows={4} value={rawText} onChange={event => onChange(event.target.value)} />
        </div>
      )}
    </div>
  );
};

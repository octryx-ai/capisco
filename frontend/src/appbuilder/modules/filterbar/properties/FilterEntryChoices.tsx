import React, { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { OWN_TENANT } from '../../../utils/filterDefaults';
import { PropField } from '../../../components/props/PropField';
import { ToggleField } from '../../../components/props/ToggleField';
import type { JsonRow } from '../../../components/props/list/jsonList';
import { usePageQueryNames } from '../../../hooks/usePageData';

type Option = string | { value: string; label: string };

/** "a, b=Bee" <-> ["a", {"value":"b","label":"Bee"}] - the short notation the filter bar always offered. */
export const optionsText = (options: unknown): string =>
  Array.isArray(options) ? (options as Option[]).map(o => (typeof o === 'string' ? o : `${o.value}=${o.label}`)).join(', ') : '';
export const optionsFromText = (text: string): Option[] =>
  text
    .split(',')
    .map(s => s.trim())
    .filter(Boolean)
    .map(s => (s.includes('=') ? { value: s.slice(0, s.indexOf('=')).trim(), label: s.slice(s.indexOf('=') + 1).trim() } : s));

/**
 * The settings of one filter that do not fit a plain column: "Allow All"
 * (on unless switched off), options from a page query or as a list in short notation, and the
 * default - for the tenant source a choice, otherwise a value. Emptied keys
 * are removed, as the filter bar always did.
 */
export const FilterEntryChoices: React.FC<{ row: JsonRow; update: (next: JsonRow) => void }> = ({ row, update }) => {
  const { t } = useTranslation();
  const id = useId();
  const change = (part: JsonRow) => {
    const next = { ...row, ...part };
    Object.keys(part).forEach(key => {
      if (next[key] === '' || next[key] === undefined) delete next[key];
    });
    update(next);
  };
  const isSelect = row.type === 'select';
  const isTenant = row.optionsSource === 'tenants';
  const queryNames = usePageQueryNames();

  return (
    <>
      {isSelect && (
        <>
          <ToggleField
            label={t('props.filterbar.allowAll', { defaultValue: 'Allow All' })}
            checked={row.allowAll !== false}
            onChange={checked => change({ allowAll: checked })}
          />
          {!row.optionsSource && (
            <PropField
              label={t('props.filterbar.optionsQuery', { defaultValue: 'Options from page query' })}
              hint={t('props.filterbar.optionsQueryHint', {
                defaultValue: 'Value and label come from the first and second column, or from the named fields.'
              })}
            >
              <select value={row.optionsQuery || ''} onChange={event => change({ optionsQuery: event.target.value })}>
                <option value="">{t('props.filterbar.noOptionsQuery', { defaultValue: 'None (fixed options)' })}</option>
                {queryNames.map(name => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </PropField>
          )}
          {!row.optionsSource && row.optionsQuery && (
            <>
              <PropField label={t('props.filterbar.valueField', { defaultValue: 'Value field' })}>
                <input type="text" value={row.valueField || ''} placeholder="id" onChange={event => change({ valueField: event.target.value })} />
              </PropField>
              <PropField label={t('props.filterbar.labelField', { defaultValue: 'Label field' })}>
                <input type="text" value={row.labelField || ''} placeholder="name" onChange={event => change({ labelField: event.target.value })} />
              </PropField>
            </>
          )}
          {!row.optionsSource && !row.optionsQuery && (
            <PropField
              label={t('props.filterbar.optionsLabel', { defaultValue: 'Options' })}
              hint={t('props.filterbar.optionsPlaceholder', { defaultValue: 'Options, comma separated (value=Label)' })}
            >
              <input
                id={`${id}-options`}
                type="text"
                value={optionsText(row.options)}
                placeholder="01=Open, 02=Closed"
                onChange={event => change({ options: optionsFromText(event.target.value) })}
              />
            </PropField>
          )}
        </>
      )}
      {/* The default: the value in the field when the page opens - configured here, not in code. */}
      <PropField label={t('props.filterbar.default', { defaultValue: 'Default' })}>
        {isTenant ? (
          <select value={row.defaultValue === OWN_TENANT ? OWN_TENANT : ''} onChange={event => change({ defaultValue: event.target.value })}>
            <option value="">
              {row.required || row.allowAll === false
                ? t('props.filterbar.noDefaultSelect', { defaultValue: 'No default (Select)' })
                : t('props.filterbar.noDefaultAll', { defaultValue: 'No default (All)' })}
            </option>
            <option value={OWN_TENANT}>{t('props.filters.ownTenant', { defaultValue: 'Own tenant of the signed-in user' })}</option>
          </select>
        ) : (
          <input
            type="text"
            value={row.defaultValue || ''}
            placeholder={t('props.filterbar.emptyNoDefault', { defaultValue: 'empty = no default' })}
            onChange={event => change({ defaultValue: event.target.value })}
          />
        )}
      </PropField>
      <PropField
        label={t('props.filterbar.urlParam', { defaultValue: 'Prefill from URL parameter' })}
        hint={t('props.filterbar.urlParamHint', {
          defaultValue:
            'Optional. A present URL value takes precedence on opening; otherwise the configured default applies. Users can still change the filter.'
        })}
      >
        <input type="text" value={row.urlParam || ''} placeholder="tenant" onChange={event => change({ urlParam: event.target.value })} />
      </PropField>
    </>
  );
};

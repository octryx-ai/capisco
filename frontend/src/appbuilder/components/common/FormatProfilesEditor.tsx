import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormatProfiles, FormatProfile } from '../../utils/formatProfiles';
import './referenceValue.css';
import { resolveI18n } from '../../utils/textResolve';
import { MappingListPicker } from './MappingListPicker';
import { NumberPrecisionEditor } from './NumberPrecisionEditor';
import { CurrencyPrecisionMapEditor } from './CurrencyPrecisionMapEditor';
import { validDisplayTimeZone } from '../../utils/dateFormat';
export function FormatProfilesEditor({ value, onChange }: { value: FormatProfiles; onChange: (next: FormatProfiles) => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const profiles = value || {};
  const update = (id: string, key: keyof FormatProfile, v: unknown) => onChange({ ...profiles, [id]: { ...profiles[id], [key]: v } });
  return (
    <section className="apb-profile-editor">
      <h4>{t('profiles.title', { defaultValue: 'Shared field formats' })}</h4>
      <p>
        {t('profiles.scope', {
          defaultValue: 'These formats are referenced by widgets. A saved change applies to all linked fields; local overrides remain explicit.'
        })}
      </p>
      {Object.entries(profiles).map(([id, p]) => (
        <details key={id}>
          <summary>
            {id}
            {p.label ? ` · ${resolveI18n(p.label, t)}` : ''}
          </summary>
          <label>
            {t('profiles.label', { defaultValue: 'Default field label' })}
            <input value={p.label || ''} onChange={e => update(id, 'label', e.target.value)} />
          </label>
          <label>
            {t('profiles.format', { defaultValue: 'Value format' })}
            <select value={p.format || ''} onChange={e => update(id, 'format', e.target.value)}>
              <option value="">{t('workbench.referenceLegacy', { defaultValue: 'Existing rendering' })}</option>
              <option value="text">{t('props.text', { defaultValue: 'Text' })}</option>
              <option value="number">{t('props.number', { defaultValue: 'Number' })}</option>
              <option value="timestamp">{t('props.timestamp', { defaultValue: 'Timestamp' })}</option>
            </select>
          </label>
          {p.format === 'number' && <NumberPrecisionEditor value={p} onChange={patch => onChange({ ...profiles, [id]: { ...p, ...patch } })} />}
          {p.format === 'number' && p.numberPrecision === 'currency' && (
            <CurrencyPrecisionMapEditor value={p.currencyDecimals} onChange={rules => update(id, 'currencyDecimals', rules)} />
          )}
          {p.format === 'number' && p.numberPrecision !== 'currency' && (
            <label>
              {t('profiles.decimals', { defaultValue: 'Decimal places' })}
              <input
                type="number"
                min={0}
                max={8}
                value={p.decimals ?? ''}
                onChange={e => update(id, 'decimals', e.target.value === '' ? undefined : Number(e.target.value))}
              />
            </label>
          )}
          {p.format === 'number' && (
            <label>
              {t('profiles.numberLocale', { defaultValue: 'Number locale (e.g. en-US)' })}
              <input value={p.numberLocale || ''} onChange={e => update(id, 'numberLocale', e.target.value)} />
            </label>
          )}
          {p.format === 'timestamp' && (
            <label>
              {t('profiles.dateFormat', { defaultValue: 'Table date format' })}
              <input value={p.dateFormat || ''} placeholder="dd.MM.yyyy HH:mm" onChange={e => update(id, 'dateFormat', e.target.value)} />
            </label>
          )}
          {p.format === 'timestamp' && (
            <>
              <label>
                {t('props.columns.displayTimeZone', { defaultValue: 'Display time zone' })}
                <input
                  value={p.timeZone || ''}
                  onChange={e => update(id, 'timeZone', e.target.value || undefined)}
                  placeholder={t('props.columns.displayTimeZoneDefault', { defaultValue: 'Existing display' })}
                  aria-invalid={!validDisplayTimeZone(p.timeZone)}
                />
              </label>
              <small>
                {t('props.columns.displayTimeZoneHint', {
                  defaultValue: 'Only timestamps with UTC/offset are converted. Source times without a zone and existing numeric time values remain unchanged.'
                })}
              </small>
              {!validDisplayTimeZone(p.timeZone) && (
                <small role="alert">{t('props.columns.displayTimeZoneInvalid', { defaultValue: 'Invalid IANA time zone.' })}</small>
              )}
            </>
          )}
          <label>
            {t('profiles.align', { defaultValue: 'Table alignment' })}
            <select value={p.align || ''} onChange={e => update(id, 'align', e.target.value)}>
              <option value="">{t('workbench.referenceLegacy', { defaultValue: 'Existing rendering' })}</option>
              <option value="left">{t('profiles.left', { defaultValue: 'Left' })}</option>
              <option value="right">{t('profiles.right', { defaultValue: 'Right' })}</option>
              <option value="center">{t('profiles.center', { defaultValue: 'Center' })}</option>
            </select>
          </label>
          <MappingListPicker
            value={p.mappingListId || ''}
            onChange={v => update(id, 'mappingListId', v)}
            label={t('profiles.list', { defaultValue: 'Reference list' })}
            noneText={t('profiles.none', { defaultValue: 'No reference list' })}
          />
          <label>
            {t('profiles.presentation', { defaultValue: 'Reference appearance' })}
            <select value={p.referencePresentation || ''} onChange={e => update(id, 'referencePresentation', e.target.value)}>
              <option value="">{t('workbench.referenceLegacy', { defaultValue: 'Existing rendering' })}</option>
              <option value="plain">{t('profiles.plain', { defaultValue: 'Text' })}</option>
              <option value="compact">{t('profiles.compact', { defaultValue: 'Compact icon and text' })}</option>
            </select>
          </label>
          <label>
            {t('profiles.referenceLabel', { defaultValue: 'Reference label' })}
            <select value={p.referenceLabel || 'display'} onChange={e => update(id, 'referenceLabel', e.target.value)}>
              <option value="display">{t('profiles.full', { defaultValue: 'Full label' })}</option>
              <option value="text">{t('profiles.short', { defaultValue: 'Short label' })}</option>
              <option value="source">{t('profiles.source', { defaultValue: 'Source code' })}</option>
            </select>
          </label>
          <label>
            {t('profiles.lookup', { defaultValue: 'Lookup' })}
            <select value={p.referenceLookup || 'source'} onChange={e => update(id, 'referenceLookup', e.target.value)}>
              <option value="source">{t('profiles.source', { defaultValue: 'Source code' })}</option>
              <option value="source-or-label">{t('profiles.uniqueLabel', { defaultValue: 'Source code or unique label' })}</option>
            </select>
          </label>
        </details>
      ))}
      <label>
        {t('profiles.newKey', { defaultValue: 'New format key' })}
        <input value={name} onChange={e => setName(e.target.value)} />
      </label>
      <button
        type="button"
        disabled={!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,79}$/.test(name) || !!profiles[name] || Object.keys(profiles).length >= 64}
        onClick={() => {
          onChange({
            ...profiles,
            [name]: { format: 'text', align: 'left', referencePresentation: 'plain', referenceLabel: 'display', referenceLookup: 'source' }
          });
          setName('');
        }}
      >
        {t('profiles.add', { defaultValue: 'Add shared format' })}
      </button>
    </section>
  );
}

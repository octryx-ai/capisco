import React from 'react';
import type { TFunc } from '../../../utils/translateFunction';
import {resolveI18n} from '../../utils/textResolve';
import {DateTimeInput} from '../../../components/ui/DateTimeInput';
import {storedISOToUTCInput, storedISOToZoneInput, utcInputToISO, zoneInputToISO} from '../../../components/ui/utcDateTime';
import {fieldZone} from './formFieldZone';
import type {FormFieldDefinition, FormFieldOption} from './types';

export const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '8px 10px',
  fontSize: '14px',
  border: '1px solid var(--apb-border, #e8e9ec)',
  borderRadius: 'var(--apb-radius)',
  backgroundColor: 'var(--apb-surface, #ffffff)'
};

/** Attributes shared by every native input of a field (id, aria, disabled, maxLength). */
export interface FormFieldCommonProps {
  id: string;
  'aria-invalid': boolean;
  'aria-describedby': string | undefined;
  disabled: boolean;
  maxLength: number | undefined;
}

interface FormFieldInputArgs {
  field: FormFieldDefinition;
  value: any;
  common: FormFieldCommonProps;
  options: FormFieldOption[];
  setValue: (fieldId: string, value: any) => void;
  t: TFunc;
}

/** The input element of one form field, chosen by its type. */
export function renderFormFieldInput({field, value, common, options, setValue, t}: FormFieldInputArgs): React.ReactNode {
  switch (field.type) {
    case 'textarea':
      return (
        <textarea {...common} style={{ ...inputStyle, minHeight: '70px' }}
          placeholder={resolveI18n(field.placeholder, t)}
          value={value ?? ''}
          onChange={(e) => setValue(field.id, e.target.value)} />
      );
    case 'number':
      return (
        <input {...common} type="number" style={inputStyle}
          placeholder={resolveI18n(field.placeholder, t)} min={field.min} max={field.max} step={field.step}
          value={value ?? ''}
          onChange={(e) => setValue(field.id, e.target.value === '' ? '' : Number(e.target.value))} />
      );
    case 'date':
    case 'datetime':
      return (
        <DateTimeInput {...common} mode={field.type} style={inputStyle}
          step={field.datetimeValue === 'iso-utc' && !fieldZone(field) ? '0.001' : undefined}
          value={field.datetimeValue !== 'iso-utc' ? value ?? ''
            : fieldZone(field) ? storedISOToZoneInput(String(value || ''), fieldZone(field)) : storedISOToUTCInput(String(value || ''))}
          onChange={(e) => setValue(field.id, field.datetimeValue !== 'iso-utc' ? e.target.value
            : fieldZone(field) ? zoneInputToISO(e.target.value, fieldZone(field)) : utcInputToISO(e.target.value))} />
      );
    case 'select':
      if (field.display === 'buttons') {
        return (
          <div role="radiogroup" aria-labelledby={`${common.id}-label`} style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {options.map(option => {
              const active = value === option.value;
              return (
                <button key={option.value} type="button" role="radio" aria-checked={active} disabled={common.disabled}
                  onClick={() => setValue(field.id, active ? '' : option.value)}
                  style={{
                    padding: '5px 12px', fontSize: '12px', borderRadius: 'var(--apb-radius-sm)', minWidth: '64px',
                    border: `1px solid ${active ? 'var(--apb-primary, #315fe8)' : 'var(--apb-border, #d1d5db)'}`,
                    backgroundColor: active ? 'var(--apb-notice-bg, #eef3fb)' : 'var(--apb-surface, white)',
                    color: active ? 'var(--apb-primary, #26497f)' : 'var(--apb-text, #4a5058)', fontWeight: active ? 600 : 400,
                    cursor: common.disabled ? 'default' : 'pointer'
                  }}>
                  {resolveI18n(option.label, t)}
                </button>
              );
            })}
          </div>
        );
      }
      return (
        <select {...common} style={inputStyle} value={value ?? ''}
          onChange={(e) => setValue(field.id, e.target.value)}>
          <option value="">{resolveI18n(field.placeholder, t) || t('widget.pleaseChoose', { defaultValue: 'Please choose...' })}</option>
          {options.map(option => (
            <option key={option.value} value={option.value}>{resolveI18n(option.label, t)}</option>
          ))}
        </select>
      );
    case 'multiselect': {
      const selected: string[] = Array.isArray(value) ? value : [];
      return (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
          {options.map(option => {
            const active = selected.includes(option.value);
            return (
              <button key={option.value} type="button"
                onClick={() => setValue(field.id, active
                  ? selected.filter(v => v !== option.value)
                  : [...selected, option.value])}
                style={{
                  padding: '3px 9px', fontSize: '12px', borderRadius: 'var(--apb-radius-sm)',
                  border: `1px solid ${active ? 'var(--cs-accent)' : 'var(--apb-border-field)'}`,
                  backgroundColor: active ? 'var(--cs-accent-soft)' : 'var(--apb-surface)',
                  color: active ? 'var(--apb-heading)' : 'var(--apb-text)', cursor: 'pointer'
                }}>
                {resolveI18n(option.label, t)}
              </button>
            );
          })}
        </div>
      );
    }
    case 'toggle':
      return (
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
          <input type="checkbox" checked={Boolean(value)}
            onChange={(e) => setValue(field.id, e.target.checked)} />
          <span style={{ fontSize: '14px', color: 'var(--apb-text, #4a5058)' }}>{field.placeholder || 'Active'}</span>
        </label>
      );
    case 'slider':
      return (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <input {...common} type="range" style={{ flex: 1 }}
            min={field.min ?? 0} max={field.max ?? 100} step={field.step ?? 1}
            value={value ?? field.min ?? 0}
            onChange={(e) => setValue(field.id, Number(e.target.value))} />
          <span style={{ fontSize: '12px', color: 'var(--apb-muted, #656c7a)', minWidth: '32px', textAlign: 'right' }}>
            {value ?? field.min ?? 0}
          </span>
        </div>
      );
    case 'rating': {
      const max = field.ratingMax ?? 5;
      return (
        <div style={{ display: 'flex', gap: '2px' }}>
          {Array.from({ length: max }, (_, i) => i + 1).map(star => (
            <button key={star} type="button" onClick={() => setValue(field.id, star)}
              style={{
                border: 'none', background: 'none', cursor: 'pointer', fontSize: '18px',
                color: (value ?? 0) >= star ? 'var(--cs-warn)' : 'var(--apb-border-field)', padding: '0 2px'
              }}>
              ★
            </button>
          ))}
        </div>
      );
    }
    case 'tags': {
      const tags: string[] = Array.isArray(value) ? value : [];
      return (
        <div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginBottom: tags.length ? '6px' : 0 }}>
            {tags.map(tag => (
              <span key={tag} style={{
                padding: '2px 7px', fontSize: '12px', borderRadius: 'var(--apb-radius-sm)',
                border: '1px solid color-mix(in srgb, var(--cs-accent) 25%, transparent)',
                backgroundColor: 'var(--cs-accent-soft)', color: 'var(--apb-heading)'
              }}>
                {tag}
                <button type="button" onClick={() => setValue(field.id, tags.filter(t => t !== tag))}
                  style={{ marginLeft: '4px', border: 'none', background: 'none', cursor: 'pointer', color: 'var(--apb-heading)' }}>
                  ×
                </button>
              </span>
            ))}
          </div>
          <input type="text" style={inputStyle}
            placeholder={resolveI18n(field.placeholder, t) || t('widget.formbuilder.tagPlaceholder', { defaultValue: 'Type a tag and press Enter' })}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                const next = (e.target as HTMLInputElement).value.trim();
                if (next && !tags.includes(next)) {
                  setValue(field.id, [...tags, next]);
                }
                (e.target as HTMLInputElement).value = '';
              }
            }} />
        </div>
      );
    }
    case 'autocomplete':
      return (
        <>
          <input {...common} type="text" style={inputStyle} list={`${common.id}-list`}
            placeholder={resolveI18n(field.placeholder, t)} value={value ?? ''}
            onChange={(e) => setValue(field.id, e.target.value)} />
          <datalist id={`${common.id}-list`}>
            {options.map(option => (
              <option key={option.value} value={option.value}>{resolveI18n(option.label, t)}</option>
            ))}
          </datalist>
        </>
      );
    default: // text, signature (fallback)
      return (
        <input {...common} type="text" style={inputStyle}
          placeholder={resolveI18n(field.placeholder, t)} value={value ?? ''}
          onChange={(e) => setValue(field.id, e.target.value)} />
      );
  }
}

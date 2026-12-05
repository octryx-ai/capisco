import React, { useId } from 'react';
import { resolveI18n } from '../../../utils/textResolve';
import type { TFunc } from '../../../../utils/translateFunction';
import type { RequestField, RequestOption } from './requestDialogFields';

type ActionRequestDialogProps = {
  t: TFunc;
  /** The dialog title: the managed dialog's title or the button's label (t: keys allowed). */
  title: string;
  fields: RequestField[];
  values: Record<string, string>;
  setValue: (name: string, value: string) => void;
  dialogError: string | null;
  optionsFor: (field: RequestField) => RequestOption[];
  onCancel: () => void;
  onSubmit: () => void;
};

/** The input dialog of an action that asks for values (text, number, date, a choice or a checkbox) before it runs. */
export function ActionRequestDialog({ t, title, fields, values, setValue, dialogError, optionsFor, onCancel, onSubmit }: ActionRequestDialogProps) {
  const titleId = useId();
  return (
    <>
      <div
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.5)',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          zIndex: 1000
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          onKeyDown={e => {
            if (e.key === 'Escape') onCancel();
          }}
          style={{ backgroundColor: 'var(--apb-surface)', borderRadius: 'var(--apb-radius)', padding: '20px', width: '380px', maxWidth: '90%' }}
        >
          <h3 id={titleId} style={{ margin: '0 0 12px', fontSize: '14px', fontWeight: 600 }}>{resolveI18n(title, t)}</h3>
          {fields.map(f =>
            f.type === 'checkbox' ? (
              /*
               * A checkbox instead of a yes/no select. Dialogs that ask which of many attributes should
               * apply consist almost entirely of such fields - as selects that would be a dozen clicks
               * instead of one glance.
               */
              <div key={f.name} style={{ marginBottom: '6px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '14px', color: 'var(--apb-text)', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={String(values[f.name] ?? f.default ?? 'false') === 'true'}
                    onChange={e => setValue(f.name, e.target.checked ? 'true' : 'false')}
                    style={{ width: '15px', height: '15px', cursor: 'pointer' }}
                  />
                  {resolveI18n(f.label, t) || f.name}
                  {f.mandatory && <span style={{ color: 'var(--cs-danger)' }}> *</span>}
                </label>
              </div>
            ) : (
              <div key={f.name} style={{ marginBottom: '10px' }}>
                <label style={{ display: 'block', fontSize: '12px', color: 'var(--apb-text)', marginBottom: '3px' }}>
                  {resolveI18n(f.label, t) || f.name}
                  {f.mandatory && <span style={{ color: 'var(--cs-danger)' }}> *</span>}
                </label>
                {f.type === 'select' && (Array.isArray(f.options) || f.mappingList || f.optionsQuery) ? (
                  /* A select offers the permitted values instead of letting the user type them. */
                  <select
                    aria-label={resolveI18n(f.label, t) || f.name}
                    value={values[f.name] || ''}
                    onChange={e => setValue(f.name, e.target.value)}
                    style={{
                      width: '100%',
                      padding: '6px 8px',
                      border: '1px solid var(--apb-border)',
                      borderRadius: 'var(--apb-radius-sm)',
                      fontSize: '14px'
                    }}
                  >
                    {!values[f.name] && <option value="">{t('table.chooseOption', { defaultValue: 'Choose...' })}</option>}
                    {optionsFor(f).map(o => (
                      <option key={o.value} value={o.value}>
                        {resolveI18n(o.label, t)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type={
                      f.type === 'number'
                        ? 'number'
                        : f.type === 'password'
                          ? 'password'
                          : f.type === 'date'
                            ? 'date'
                            : f.type === 'datetime'
                              ? 'datetime-local'
                              : 'text'
                    }
                    aria-label={resolveI18n(f.label, t) || f.name}
                    value={values[f.name] || ''}
                    onChange={e => setValue(f.name, e.target.value)}
                    style={{
                      width: '100%',
                      padding: '6px 8px',
                      border: '1px solid var(--apb-border)',
                      borderRadius: 'var(--apb-radius-sm)',
                      fontSize: '14px'
                    }}
                  />
                )}
              </div>
            )
          )}
          {dialogError && (
            <div
              style={{
                marginTop: '4px',
                padding: '6px 8px',
                borderRadius: 'var(--apb-radius-sm)',
                background: 'color-mix(in srgb, var(--cs-danger) 10%, var(--apb-surface))',
                border: '1px solid color-mix(in srgb, var(--cs-danger) 38%, var(--apb-surface))',
                color: 'color-mix(in srgb, var(--cs-danger) 75%, var(--apb-heading))',
                fontSize: '12px'
              }}
            >
              {dialogError}
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '12px' }}>
            <button
              onClick={onCancel}
              style={{
                color: 'var(--apb-text)',
                padding: '6px 12px',
                border: '1px solid var(--apb-border)',
                borderRadius: 'var(--apb-radius-sm)',
                background: 'var(--apb-surface)',
                cursor: 'pointer',
                fontSize: '14px'
              }}
            >
              {t('common.cancel', { defaultValue: 'Cancel' })}
            </button>
            <button
              onClick={onSubmit}
              style={{
                padding: '6px 12px',
                border: 'none',
                borderRadius: 'var(--apb-radius-sm)',
                background: 'var(--cs-accent)',
                color: 'var(--cs-on-accent, #fff)',
                cursor: 'pointer',
                fontSize: '14px'
              }}
            >
              {t('common.continue', { defaultValue: 'Continue' })}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

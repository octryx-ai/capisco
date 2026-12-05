import React from 'react';
import type { ActionButtonConfig } from '../shared/types';
import { resolveI18n } from '../../../utils/textResolve';
import type { TFunc } from '../../../../utils/translateFunction';

/** What the input dialog of an action shows and has collected so far. */
export interface ActionRequestState {
  show: boolean;
  action: ActionButtonConfig | null;
  fields: Array<{
    name: string;
    label: string;
    /** text | number | password | select */
    type?: string;
    /** select only: the permitted values */
    options?: Array<{ value: string; label?: string } | string>;
    /**
     * Choose from a maintained mapping list instead of from hard-coded
     * options - only this way does the choice change with the list rather
     * than with a page deployment.
     */
    mappingList?: string;
    default?: string;
    mandatory?: boolean;
  }>;
  /** Title from the dialog management; empty = the button's label. */
  title?: string;
  values: Record<string, string>;
}

type ActionRequestDialogProps = {
  t: TFunc;
  requestDialog: ActionRequestState;
  setRequestDialog: React.Dispatch<React.SetStateAction<ActionRequestState>>;
  dialogError: string | null;
  setDialogError: (value: string | null) => void;
  listValues: Record<string, Array<{ value: string; label: string }>>;
  submitRequestDialog: () => void;
};

/** The input dialog of an action that asks for values (text, number, password or a choice) before it runs. */
export function ActionRequestDialog({
  t,
  requestDialog,
  setRequestDialog,
  dialogError,
  setDialogError,
  listValues,
  submitRequestDialog
}: ActionRequestDialogProps) {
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
        <div style={{ backgroundColor: 'var(--apb-surface)', borderRadius: 'var(--apb-radius)', padding: '20px', width: '380px', maxWidth: '90%' }}>
          <h3 style={{ margin: '0 0 12px', fontSize: '14px', fontWeight: 600 }}>{resolveI18n(requestDialog.title || requestDialog.action.label, t)}</h3>
          {requestDialog.fields.map(f =>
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
                    checked={String(requestDialog.values[f.name] ?? f.default ?? 'false') === 'true'}
                    onChange={e =>
                      setRequestDialog(prev => ({
                        ...prev,
                        values: { ...prev.values, [f.name]: e.target.checked ? 'true' : 'false' }
                      }))
                    }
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
                {f.type === 'select' && (Array.isArray(f.options) || f.mappingList) ? (
                  /* A select - it offers the permitted values instead of
                   letting the user type them. */
                  <select
                    value={requestDialog.values[f.name] || ''}
                    onChange={e => setRequestDialog(prev => ({ ...prev, values: { ...prev.values, [f.name]: e.target.value } }))}
                    style={{
                      width: '100%',
                      padding: '6px 8px',
                      border: '1px solid var(--apb-border)',
                      borderRadius: 'var(--apb-radius-sm)',
                      fontSize: '14px'
                    }}
                  >
                    {(f.mappingList ? listValues[f.mappingList] || [] : f.options || []).map((o: any) => (
                      <option key={o.value ?? o} value={o.value ?? o}>
                        {resolveI18n(o.label ?? o.value ?? o, t)}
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
                    value={requestDialog.values[f.name] || ''}
                    onChange={e => setRequestDialog(prev => ({ ...prev, values: { ...prev.values, [f.name]: e.target.value } }))}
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
              onClick={() => {
                setDialogError(null);
                setRequestDialog({ show: false, action: null, fields: [], values: {} });
              }}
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
              onClick={submitRequestDialog}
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

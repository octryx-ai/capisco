import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { getBackendUrl, getAuthHeaders } from '../../utils/backend';
import { resolveI18n, substituteVars } from '../../utils/textResolve';

interface FormField {
  name: string;
  label: string;
  type?: string; // text | number | date | datetime | textarea | checkbox
  required?: boolean;
  defaultValue?: string;
}

const parseFields = (raw: any): FormField[] => {
  if (!raw) return [];
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

/**
 * Form widget: a declarative input mask that, through /api/datasets/{id}/write,
 * runs an INSERT or UPDATE (the write path only targets local data sources).
 *
 * Properties:
 * - dataset (id), table (the target table), operation ('INSERT'|'UPDATE')
 * - fields (JSON-Array {name,label,type,required,defaultValue})
 * - whereField (for UPDATE: the column for WHERE, value from the selection)
 * - listenTo: global variable used to prefill (the selected row)
 */
export const FormComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const fields = parseFields(component.properties?.fields);
  const [formData, setFormData] = useState<Record<string, any>>({});
  const [status, setStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Prefill from the selected row / page parameters
  useEffect(() => {
    const listenSource = component.properties?.listenTo || 'capiscoSelectedRow';
    const apply = () => {
      const row = (window as any)[listenSource];
      const initial: Record<string, any> = {};
      fields.forEach(f => {
        if (row && row[f.name] !== undefined && row[f.name] !== null) {
          initial[f.name] = row[f.name];
        } else if (f.defaultValue) {
          initial[f.name] = substituteVars(f.defaultValue, row);
        }
      });
      if (Object.keys(initial).length > 0) {
        setFormData(prev => ({ ...initial, ...prev }));
      }
    };
    apply();
    const handler = () => apply();
    document.addEventListener('row-selected', handler);
    return () => document.removeEventListener('row-selected', handler);
  }, [component.properties?.listenTo, component.properties?.fields]);

  const setValue = (name: string, value: any) => {
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (editMode) return;
      const datasetId = (component as any).dataset;
      const table = component.properties?.table;
      const operation = (component.properties?.operation || 'INSERT').toUpperCase();
      if (!datasetId || !table) {
        setStatus({
          ok: false,
          msg: t('widget.form.notConfigured', {
            defaultValue: 'The form is not configured completely (dataset/table missing).'
          })
        });
        return;
      }
      // Check the required fields
      for (const f of fields) {
        if (f.required && (formData[f.name] === undefined || formData[f.name] === '')) {
          setStatus({
            ok: false,
            msg: t('widget.form.requiredMissing', {
              defaultValue: 'Required field missing: {{field}}',
              field: resolveI18n(f.label, t) || f.name
            })
          });
          return;
        }
      }
      const values: Record<string, any> = {};
      fields.forEach(f => {
        if (formData[f.name] !== undefined && formData[f.name] !== '') {
          values[f.name] = f.type === 'number' ? Number(formData[f.name]) : formData[f.name];
        }
      });
      const body: any = { operation, table, values };
      if (operation === 'UPDATE') {
        const whereField = component.properties?.whereField;
        const row = (window as any)[component.properties?.listenTo || 'capiscoSelectedRow'];
        if (whereField && row && row[whereField] !== undefined) {
          body.where = { [whereField]: row[whereField] };
        } else {
          setStatus({
            ok: false,
            msg: t('widget.form.updateNeedsWhere', {
              defaultValue: 'UPDATE needs a selection with a WHERE field.'
            })
          });
          return;
        }
      }
      try {
        setSubmitting(true);
        setStatus(null);
        const resp = await fetch(`${getBackendUrl()}/api/datasets/${datasetId}/write`, {
          method: 'POST',
          headers: { ...getAuthHeaders(true), 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          credentials: 'include'
        });
        const result = await resp.json();
        if (resp.ok && result.success) {
          setStatus({
            ok: true,
            msg: t('widget.form.saved', {
              defaultValue: 'Saved ({{n}} row(s)).',
              n: result.affectedRows
            })
          });
          if (operation === 'INSERT') setFormData({});
          document.dispatchEvent(new CustomEvent('appbuilder-data-changed', { detail: { table } }));
        } else {
          setStatus({ ok: false, msg: result.error || t('widget.form.saveFailed', { defaultValue: 'Saving failed.' }) });
        }
      } catch (err) {
        setStatus({ ok: false, msg: t('widget.errorColon', { defaultValue: 'Error: ' }) + (err instanceof Error ? err.message : String(err)) });
      } finally {
        setSubmitting(false);
      }
    },
    [component, editMode, fields, formData, t]
  );

  const title = resolveI18n(component.content, t);

  return (
    <form
      onSubmit={handleSubmit}
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: 'var(--apb-surface)',
        border: '1px solid var(--apb-border)',
        borderRadius: 'var(--apb-radius)',
        padding: '12px',
        overflow: 'auto'
      }}
    >
      {title && <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--apb-text)', marginBottom: '10px' }}>{title}</div>}
      {fields.length === 0 && (
        <div style={{ fontSize: '12px', color: 'var(--apb-muted)' }}>{t('widget.form.noFields', { defaultValue: 'No fields configured.' })}</div>
      )}
      {fields.map(f => {
        const label = resolveI18n(f.label, t) || f.name;
        const val = formData[f.name] ?? '';
        const common = {
          style: {
            width: '100%',
            padding: '6px 8px',
            border: '1px solid var(--apb-border-field)',
            borderRadius: 'var(--apb-radius-sm)',
            fontSize: '14px'
          } as React.CSSProperties
        };
        return (
          <div key={f.name} style={{ marginBottom: '10px' }}>
            <label style={{ display: 'block', fontSize: '12px', color: 'var(--apb-text)', marginBottom: '3px' }}>
              {label}
              {f.required ? ' *' : ''}
            </label>
            {f.type === 'textarea' ? (
              <textarea {...common} value={val} onChange={e => setValue(f.name, e.target.value)} />
            ) : f.type === 'checkbox' ? (
              <input type="checkbox" checked={!!val} onChange={e => setValue(f.name, e.target.checked ? 1 : 0)} />
            ) : (
              <input
                type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : f.type === 'datetime' ? 'datetime-local' : 'text'}
                {...common}
                value={val}
                onChange={e => setValue(f.name, e.target.value)}
              />
            )}
          </div>
        );
      })}
      {status && (
        <div
          style={{ fontSize: '12px', marginBottom: '8px', color: status.ok ? 'var(--cs-ok)' : 'color-mix(in srgb, var(--cs-danger) 70%, var(--apb-heading))' }}
        >
          {status.msg}
        </div>
      )}
      <button
        type="submit"
        disabled={submitting || editMode}
        style={{
          marginTop: 'auto',
          padding: '8px 14px',
          backgroundColor: editMode ? 'var(--apb-placeholder)' : 'var(--cs-accent)',
          color: editMode ? '#fff' : 'var(--cs-on-accent, #fff)',
          border: 'none',
          borderRadius: 'var(--apb-radius-sm)',
          fontSize: '14px',
          cursor: editMode ? 'default' : 'pointer',
          alignSelf: 'flex-start'
        }}
      >
        {submitting
          ? t('widget.form.saving', { defaultValue: 'Saving...' })
          : resolveI18n(component.properties?.submitLabel, t) || t('widget.save', { defaultValue: 'Save' })}
      </button>
    </form>
  );
};

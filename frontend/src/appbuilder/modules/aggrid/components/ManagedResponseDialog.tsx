import React, { useState } from 'react';
import { X, Copy, Check } from 'lucide-react';
import i18next from 'i18next';
import { resolveI18n } from '../../../utils/textResolve';
import { translate } from '../../../utils/translate';

/**
 * A managed response dialog: shows values FROM THE RESULT of a run. Typical shapes are a two-column dialog
 * with a label and a value from the response per field, or a single field to copy.
 */

export interface ManagedDialogField {
  name: string;
  label: string;
  type?: string;
  /** Binding into the result, e.g. "${output.read.item.key}". */
  value?: string;
  column?: number;
  copyable?: boolean;
}

interface Props {
  title?: string;
  fields: ManagedDialogField[];
  /** The complete result of the run. */
  result: any;
  onClose: () => void;
}

/**
 * Look up a path in the result ("output.values.data.0.id").
 * If an intermediate step is missing the value stays empty - a half-resolved
 * string would be more misleading than nothing.
 */
const valueAtPath = (source: any, path: string): any => {
  return path.trim().split('.').reduce((current: any, part: string) => {
    if (current === null || current === undefined) return undefined;
    const index = Number(part);
    if (Array.isArray(current) && Number.isInteger(index)) return current[index];
    return current[part];
  }, source);
};

/** Resolve ${...} in the field value against the result. */
export const resolve = (template: string | undefined, result: any): string => {
  if (!template) return '';
  return String(template).replace(/\$\{([^}]+)\}/g, (_matches, path) => {
    const value = valueAtPath(result, path);
    if (value === null || value === undefined) return '';
    return typeof value === 'object' ? JSON.stringify(value) : String(value);
  });
};

export const ManagedResponseDialog: React.FC<Props> = ({ title, fields, result, onClose }) => {
  const [copied, setCopied] = useState<string | null>(null);

  // Group by column - this is how multi-column dialogs come about without the
  // page having to be built for it.
  const columns = Array.from(new Set(fields.map((f) => f.column || 1))).sort((a, b) => a - b);

  const copy = async (name: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(name);
      setTimeout(() => setCopied(null), 1500);
    } catch (e) {
      /* clipboard unavailable - the value is readable on screen anyway */
    }
  };

  return (
    <div
      style={{
        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
        backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex',
        justifyContent: 'center', alignItems: 'center', zIndex: 1000
      }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div style={{
        backgroundColor: 'var(--apb-surface)', borderRadius: 'var(--apb-radius)', padding: '20px',
        maxWidth: '760px', width: '92%', maxHeight: '85vh', overflow: 'auto',
        boxShadow: 'var(--apb-shadow-float)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 600 }}>
            {resolveI18n(title || '', i18next.t.bind(i18next) as any)
              || translate('workflow.result.title', 'Workflow result')}
          </h3>
          <button onClick={onClose} style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'var(--apb-muted)' }}>
            <X size={20} />
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))`, gap: '18px' }}>
          {columns.map((column) => (
            <div key={column}>
              {fields.filter((f) => (f.column || 1) === column).map((f) => {
                const value = resolve(f.value, result);
                return (
                  <div key={f.name || f.label} style={{ marginBottom: '10px' }}>
                    <div style={{ fontSize: '12px', color: 'var(--apb-muted)', marginBottom: '2px' }}>
                      {resolveI18n(f.label, i18next.t.bind(i18next) as any) || f.name}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <div style={{
                        fontSize: '14px', fontFamily: 'monospace', wordBreak: 'break-all',
                        color: value ? 'var(--apb-text)' : 'var(--apb-placeholder)'
                      }}>
                        {/* Show empty values as such - a blank field would
                            leave open whether there was nothing or whether
                            nothing arrived. */}
                        {value || '—'}
                      </div>
                      {f.copyable && value && (
                        <button
                          onClick={() => copy(f.name || f.label, value)}
                          title={translate('common.copy', 'Copy')}
                          style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'var(--apb-muted)', padding: 0 }}
                        >
                          {copied === (f.name || f.label) ? <Check size={13} color="currentColor" style={{ color: 'var(--cs-ok)' }} /> : <Copy size={13} />}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '16px' }}>
          <button
            onClick={onClose}
            style={{
              padding: '8px 16px', backgroundColor: 'var(--apb-surface-alt)',
              color: 'var(--apb-text)', border: '1px solid var(--apb-border)',
              borderRadius: 'var(--apb-radius-sm)', cursor: 'pointer', fontSize: '14px'
            }}
          >
            {translate('common.close', 'Close')}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ManagedResponseDialog;

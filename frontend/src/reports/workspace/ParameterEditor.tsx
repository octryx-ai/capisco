import React from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2 } from 'lucide-react';
import type { ReportParameter, ReportParameterType } from '../model/types';
import { MAX_PARAMETERS, PARAMETER_NAME, PARAMETER_TYPES } from '../model/defaults';
import { PERIOD_PRESETS } from '../params/reportParams';

interface Props {
  parameters: ReportParameter[];
  onChange: (next: ReportParameter[]) => void;
}

const defaultFor = (type: ReportParameterType): ReportParameter['default'] =>
  type === 'tenant' ? 'user' : type === 'period' ? 'previousMonth' : type === 'boolean' ? false : type === 'number' ? 0 : '';

/** The report's parameters (tenant, period, free ones) with their defaults. */
export const ParameterEditor: React.FC<Props> = ({ parameters, onChange }) => {
  const { t } = useTranslation();
  const update = (index: number, patch: Partial<ReportParameter>) => onChange(parameters.map((p, i) => (i === index ? { ...p, ...patch } : p)));
  const add = () => {
    let n = parameters.length + 1;
    while (parameters.some(p => p.name === `value${n}`)) n += 1;
    onChange([...parameters, { name: `value${n}`, type: 'text', label: '', default: '' }]);
  };
  const names = parameters.map(p => p.name);
  const typeLabel = (type: string) => t(`reports.param.type.${type}`, { defaultValue: type });
  return (
    <div className="rb-field" style={{ gap: 6 }}>
      {parameters.map((p, index) => {
        const nameInvalid = !PARAMETER_NAME.test(p.name) || names.indexOf(p.name) !== index;
        return (
          <div key={index} className="rb-card">
            <div className="rb-row">
              <input
                type="text"
                aria-label={t('reports.param.name', { defaultValue: 'Name' })}
                value={p.name}
                aria-invalid={nameInvalid}
                style={{ flex: 1, fontFamily: 'IBM Plex Mono, monospace' }}
                onChange={e => update(index, { name: e.target.value })}
              />
              <select
                aria-label={t('reports.param.typeLabel', { defaultValue: 'Type' })}
                value={p.type}
                onChange={e => {
                  const type = e.target.value as ReportParameterType;
                  update(index, { type, default: defaultFor(type) });
                }}
              >
                {PARAMETER_TYPES.map(type => (
                  <option key={type} value={type}>
                    {typeLabel(type)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="rb-btn rb-btn--icon rb-btn--danger"
                onClick={() => onChange(parameters.filter((_, i) => i !== index))}
                aria-label={t('reports.param.remove', { defaultValue: 'Remove parameter' })}
              >
                <Trash2 size={13} />
              </button>
            </div>
            {nameInvalid && (
              <span className="rb-err">
                {t('reports.param.nameInvalid', { defaultValue: 'Lower-case letter first, then letters, digits or _ (max. 40), unique.' })}
              </span>
            )}
            <label className="rb-field">
              <span>{t('reports.param.label', { defaultValue: 'Label' })}</span>
              <input type="text" value={p.label || ''} onChange={e => update(index, { label: e.target.value })} />
            </label>
            <label className="rb-field">
              <span>{t('reports.param.default', { defaultValue: 'Default' })}</span>
              {p.type === 'tenant' ? (
                <select value={String(p.default ?? 'user')} onChange={e => update(index, { default: e.target.value })}>
                  <option value="user">{t('reports.param.tenantUser', { defaultValue: "The reader's own tenant" })}</option>
                  <option value="all">{t('reports.param.tenantAll', { defaultValue: 'All visible tenants' })}</option>
                  {!['user', 'all'].includes(String(p.default ?? 'user')) && <option value={String(p.default)}>{String(p.default)}</option>}
                </select>
              ) : p.type === 'period' ? (
                <select value={String(p.default ?? 'previousMonth')} onChange={e => update(index, { default: e.target.value })}>
                  {PERIOD_PRESETS.map(preset => (
                    <option key={preset} value={preset}>
                      {t(`reports.period.${preset}`, { defaultValue: preset })}
                    </option>
                  ))}
                </select>
              ) : p.type === 'boolean' ? (
                <select value={String(p.default === true)} onChange={e => update(index, { default: e.target.value === 'true' })}>
                  <option value="true">{t('reports.param.yes', { defaultValue: 'Yes' })}</option>
                  <option value="false">{t('reports.param.no', { defaultValue: 'No' })}</option>
                </select>
              ) : (
                <input
                  type={p.type === 'number' ? 'number' : p.type === 'date' ? 'text' : 'text'}
                  value={p.default === undefined ? '' : String(p.default)}
                  placeholder={p.type === 'date' ? 'YYYY-MM-DD / today / yesterday' : undefined}
                  onChange={e => update(index, { default: p.type === 'number' ? Number(e.target.value) : e.target.value })}
                />
              )}
            </label>
            {p.type === 'select' && (
              <label className="rb-field">
                <span>{t('reports.param.options', { defaultValue: 'Options (one value per line, "value=label")' })}</span>
                <textarea
                  rows={3}
                  value={(p.options || []).map(o => (o.label ? `${o.value}=${o.label}` : o.value)).join('\n')}
                  onChange={e =>
                    update(index, {
                      options: e.target.value
                        .split('\n')
                        .map(l => l.trim())
                        .filter(Boolean)
                        .slice(0, 50)
                        .map(l => {
                          const [value, ...rest] = l.split('=');
                          return rest.length ? { value: value.trim(), label: rest.join('=').trim() } : { value: value.trim() };
                        })
                    })
                  }
                />
              </label>
            )}
            <label className="rb-check">
              <input type="checkbox" checked={p.required === true} onChange={e => update(index, { required: e.target.checked })} />
              {t('reports.param.required', { defaultValue: 'Required' })}
            </label>
          </div>
        );
      })}
      <button type="button" className="rb-btn" onClick={add} disabled={parameters.length >= MAX_PARAMETERS}>
        <Plus size={13} /> {t('reports.param.add', { defaultValue: 'Add parameter' })}
      </button>
      <span className="rb-hint">
        {t('reports.param.hint', {
          defaultValue: 'Queries read a value as {{sql}} (period: {{sqlFrom}} / .to), texts as {{text}}.',
          sql: '${report.<name>}',
          sqlFrom: '${report.<name>.from}',
          text: '{{report.<name>.label}}'
        })}
      </span>
    </div>
  );
};

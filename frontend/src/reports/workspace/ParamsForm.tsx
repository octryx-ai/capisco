import React from 'react';
import { useTranslation } from 'react-i18next';
import type { ReportParameter } from '../model/types';
import { PERIOD_PRESETS } from '../params/reportParams';

interface Props {
  parameters: ReportParameter[];
  form: Record<string, string>;
  onChange: (next: Record<string, string>) => void;
  /** For tenant parameters: the tenants the reader sees. */
  tenants?: { id: number | string; name: string }[];
}

/** Values for the report's parameters; empty = the parameter's default. */
export const ParamsForm: React.FC<Props> = ({ parameters, form, onChange, tenants = [] }) => {
  const { t } = useTranslation();
  const set = (name: string, value: string) => onChange({ ...form, [name]: value });
  if (parameters.length === 0) return <p className="rb-hint">{t('reports.params.none', { defaultValue: 'This report has no parameters.' })}</p>;
  return (
    <div className="rb-field" style={{ gap: 10 }}>
      {parameters.map(p => {
        const id = `rb-param-${p.name}`;
        const value = form[p.name] ?? '';
        const label = p.label || p.name;
        const range = /^(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})$/.exec(value);
        return (
          <div key={p.name} className="rb-field">
            <label htmlFor={id}>
              <span>
                {label}
                {p.required ? ' *' : ''}
              </span>
            </label>
            {p.type === 'period' ? (
              <div className="rb-row" style={{ justifyContent: 'flex-start', flexWrap: 'wrap' }}>
                <select
                  id={id}
                  value={range ? 'custom' : value}
                  onChange={e =>
                    set(
                      p.name,
                      e.target.value === 'custom' ? `${new Date().toISOString().slice(0, 8)}01..${new Date().toISOString().slice(0, 10)}` : e.target.value
                    )
                  }
                >
                  <option value="">
                    {t('reports.params.default', {
                      defaultValue: 'Default ({{value}})',
                      value: t(`reports.period.${String(p.default || 'previousMonth')}`, { defaultValue: String(p.default || 'previousMonth') })
                    })}
                  </option>
                  {PERIOD_PRESETS.map(preset => (
                    <option key={preset} value={preset}>
                      {t(`reports.period.${preset}`, { defaultValue: preset })}
                    </option>
                  ))}
                  <option value="custom">{t('reports.period.custom', { defaultValue: 'From - to' })}</option>
                </select>
                {range && (
                  <>
                    <input
                      type="date"
                      aria-label={t('reports.params.from', { defaultValue: 'From' })}
                      value={range[1]}
                      onChange={e => set(p.name, `${e.target.value}..${range[2]}`)}
                    />
                    <input
                      type="date"
                      aria-label={t('reports.params.to', { defaultValue: 'To (exclusive)' })}
                      value={range[2]}
                      onChange={e => set(p.name, `${range[1]}..${e.target.value}`)}
                    />
                  </>
                )}
              </div>
            ) : p.type === 'tenant' ? (
              tenants.length > 0 ? (
                <select id={id} value={value} onChange={e => set(p.name, e.target.value)}>
                  <option value="">
                    {t('reports.params.tenantDefault', {
                      defaultValue: 'Default ({{value}})',
                      value:
                        String(p.default ?? 'user') === 'user'
                          ? t('reports.param.tenantUser', { defaultValue: "The reader's own tenant" })
                          : String(p.default) === 'all'
                            ? t('reports.param.tenantAll', { defaultValue: 'All visible tenants' })
                            : String(p.default)
                    })}
                  </option>
                  {tenants.map(tn => (
                    <option key={tn.id} value={String(tn.id)}>
                      {tn.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id={id}
                  type="text"
                  inputMode="numeric"
                  placeholder={t('reports.params.tenantId', { defaultValue: 'Tenant id (empty = default)' })}
                  value={value}
                  onChange={e => set(p.name, e.target.value)}
                />
              )
            ) : p.type === 'boolean' ? (
              <select id={id} value={value} onChange={e => set(p.name, e.target.value)}>
                <option value="">{t('reports.params.defaultPlain', { defaultValue: 'Default' })}</option>
                <option value="true">{t('reports.param.yes', { defaultValue: 'Yes' })}</option>
                <option value="false">{t('reports.param.no', { defaultValue: 'No' })}</option>
              </select>
            ) : p.type === 'select' ? (
              <select id={id} value={value} onChange={e => set(p.name, e.target.value)}>
                <option value="">{t('reports.params.defaultPlain', { defaultValue: 'Default' })}</option>
                {(p.options || []).map(o => (
                  <option key={o.value} value={o.value}>
                    {o.label || o.value}
                  </option>
                ))}
              </select>
            ) : (
              <input
                id={id}
                type={p.type === 'number' ? 'number' : p.type === 'date' ? 'date' : 'text'}
                value={value}
                placeholder={p.default !== undefined ? String(p.default) : ''}
                onChange={e => set(p.name, e.target.value)}
              />
            )}
          </div>
        );
      })}
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getBackendUrl, getAuthHeaders } from '../../utils/backend';
import type { PageQueryDef } from '../../store/slices/pageQuerySlice';
import { PropField } from '../props';

/**
 * Editor for a page query of kind=provider: choose a server-side registered
 * data provider and fill its declared parameters. The catalogue
 * (GET /api/page-providers) drives the form, so a new provider needs no new
 * editor.
 */

export interface ProviderColumn {
  name: string;
  type: string;
  label?: string;
}
export interface ProviderParam {
  name: string;
  type: string;
  required?: boolean;
  label?: string;
  options?: string[] | null;
}
export interface ProviderDescriptor {
  id: string;
  label: string;
  description?: string;
  available: boolean;
  unavailableReason?: string | null;
  columns: ProviderColumn[];
  params: ProviderParam[];
  minRefreshMs?: number;
}

let catalogue: Promise<ProviderDescriptor[]> | null = null;
/** One catalogue request per editor session; a failed request is retried next time. */
export const loadProviderCatalogue = (): Promise<ProviderDescriptor[]> => {
  if (!catalogue) {
    catalogue = fetch(`${getBackendUrl()}/api/page-providers`, { headers: getAuthHeaders(), credentials: 'include' })
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(d => (Array.isArray(d) ? (d as ProviderDescriptor[]) : []))
      .catch(error => {
        catalogue = null;
        throw error;
      });
  }
  return catalogue;
};
export const resetProviderCatalogue = () => {
  catalogue = null;
};

interface Props {
  query: PageQueryDef;
  onChange: (patch: Partial<PageQueryDef>) => void;
}

export const ProviderQueryEditor: React.FC<Props> = ({ query, onChange }) => {
  const { t } = useTranslation();
  const [providers, setProviders] = useState<ProviderDescriptor[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    loadProviderCatalogue()
      .then(list => {
        if (alive) {
          setProviders(list);
          setFailed(false);
        }
      })
      .catch(() => {
        if (alive) {
          setProviders([]);
          setFailed(true);
        }
      });
    return () => {
      alive = false;
    };
  }, []);

  const selected = providers?.find(p => p.id === query.providerId);
  const params = query.params || {};
  const setParam = (name: string, value: string) => {
    const next = { ...params };
    if (value === '') delete next[name];
    else next[name] = value;
    onChange({ params: next });
  };

  const unavailable =
    selected && !selected.available
      ? (selected.unavailableReason?.startsWith('pageProvider.') &&
          t(`pageProvider.${selected.unavailableReason.slice('pageProvider.'.length)}`, { defaultValue: selected.unavailableReason })) ||
        selected.unavailableReason ||
        t('pageQueries.providerUnavailable', { defaultValue: 'unavailable' })
      : '';
  const warning = failed
    ? t('pageQueries.providersFailed', { defaultValue: 'The provider catalogue could not be loaded.' })
    : query.providerId && providers && !selected
      ? t('pageQueries.providerUnknown', { defaultValue: 'This provider is not registered here.' })
      : unavailable;

  return (
    <div data-testid="provider-query-editor" className="apb-prop-group">
      <PropField
        id={`provider-${query.name}`}
        label={t('pageQueries.provider', { defaultValue: 'Data provider' })}
        hint={providers === null ? t('pageQueries.providersLoading', { defaultValue: 'Loading providers…' }) : selected?.description || undefined}
        error={warning || undefined}
      >
        <select value={query.providerId || ''} onChange={e => onChange({ providerId: e.target.value || undefined, params: {} })}>
          <option value="">{t('pageQueries.selectProvider', { defaultValue: '-- Select provider --' })}</option>
          {(providers || []).map(p => (
            <option key={p.id} value={p.id}>
              {p.label}
              {p.available ? '' : ` (${t('pageQueries.providerUnavailable', { defaultValue: 'unavailable' })})`}
            </option>
          ))}
          {query.providerId && providers && !selected && <option value={query.providerId}>{query.providerId}</option>}
        </select>
      </PropField>
      {selected?.params.map(param => {
        const value = params[param.name];
        const label = `${param.label || param.name}${param.required ? ' *' : ''}`;
        return (
          <PropField key={param.name} id={`provider-${query.name}-${param.name}`} label={label}>
            {param.options && param.options.length > 0 ? (
              <select value={value == null ? '' : String(value)} onChange={e => setParam(param.name, e.target.value)}>
                <option value="">—</option>
                {param.options.map(option => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            ) : (
              <input
                value={value == null ? '' : String(value)}
                placeholder={t('pageQueries.providerParamPlaceholder', { defaultValue: 'Value or ${filter.x}' })}
                onChange={e => setParam(param.name, e.target.value)}
              />
            )}
          </PropField>
        );
      })}
      {selected && selected.columns.length > 0 && (
        <p className="apb-prop-field__hint">
          {t('pageQueries.providerColumns', { defaultValue: 'Columns' })}: <span className="apb-prop-mono">{selected.columns.map(c => c.name).join(', ')}</span>
        </p>
      )}
    </div>
  );
};

export default ProviderQueryEditor;

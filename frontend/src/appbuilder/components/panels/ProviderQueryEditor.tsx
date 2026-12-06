import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { loadProviderCatalogue, type ProviderDescriptor } from '../../utils/providerCatalogue';
import type { PageQueryDef } from '../../store/slices/pageQuerySlice';
import { PropField } from '../props';

/**
 * Editor for a page query of kind=provider: choose a server-side registered
 * data provider and fill its declared parameters. The catalogue
 * (GET /api/page-providers) drives the form, so a new provider needs no new
 * editor.
 */

export type { ProviderColumn, ProviderParam, ProviderDescriptor } from '../../utils/providerCatalogue';
export { loadProviderCatalogue, resetProviderCatalogue } from '../../utils/providerCatalogue';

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
        <select
          value={query.providerId || ''}
          onChange={e => {
            const chosen = providers?.find(p => p.id === e.target.value);
            onChange({
              providerId: e.target.value || undefined,
              params: {},
              requiredParams: chosen ? chosen.params.filter(p => p.required).map(p => p.name) : undefined
            });
          }}
        >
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

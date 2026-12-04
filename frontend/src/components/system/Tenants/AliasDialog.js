import React, { useState, useEffect, useCallback } from 'react';
import { X } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { toast } from 'react-toastify';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { DialogShell } from '../../ui';
import {
  UNSET, EMPTY, SET, isMany, readable, toFormState, toStored,
} from './propertyValueState';

/** An alias resolves each configured value from its own override or its tenant. The form displays both values to explain inheritance. */
const AliasDialog = ({ isOpen, onClose, tenant, alias }) => {
  const { getBackendUrl, getApiHeaders } = useAuth();
  const { translate } = useDynamicTranslation();
  const [isLoading, setIsLoading] = useState(false);
  const [formError, setFormError] = useState(null);

  const [aliasKey, setAliasKey] = useState('');
  const [properties, setProperties] = useState([]);
  const [modes, setModes] = useState({});
  const [texts, setTexts] = useState({});
  const [inherited, setInherited] = useState({});

  const API_URL = getBackendUrl();
  const isEditing = Boolean(alias && alias.id);

  const load = useCallback(async () => {
    if (!tenant) return;
    setIsLoading(true);
    setFormError(null);
    try {
      const [formResponse, inheritedResponse] = await Promise.all([
        fetch(`${API_URL}/api/tenants/form-data`, { headers: getApiHeaders() }),
        fetch(`${API_URL}/api/tenants/${tenant.id}/resolved-values`, { headers: getApiHeaders() }),
      ]);
      if (!formResponse.ok) throw new Error(`HTTP error! status: ${formResponse.status}`);
      const formData = await formResponse.json();
      const available = formData.availableProperties || [];
      setProperties(available);
      setInherited(inheritedResponse.ok ? await inheritedResponse.json() : {});

      setAliasKey(alias ? alias.aliasKey : '');
      const { modes: m, texts: t } = toFormState(available, alias ? alias.propertyValues : {});
      setModes(m);
      setTexts(t);
    } catch (err) {
      console.error('Error loading alias form:', err);
      setFormError(translate('componentTenant.tenant.errorFetchingData', 'Failed to load form data.'));
    } finally {
      setIsLoading(false);
    }
  }, [API_URL, getApiHeaders, tenant, alias, translate]);

  useEffect(() => {
    if (isOpen) load();
  }, [isOpen, load]);

  /** The server sends a key and the values; the sentence is built here. */
  const errorText = async (response) => {
    let body = null;
    try {
      body = await response.json();
    } catch {
      // No body - then only the status is left to report.
    }
    if (body && body.error === 'tenant.alias.keyInUse') {
      return translate('componentTenant.tenant.alias.keyInUse',
        'The id "{value}" already belongs to {tenant}. Each id can name only one tenant.')
        .replace('{value}', body.value ?? '')
        .replace('{tenant}', body.tenant ?? '');
    }
    return (body && body.error) ? String(body.error) : `HTTP error! status: ${response.status}`;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setFormError(null);
    try {
      const payload = {
        aliasKey: aliasKey.trim(),
        propertyValues: toStored(properties, modes, texts),
      };
      const url = isEditing
        ? `${API_URL}/api/tenant-aliases/${alias.id}`
        : `${API_URL}/api/tenant-aliases/by-tenant/${tenant.id}`;
      const response = await fetch(url, {
        method: isEditing ? 'PUT' : 'POST',
        headers: getApiHeaders(),
        body: JSON.stringify(payload),
      });
      if (!response.ok) throw new Error(await errorText(response));
      toast.success(translate('componentTenant.tenant.alias.saved', 'Alias saved.'));
      onClose(true);
    } catch (err) {
      setFormError(err.message);
      toast.error(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen || !tenant) return null;

  const field = (property) => {
    const value = texts[property.id] ?? '';
    const onChange = (e) => setTexts(prev => ({ ...prev, [property.id]: e.target.value }));
    return (
      <>
        <input
          type="text"
          id={`alias-prop-${property.id}`}
          value={value}
          onChange={onChange}
          className={`input mt-1 w-full${isMany(property) ? ' font-mono' : ''}`}
        />
        {isMany(property) && (
          <p className="mt-1 text-xs" style={{ color: 'var(--apb-muted)' }}>
            {translate('componentTenant.tenant.form.listHint', 'Several values, separated by spaces.')}
          </p>
        )}
      </>
    );
  };

  return (
    <DialogShell onClose={() => onClose(false)} width="40rem" labelledBy="aliasdialog-title">
      <div className="flex justify-between items-center mb-4">
        <h2 id="aliasdialog-title" className="text-base font-semibold text-gray-900">
          {isEditing
            ? translate('componentTenant.tenant.alias.editTitle', 'Edit alias')
            : translate('componentTenant.tenant.alias.addTitle', 'Add alias')}
        </h2>
        <button onClick={() => onClose(false)} className="btn-icon">
          <X size={24} />
        </button>
      </div>

      {formError && <div className="mb-4 text-red-600 bg-red-100 p-3 rounded">{formError}</div>}

      <form onSubmit={handleSubmit} className="space-y-6 max-h-[70vh] overflow-y-auto pr-2">
        <div className="border border-gray-200 rounded-md p-4">
          <label htmlFor="aliasKey" className="block text-sm font-medium text-gray-700">
            {translate('componentTenant.tenant.alias.key', 'External tenant ID')}{' '}
            <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            id="aliasKey"
            value={aliasKey}
            onChange={(e) => setAliasKey(e.target.value)}
            required
            className="input mt-1 w-full font-mono"
          />
          <p className="mt-1 text-xs" style={{ color: 'var(--apb-muted)' }}>
            {translate('componentTenant.tenant.alias.keyHint',
              'The id that arrives with an incoming record. It decides which tenant the record is assigned to, so it belongs to one tenant only.')
              .replace('{tenant}', tenant.name)}
          </p>
        </div>

        <div className="border border-gray-200 rounded-md p-4">
          <h3 className="text-lg font-medium mb-1 text-gray-800">
            {translate('componentTenant.tenant.alias.ownValues', 'Configuration of this alias')}
          </h3>
          <p className="text-sm text-gray-600 dark:text-gray-300 mb-3">
            {translate('componentTenant.tenant.alias.ownValuesIntro',
              'Only what differs from {tenant} belongs here; everything else is taken from it.')
              .replace('{tenant}', tenant.name)}
          </p>
          <div className="space-y-4">
            {properties.map((property) => {
              const mode = modes[property.id] || UNSET;
              const from = inherited[property.id];
              return (
                <div key={property.id}>
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor={`alias-prop-${property.id}`} className="block text-sm font-medium text-gray-700">
                      {property.name}
                      {property.key && (
                        <span className="ml-2 font-mono text-xs" style={{ color: 'var(--apb-muted)' }}>
                          {property.key}
                        </span>
                      )}
                    </label>
                    <select
                      aria-label={translate('componentTenant.tenant.form.valueState', 'Value state')}
                      value={mode}
                      onChange={(e) => setModes(prev => ({ ...prev, [property.id]: e.target.value }))}
                      className="input text-xs py-0.5"
                    >
                      <option value={UNSET}>
                        {translate('componentTenant.tenant.form.valueState.unset', 'Inherited')}
                      </option>
                      <option value={EMPTY}>
                        {translate('componentTenant.tenant.form.valueState.empty', 'Explicitly empty')}
                      </option>
                      <option value={SET}>
                        {translate('componentTenant.tenant.form.valueState.set', 'Own value')}
                      </option>
                    </select>
                  </div>
                  {mode === SET && field(property)}
                  {mode === UNSET && (
                    <p className="mt-1 text-xs" style={{ color: 'var(--apb-muted)' }}>
                      {from
                        ? translate('componentTenant.tenant.form.valueState.inherits',
                            'Inherits {value} from {tenant}.')
                            .replace('{value}', readable(property, from.value,
                              translate('componentTenant.tenant.form.valueState.inheritedEmpty', '(empty)')))
                            .replace('{tenant}', from.fromName)
                        : translate('componentTenant.tenant.form.valueState.inheritsNothing',
                            'Not set here, and not set on any tenant above - no value applies.')}
                    </p>
                  )}
                  {mode === EMPTY && (
                    <p className="mt-1 text-xs" style={{ color: 'var(--apb-muted)' }}>
                      {translate('componentTenant.tenant.form.valueState.emptyHint',
                        'Deliberately empty - the value of the parent tenant does not apply.')}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end space-x-3 pt-4 border-t border-gray-200">
          <button type="button" onClick={() => onClose(false)} disabled={isLoading} className="btn-secondary">
            {translate('translation.cancelbutton', 'Cancel')}
          </button>
          <button type="submit" disabled={isLoading} className="btn-primary">
            {isLoading
              ? translate('componentTenant.tenant.form.saving', 'Saving...')
              : translate('componentTenant.tenant.alias.save', 'Save alias')}
          </button>
        </div>
      </form>
    </DialogShell>
  );
};

export default AliasDialog;

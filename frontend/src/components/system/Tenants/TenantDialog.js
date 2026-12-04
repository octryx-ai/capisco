import TenantDataIdSection from './TenantDataIdSection';
import TenantPropertyFields from './TenantPropertyFields';
import React, { useState, useEffect, useCallback } from 'react';
import { X } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { toast } from 'react-toastify';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { DialogShell } from '../../ui';
import { toFormState, toStored } from './propertyValueState';

const TenantDialog = ({ isOpen, onClose, tenantId }) => {
  const { getBackendUrl, getApiHeaders } = useAuth();
  const { translate } = useDynamicTranslation();
  const [isLoading, setIsLoading] = useState(false);
  const [formError, setFormError] = useState(null);

  // Form state
  const [tenantName, setTenantName] = useState('');
  const [parentId, setParentId] = useState('');
  // The value under which the tenant appears in the business data. Any other
  // number of the tenant (another system's) is a tenant property below.
  const [externalKey, setExternalKey] = useState('');
  const [propertyValues, setPropertyValues] = useState({});
  const [propertyModes, setPropertyModes] = useState({});
  /*
   * What the SELECTED PARENT holds, resolved through its own parents. That is
   * exactly what this tenant inherits wherever it holds nothing of its own,
   * and "inherited" without the value behind it is a promise nobody can check.
   */
  const [inherited, setInherited] = useState({});

  // Data for form rendering
  const [availableProperties, setAvailableProperties] = useState([]);
  const [availableParents, setAvailableParents] = useState([]);

  const isEditing = tenantId !== null;
  const API_URL = getBackendUrl();

  // Fetch data needed for the form
  const fetchFormData = useCallback(async () => {
    setIsLoading(true);
    setFormError(null);
    try {
      const url = `${API_URL}/api/tenants/form-data${isEditing ? `?tenantId=${tenantId}` : ''}`;
      const response = await fetch(url, { headers: getApiHeaders() });
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      const data = await response.json();

      const properties = data.availableProperties || [];
      setAvailableProperties(properties);
      setAvailableParents(data.availableParentTenants || []);

      if (isEditing && data.tenant) {
        setTenantName(data.tenant.name || '');
        setParentId(data.tenant.parentId ? String(data.tenant.parentId) : '');
        setExternalKey(data.tenant.externalKey || '');
        const { modes, texts } = toFormState(properties, data.tenant.propertyValues || {});
        setPropertyModes(modes);
        setPropertyValues(texts);
      } else {
        // Reset for create form
        setTenantName('');
        setParentId('');
        setExternalKey('');
        const { modes, texts } = toFormState(properties, {});
        setPropertyModes(modes);
        setPropertyValues(texts);
      }
    } catch (err) {
      console.error('Error fetching form data:', err);
      setFormError(translate('componentTenant.tenant.errorFetchingData', 'Failed to load form data.') + ' ' + err.message);
      toast.error(translate('componentTenant.tenant.errorFetchingData', 'Failed to load form data.'));
    } finally {
      setIsLoading(false);
    }
  }, [API_URL, getApiHeaders, tenantId, isEditing, translate]);

  useEffect(() => {
    if (isOpen) {
      fetchFormData();
    }
  }, [isOpen, fetchFormData]);

  useEffect(() => {
    if (!isOpen || !parentId) {
      setInherited({});
      return;
    }
    let current = true;
    (async () => {
      try {
        const response = await fetch(`${API_URL}/api/tenants/${parentId}/resolved-values`, { headers: getApiHeaders() });
        const data = response.ok ? await response.json() : {};
        if (current) setInherited(data);
      } catch {
        if (current) setInherited({});
      }
    })();
    return () => {
      current = false;
    };
  }, [isOpen, parentId, API_URL, getApiHeaders]);

  const handlePropertyChange = (propId, value) => {
    setPropertyValues(prev => ({ ...prev, [propId]: value }));
  };

  const handleModeChange = (propId, mode) => {
    setPropertyModes(prev => ({ ...prev, [propId]: mode }));
  };

  /** Localise structured server errors with their supplied values and display plain-text responses as sent. */
  const errorText = useCallback(
    async response => {
      const raw = await response.text();
      try {
        const payload = JSON.parse(raw);
        if (payload && payload.error) {
          // English fallbacks of the known keys, so an installation without the row still reads a sentence.
          const fallback =
            {
              'tenant.duplicateDataId':
                'Data ID {value} is already used by tenant "{tenant}". Two tenants with the same identifier would each see the other one\'s rows.',
              'tenant.duplicatePropertyKey':
                'Value {value} of property "{property}" is already used by tenant "{tenant}". It is a tenant key and must be unique.'
            }[payload.error] || payload.error;
          return translate(payload.error, fallback)
            .replace('{value}', payload.value ?? '')
            .replace('{tenant}', payload.tenant ?? '')
            .replace('{property}', payload.property ?? '');
        }
      } catch {
        // Not JSON - then the text is already the message.
      }
      return raw || `HTTP error! status: ${response.status}`;
    },
    [translate]
  );

  const handleSubmit = async e => {
    e.preventDefault();
    setIsLoading(true);
    setFormError(null);

    // Unset values are left out; an explicit empty is sent as such.
    const finalPropertyValues = toStored(availableProperties, propertyModes, propertyValues);

    const tenantData = {
      name: tenantName,
      parentId: parentId ? parseInt(parentId, 10) : null,
      externalKey: externalKey.trim() || null,
      propertyValues: finalPropertyValues
    };

    const url = isEditing ? `${API_URL}/api/tenants/${tenantId}` : `${API_URL}/api/tenants`;
    const method = isEditing ? 'PUT' : 'POST';
    const operation = isEditing ? 'updated' : 'created';

    try {
      const response = await fetch(url, {
        method: method,
        headers: getApiHeaders(),
        body: JSON.stringify(tenantData)
      });

      if (!response.ok) {
        throw new Error(await errorText(response));
      }

      toast.success(translate('componentTenant.tenant.saveSuccess', 'Tenant {operation} successfully!').replace('{operation}', operation));
      onClose(true);
    } catch (err) {
      console.error(`Error ${isEditing ? 'saving' : 'creating'} tenant:`, err);
      setFormError(err.message);
      toast.error(translate('componentTenant.tenant.saveError', 'Error: {message}').replace('{message}', err.message));
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <DialogShell onClose={() => onClose(false)} width="42rem" labelledBy="tenantdialog-dialog-title">
      <div className="flex justify-between items-center mb-4">
        <h2 id="tenantdialog-dialog-title" className="text-base font-semibold text-gray-900">
          {isEditing
            ? translate('componentTenant.tenant.editform.title', 'Edit Tenant')
            : translate('componentTenant.tenant.addform.title', 'Create New Tenant')}
        </h2>
        <button onClick={() => onClose(false)} className="btn-icon">
          <X size={24} />
        </button>
      </div>

      {isLoading && !availableProperties.length && !formError && (
        <div className="text-center p-4">{translate('componentTenant.tenant.loadingForm', 'Loading form...')}</div>
      )}
      {formError && <div className="mb-4 text-red-600 bg-red-100 p-3 rounded">{formError}</div>}

      {!isLoading && (
        <form onSubmit={handleSubmit} className="space-y-6 max-h-[70vh] overflow-y-auto pr-2">
          {/* Basic Info */}
          <div className="border border-gray-200 rounded-md p-4">
            <h3 className="text-lg font-medium mb-3 text-gray-800">{translate('componentTenant.tenant.form.basicInfo', 'Basic Information')}</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="tenantName" className="block text-sm font-medium text-gray-700">
                  {translate('componentTenant.tenant.form.name', 'Tenant Name')} <span className="text-red-500">*</span>
                </label>
                <input type="text" id="tenantName" value={tenantName} onChange={e => setTenantName(e.target.value)} required className="input mt-1 w-full" />
              </div>
              <div>
                <label htmlFor="parentId" className="block text-sm font-medium text-gray-700">
                  {translate('componentTenant.tenant.form.parentTenant', 'Parent Tenant')}
                </label>
                <select id="parentId" value={parentId} onChange={e => setParentId(e.target.value)} className="input mt-1 w-full">
                  <option value="">{translate('componentTenant.tenant.form.noParent', '-- No Parent (Main Tenant) --')}</option>
                  {availableParents.map(parent => (
                    <option key={parent.id} value={String(parent.id)}>
                      {parent.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <TenantDataIdSection isEditing={isEditing} externalKey={externalKey} setExternalKey={setExternalKey} translate={translate} />

          {availableProperties.length > 0 && (
            <TenantPropertyFields
              properties={availableProperties}
              propertyModes={propertyModes}
              propertyValues={propertyValues}
              inherited={inherited}
              onModeChange={handleModeChange}
              onValueChange={handlePropertyChange}
              translate={translate}
            />
          )}
          {availableProperties.length === 0 && !isLoading && (
            <div className="text-center p-4 text-gray-500 dark:text-gray-400 border border-dashed rounded-md">
              {translate('componentTenant.tenant.form.noProperties', 'No custom properties defined yet. You can add them in the "Manage Properties" tab.')}
            </div>
          )}

          {/* Actions */}
          <div className="flex justify-end space-x-3 pt-4 border-t border-gray-200">
            <button type="button" onClick={() => onClose(false)} disabled={isLoading} className="btn-secondary">
              {translate('translation.cancelbutton', 'Cancel')}
            </button>
            <button type="submit" disabled={isLoading} className="btn-primary">
              {isLoading ? translate('componentTenant.tenant.form.saving', 'Saving...') : translate('componentTenant.tenant.form.saveTenant', 'Save Tenant')}
            </button>
          </div>
        </form>
      )}
    </DialogShell>
  );
};

export default TenantDialog;

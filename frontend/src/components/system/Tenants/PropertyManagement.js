import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { toast } from 'react-toastify';
import { Plus, Edit, Trash2, ArrowUp, ArrowDown, Check, X } from 'lucide-react';
import DeleteConfirmationModal from '../../common/DeleteConfirmationModal';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import '../../ui/capisco-tables.css';

const PropertyManagement = () => {
  const { getBackendUrl, getApiHeaders } = useAuth();
  const { translate } = useDynamicTranslation();
  const [properties, setProperties] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  // Form state
  const [isEditing, setIsEditing] = useState(false);
  const [selectedProperty, setSelectedProperty] = useState(null);
  const [propertyName, setPropertyName] = useState('');
  const [propertyKey, setPropertyKey] = useState('');
  const [cardinality, setCardinality] = useState('one');
  const [propertyType, setPropertyType] = useState('string');
  const [isRequired, setIsRequired] = useState(false);
  const [formError, setFormError] = useState('');

  // Delete modal state
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [propertyToDelete, setPropertyToDelete] = useState(null);

  const API_URL = `${getBackendUrl()}/api/tenant-properties`;

  const fetchProperties = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch(API_URL, { headers: getApiHeaders() });
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      const data = await response.json();
      setProperties(data);
    } catch (err) {
      console.error('Error fetching properties:', err);
      setError(translate('componentTenant.property.errorLoading', 'Error loading properties.'));
      toast.error(translate('componentTenant.property.errorLoading', 'Error loading properties.'));
    } finally {
      setIsLoading(false);
    }
  }, [API_URL, getApiHeaders, translate]);

  useEffect(() => {
    fetchProperties();
  }, [fetchProperties]);

  const resetForm = () => {
    setIsEditing(false);
    setSelectedProperty(null);
    setPropertyName('');
    setPropertyKey('');
    setCardinality('one');
    setPropertyType('string');
    setIsRequired(false);
    setFormError('');
  };

  const handleEditClick = property => {
    setIsEditing(true);
    setSelectedProperty(property);
    setPropertyName(property.name);
    setPropertyKey(property.key || '');
    setCardinality(property.cardinality || 'one');
    setPropertyType(property.type);
    setIsRequired(property.required);
    setFormError('');
  };

  const handleCancelEdit = () => {
    resetForm();
  };

  const handleSubmit = async e => {
    e.preventDefault();
    setFormError('');
    setIsLoading(true);

    const propertyData = {
      name: propertyName,
      // The key is fixed once created; the backend refuses a different one.
      key: isEditing ? selectedProperty.key : propertyKey.trim(),
      cardinality,
      type: propertyType,
      required: isRequired
    };

    const url = isEditing ? `${API_URL}/${selectedProperty.id}` : API_URL;
    const method = isEditing ? 'PUT' : 'POST';
    const operation = isEditing ? 'updated' : 'created';

    try {
      const response = await fetch(url, {
        method: method,
        headers: getApiHeaders(),
        body: JSON.stringify(propertyData)
      });

      if (!response.ok) {
        const errorData = await response.text();
        throw new Error(errorData || `HTTP error! status: ${response.status}`);
      }

      toast.success(translate('componentTenant.property.saveSuccess', 'Property {operation} successfully!').replace('{operation}', operation));
      resetForm();
      fetchProperties(); // Refresh list
    } catch (err) {
      console.error(`Error ${isEditing ? 'updating' : 'creating'} property:`, err);
      setFormError(err.message);
      toast.error(translate('componentTenant.property.saveError', 'Error: {message}').replace('{message}', err.message));
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteClick = property => {
    setPropertyToDelete(property);
    setIsDeleteModalOpen(true);
  };

  const confirmDeleteProperty = async () => {
    if (!propertyToDelete) return;
    setIsLoading(true);
    try {
      const response = await fetch(`${API_URL}/${propertyToDelete.id}`, {
        method: 'DELETE',
        headers: getApiHeaders(false)
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      toast.success(translate('componentTenant.property.deleteSuccess', 'Property deleted successfully!'));
      setIsDeleteModalOpen(false);
      setPropertyToDelete(null);
      fetchProperties(); // Refresh list
      if (selectedProperty && selectedProperty.id === propertyToDelete.id) {
        resetForm(); // Reset form if the deleted property was being edited
      }
    } catch (err) {
      console.error('Error deleting property:', err);
      toast.error(translate('componentTenant.property.deleteError', 'Error deleting property: {message}').replace('{message}', err.message));
    } finally {
      setIsLoading(false);
    }
  };

  const handleMove = async (propertyId, direction) => {
    setIsLoading(true);
    try {
      const response = await fetch(`${API_URL}/${propertyId}/move`, {
        method: 'POST',
        headers: getApiHeaders(),
        body: JSON.stringify({ direction })
      });
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      fetchProperties(); // Refresh list to show new order
    } catch (err) {
      console.error(`Error moving property ${direction}:`, err);
      toast.error(translate('componentTenant.property.moveError', 'Error moving property: {message}').replace('{message}', err.message));
    } finally {
      setIsLoading(false);
    }
  };

  const propertyTypeOptions = [
    { value: 'string', label: translate('componentTenant.property.type.string', 'Text (short)') },
    { value: 'text', label: translate('componentTenant.property.type.text', 'Text (long)') },
    { value: 'number', label: translate('componentTenant.property.type.number', 'Number') },
    { value: 'date', label: translate('componentTenant.property.type.date', 'Date') },
    { value: 'boolean', label: translate('componentTenant.property.type.boolean', 'Yes/No') },
    { value: 'select', label: translate('componentTenant.property.type.select', 'Selection') }
  ];

  const cardinalityOptions = [
    { value: 'one', label: translate('componentTenant.property.cardinality.one', 'One value') },
    { value: 'many', label: translate('componentTenant.property.cardinality.many', 'Several values') }
  ];

  return (
    <div>
      {/* Property Form */}
      <div className="cx-table-card" style={{ padding: '12px 16px', marginBottom: 12 }}>
        <h3 className="admin-directory-sectionbar__title" style={{ marginBottom: 10 }}>
          {isEditing
            ? translate('componentTenant.property.form.editTitle', 'Edit Property')
            : translate('componentTenant.property.form.addTitle', 'Add New Property')}
        </h3>
        <form onSubmit={handleSubmit} className="space-y-3">
          {formError && (
            <div className="admin-directory-notice admin-directory-notice--error" role="alert">
              <span>{formError}</span>
            </div>
          )}
          <div className="grid grid-cols-1 gap-y-3 gap-x-4 sm:grid-cols-6">
            <div className="sm:col-span-2">
              <label htmlFor="propertyName" className="block text-xs font-medium text-gray-700">
                {translate('componentTenant.property.form.name', 'Name')} <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                id="propertyName"
                value={propertyName}
                onChange={e => setPropertyName(e.target.value)}
                required
                className="input input-sm mt-1 w-full"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="propertyKey" className="block text-xs font-medium text-gray-700">
                {translate('componentTenant.property.form.key', 'Key')} <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                id="propertyKey"
                value={propertyKey}
                onChange={e => setPropertyKey(e.target.value)}
                required={!isEditing || !!selectedProperty?.key}
                disabled={isEditing}
                pattern="[a-z][a-z0-9_]{0,63}"
                className="input input-sm mt-1 w-full font-mono"
              />
              <p className="mt-1 text-xs" style={{ color: 'var(--apb-muted)' }}>
                {isEditing
                  ? translate('componentTenant.property.form.keyLocked', 'Connected systems bind to the key, so it cannot be changed.')
                  : translate('componentTenant.property.form.keyHint', 'Lower case letters, digits and underscores. Cannot be changed later.')}
              </p>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="propertyType" className="block text-xs font-medium text-gray-700">
                {translate('componentTenant.property.form.type', 'Type')} <span className="text-red-500">*</span>
              </label>
              <select id="propertyType" value={propertyType} onChange={e => setPropertyType(e.target.value)} required className="input input-sm mt-1 w-full">
                {propertyTypeOptions.map(option => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="propertyCardinality" className="block text-xs font-medium text-gray-700">
                {translate('componentTenant.property.form.cardinality', 'Values per tenant')}
              </label>
              <select id="propertyCardinality" value={cardinality} onChange={e => setCardinality(e.target.value)} className="input input-sm mt-1 w-full">
                {cardinalityOptions.map(option => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2 flex items-end pb-1">
              <div className="flex items-center">
                <input
                  id="isRequired"
                  type="checkbox"
                  checked={isRequired}
                  onChange={e => setIsRequired(e.target.checked)}
                  className="h-4 w-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                />
                <label htmlFor="isRequired" className="ml-2 block text-xs text-gray-900">
                  {translate('componentTenant.property.form.required', 'Required Field')}
                </label>
              </div>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            {isEditing && (
              <button type="button" onClick={handleCancelEdit} disabled={isLoading} className="cx-btn">
                <X size={13} /> {translate('translation.cancelbutton', 'Cancel')}
              </button>
            )}
            <button type="submit" disabled={isLoading} className="cx-btn cx-btn--primary">
              {isLoading ? (
                translate('componentTenant.property.form.saving', 'Saving...')
              ) : isEditing ? (
                <>
                  <Check size={13} /> {translate('translation.savebutton', 'Save Changes')}
                </>
              ) : (
                <>
                  <Plus size={13} /> {translate('componentTenant.property.form.addButton', 'Add Property')}
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Property Table */}
      <div className="cx-table-card">
        <div className="overflow-x-auto">
          <table className="cx-table admin-directory-table">
            <colgroup>
              <col style={{ width: '80px' }} />
              <col />
              <col style={{ width: '20%' }} />
              <col style={{ width: '14%' }} />
              <col style={{ width: '14%' }} />
              <col style={{ width: '96px' }} />
              <col style={{ width: '80px' }} />
            </colgroup>
            <thead>
              <tr>
                <th scope="col">{translate('componentTenant.property.table.order', 'Order')}</th>
                <th scope="col">{translate('componentTenant.property.table.name', 'Name')}</th>
                <th scope="col">{translate('componentTenant.property.table.key', 'Key')}</th>
                <th scope="col">{translate('componentTenant.property.table.type', 'Type')}</th>
                <th scope="col">{translate('componentTenant.property.table.cardinality', 'Values')}</th>
                <th scope="col">{translate('componentTenant.property.table.required', 'Required')}</th>
                <th scope="col">
                  <span className="sr-only">{translate('componentTenant.property.table.actions', 'Actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {isLoading && !properties.length ? (
                <tr className="admin-directory-empty-row">
                  <td colSpan="7">
                    <div className="admin-directory-empty">
                      <p className="admin-directory-empty__text">{translate('componentTenant.property.loadingProperties', 'Loading properties...')}</p>
                    </div>
                  </td>
                </tr>
              ) : error ? (
                <tr className="admin-directory-empty-row">
                  <td colSpan="7">
                    <div className="admin-directory-notice admin-directory-notice--error" role="alert" style={{ margin: 0 }}>
                      <span>{error}</span>
                    </div>
                  </td>
                </tr>
              ) : properties.length === 0 ? (
                <tr className="admin-directory-empty-row">
                  <td colSpan="7">
                    <div className="admin-directory-empty">
                      <p className="admin-directory-empty__title">{translate('componentTenant.property.noPropertiesFound', 'No properties defined yet.')}</p>
                    </div>
                  </td>
                </tr>
              ) : (
                properties.map((prop, index) => (
                  <tr key={prop.id}>
                    <td>
                      <div className="cx-table__actions" style={{ justifyContent: 'flex-start' }}>
                        <button
                          type="button"
                          onClick={() => handleMove(prop.id, 'up')}
                          disabled={isLoading || index === 0}
                          className="cx-btn cx-btn--icon"
                          title={translate('componentTenant.property.action.moveUp', 'Move Up')}
                        >
                          <ArrowUp size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMove(prop.id, 'down')}
                          disabled={isLoading || index === properties.length - 1}
                          className="cx-btn cx-btn--icon"
                          title={translate('componentTenant.property.action.moveDown', 'Move Down')}
                        >
                          <ArrowDown size={13} />
                        </button>
                      </div>
                    </td>
                    <td>
                      <span className="cx-table__name" title={prop.name}>
                        {prop.name}
                      </span>
                    </td>
                    <td>
                      <span className="admin-directory-mono admin-directory-truncate">{prop.key || '—'}</span>
                    </td>
                    <td>
                      <span className="cx-badge cx-badge--sm">{propertyTypeOptions.find(o => o.value === prop.type)?.label || prop.type}</span>
                    </td>
                    <td className="admin-directory-muted">{cardinalityOptions.find(o => o.value === prop.cardinality)?.label || prop.cardinality}</td>
                    <td>
                      {prop.required ? (
                        <span className="cx-badge cx-badge--sm admin-directory-badge--info">{translate('componentTenant.property.value.yes', 'Yes')}</span>
                      ) : (
                        <span className="admin-directory-muted">{translate('componentTenant.property.value.no', 'No')}</span>
                      )}
                    </td>
                    <td className="admin-directory-actions-cell">
                      <div className="cx-table__actions">
                        <button
                          type="button"
                          onClick={() => handleEditClick(prop)}
                          className="cx-btn cx-btn--icon"
                          title={translate('componentTenant.property.action.edit', 'Edit')}
                        >
                          <Edit size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteClick(prop)}
                          className="cx-btn cx-btn--icon cx-btn--danger"
                          title={translate('componentTenant.property.action.delete', 'Delete')}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {isDeleteModalOpen && propertyToDelete && (
        <DeleteConfirmationModal
          isOpen={isDeleteModalOpen}
          onClose={() => setIsDeleteModalOpen(false)}
          onConfirm={confirmDeleteProperty}
          title={translate('componentTenant.property.delete.title', 'Delete Property')}
          message={translate(
            'componentTenant.property.delete.message',
            'Are you sure you want to delete the property "{propertyName}"? This action cannot be undone.'
          ).replace('{propertyName}', propertyToDelete.name)}
          isLoading={isLoading}
        />
      )}
    </div>
  );
};

export default PropertyManagement;

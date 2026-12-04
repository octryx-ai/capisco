import React from 'react';
import { isMany } from './propertyValueState';

const SELECT_OPTIONS = ['Option 1', 'Option 2'];

/** The input for a tenant property's own value, chosen by the property's type. */
const TenantPropertyInput = ({ property, value, onChange, translate }) => {
  const propId = property.id;
  const currentValue = value || '';

  if (isMany(property)) {
    return (
      <>
        <input
          type="text"
          id={`prop-${propId}`}
          value={currentValue}
          onChange={(e) => onChange(propId, e.target.value)}
          className="input mt-1 w-full font-mono"
          required={property.required}
        />
        <p className="mt-1 text-xs" style={{ color: 'var(--apb-muted)' }}>
          {translate('componentTenant.tenant.form.listHint', 'Several values, separated by spaces.')}
        </p>
      </>
    );
  }

  switch (property.type) {
    case 'text':
      return (
        <textarea
          id={`prop-${propId}`}
          value={currentValue}
          onChange={(e) => onChange(propId, e.target.value)}
          rows="3"
          className="input mt-1 w-full"
          required={property.required}
        />
      );
    case 'number':
      return (
        <input
          type="number"
          id={`prop-${propId}`}
          value={currentValue}
          onChange={(e) => onChange(propId, e.target.value)}
          className="input mt-1 w-full"
          required={property.required}
          step="any"
        />
      );
    case 'date':
      return (
        <input
          type="date"
          id={`prop-${propId}`}
          value={currentValue}
          onChange={(e) => onChange(propId, e.target.value)}
          className="input mt-1 w-full"
          required={property.required}
        />
      );
    case 'boolean':
      return (
        <input
          type="checkbox"
          id={`prop-${propId}`}
          checked={currentValue === 'true'}
          onChange={(e) => onChange(propId, String(e.target.checked))}
          className="mt-1 h-4 w-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
        />
      );
    case 'select':
      return (
        <select
          id={`prop-${propId}`}
          value={currentValue}
          onChange={(e) => onChange(propId, e.target.value)}
          className="input mt-1 w-full"
          required={property.required}
        >
          <option value="">-- Select --</option>
          {SELECT_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
        </select>
      );
    default:
      return (
        <input
          type="text"
          id={`prop-${propId}`}
          value={currentValue}
          onChange={(e) => onChange(propId, e.target.value)}
          className="input mt-1 w-full"
          required={property.required}
        />
      );
  }
};

export default TenantPropertyInput;

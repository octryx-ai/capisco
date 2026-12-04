import React from 'react';
import { UNSET, EMPTY, SET, readable } from './propertyValueState';
import TenantPropertyInput from './TenantPropertyInput';

/**
 * The tenant's custom properties, each inherited, explicitly empty or with an own value. An inherited one shows
 * the value and the tenant it comes from.
 */
const TenantPropertyFields = ({
  properties, propertyModes, propertyValues, inherited, onModeChange, onValueChange, translate
}) => (
  <div className="border border-gray-200 rounded-md p-4">
    <h3 className="text-lg font-medium mb-3 text-gray-800">
      {translate('componentTenant.tenant.form.customProperties', 'Custom Properties')}
    </h3>
    <div className="space-y-4">
      {properties.map(prop => {
        const mode = propertyModes[prop.id] || UNSET;
        return (
          <div key={prop.id}>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={`prop-${prop.id}`} className="block text-sm font-medium text-gray-700">
                {prop.name} {prop.required && <span className="text-red-500">*</span>}
                {prop.key && (
                  <span className="ml-2 font-mono text-xs" style={{ color: 'var(--apb-muted)' }}>
                    {prop.key}
                  </span>
                )}
              </label>
              <select
                aria-label={translate('componentTenant.tenant.form.valueState', 'Value state')}
                value={mode}
                onChange={(e) => onModeChange(prop.id, e.target.value)}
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
            {mode === SET && (
              <TenantPropertyInput property={prop} value={propertyValues[prop.id]}
                                   onChange={onValueChange} translate={translate} />
            )}
            {mode === UNSET && (
              <p className="mt-1 text-xs" style={{ color: 'var(--apb-muted)' }}>
                {inherited[prop.id]
                  ? translate('componentTenant.tenant.form.valueState.inherits',
                      'Inherits {value} from {tenant}.')
                      .replace('{value}', readable(prop, inherited[prop.id].value,
                        translate('componentTenant.tenant.form.valueState.inheritedEmpty', '(empty)')))
                      .replace('{tenant}', inherited[prop.id].fromName)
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
);

export default TenantPropertyFields;

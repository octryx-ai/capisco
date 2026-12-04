import React from 'react';
import { Building2 } from 'lucide-react';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { CxField, CxFieldGrid } from '../../ui/CxDialog';

/** Tenant assignment scopes data to the selected tenant and its descendants. The tenant marker labels audit, approval and event records. */
const UserTenantFields = ({ idPrefix, formData, onInputChange, tenants = [], tenantsLoading = false }) => {
  const { translate } = useDynamicTranslation();

  // An ADMIN is not restricted by the assignment (TenantContextService). Saying
  // so here keeps the screen from asserting a separation that does not hold.
  const isAdmin = Array.isArray(formData.roles) && formData.roles.includes('ADMIN');

  return (
    <CxFieldGrid>
      <CxField
        label={<><Building2 size={13} aria-hidden="true" />{translate('componentProps.user.form.assigned_tenant', 'Tenant assignment')}</>}
        htmlFor={`${idPrefix}-assignedTenantId`}
      >
        <select
          name="assignedTenantId"
          id={`${idPrefix}-assignedTenantId`}
          value={formData.assignedTenantId ?? ''}
          onChange={onInputChange}
          disabled={tenantsLoading}
          className="cx-dlg-input"
        >
          <option value="">{translate('componentProps.user.form.assigned_tenant_none', 'No tenant assigned')}</option>
          {tenants.map(tenant => (
            <option key={tenant.id} value={tenant.id}>{tenant.name}</option>
          ))}
        </select>
        <span className="cx-dlg-field__help">
          {translate('componentProps.user.form.assigned_tenant_hint',
            'Decides which data this user sees: this tenant and every tenant below it. '
            + 'Without an assignment a user without the ADMIN role sees no tenant-scoped data at all.')}
        </span>
        {isAdmin && (
          <span className="cx-dlg-field__warn">
            {translate('componentProps.user.form.assigned_tenant_admin',
              'This user holds the ADMIN role and is not restricted by the assignment — '
              + 'an ADMIN sees every tenant.')}
          </span>
        )}
      </CxField>
      <CxField
        label={translate('componentProps.user.form.tenant_marker', 'Tenant marker')}
        htmlFor={`${idPrefix}-tenantMarker`}
        help={translate('componentProps.user.form.tenant_marker_hint',
          'A label only: it travels in the token and names the tenant in audit entries, '
          + 'approvals and events. It grants no access to any data.')}
      >
        <input
          type="text"
          name="tenantMarker"
          id={`${idPrefix}-tenantMarker`}
          value={formData.tenantMarker ?? ''}
          onChange={onInputChange}
          maxLength={100}
          className="cx-dlg-input"
        />
      </CxField>
    </CxFieldGrid>
  );
};

export default UserTenantFields;

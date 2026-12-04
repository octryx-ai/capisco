import React from 'react';
import { AlertTriangle, Info } from 'lucide-react';

/** A tenant's data id: maintained, assigned twice (a data leak) or not configured (a maintenance gap). */
const TenantIdCell = ({ value, isDuplicate, isBlind, translate }) => {
  if (value === null || value === undefined || String(value).trim() === '') {
    // Nothing set anywhere in the subtree means empty pages for its users, so it gets a visible badge.
    if (isBlind) {
      return (
        <span
          className="cx-badge cx-badge--sm admin-directory-badge--info"
          title={translate('componentTenant.tenant.table.keyMissingBlind',
            'Not set anywhere in this tenant\'s subtree - its users see empty pages until it is entered')}
        >
          <Info size={10} aria-hidden="true" />
          {translate('componentTenant.tenant.table.keyNotSet', 'not set')}
        </span>
      );
    }
    return (
      <span className="admin-directory-muted" title={translate(
        'componentTenant.tenant.table.keyMissing',
        'Not set - no rows are attributed to this tenant itself; its users see the rows of its sub-tenants')}>
        —
      </span>
    );
  }
  if (!isDuplicate) {
    return <span className="admin-directory-num">{value}</span>;
  }
  return (
    <span
      className="cx-badge cx-badge--sm cx-badge--warn"
      title={translate('componentTenant.tenant.table.keyDuplicate',
        'Another tenant carries the same value - both of them see each other\'s rows')}
    >
      <AlertTriangle size={10} aria-hidden="true" />
      {value}
    </span>
  );
};

export default TenantIdCell;

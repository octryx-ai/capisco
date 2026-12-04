import React from 'react';
import { AlertTriangle, Info } from 'lucide-react';

/** Warnings about the tenants' data ids: ids assigned twice (a silent data leak) and ids not configured anywhere. */
const TenantDataIdNotices = ({ duplicateCount, blindCount, translate }) => (
  <>
    {duplicateCount > 0 && (
      <div className="admin-directory-notice admin-directory-notice--warn">
        <AlertTriangle size={14} aria-hidden="true" />
        <div>
          <p className="admin-directory-notice__title">
            {translate('componentTenant.tenant.duplicateKeysTitle', 'Some identifiers are used by more than one tenant')}
          </p>
          <p>
            {translate(
              'componentTenant.tenant.duplicateKeysHint',
              "The tenant filter puts these numbers into every query, so each of those tenants also sees the other one's rows. The marked values below are affected."
            )}
          </p>
        </div>
      </div>
    )}

    {blindCount > 0 && (
      <div className="admin-directory-notice admin-directory-notice--info">
        <Info size={14} aria-hidden="true" />
        <div>
          <p className="admin-directory-notice__title">{translate('componentTenant.tenant.missingKeysTitle', 'Some tenants have no identifier on record')}</p>
          <p>
            {translate(
              'componentTenant.tenant.missingKeysHint',
              'Data ID: {dataId}. The tenant filter has no value to ' +
                'put into a query for them, so their users see empty pages - correct, but usually ' +
                'just unfinished setup. Enter the identifier the data source expects.'
            ).replace('{dataId}', blindCount)}
          </p>
        </div>
      </div>
    )}
  </>
);

export default TenantDataIdNotices;

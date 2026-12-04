import React from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

/** The server reports tenant access for the session. Display the reason once so empty tables have a visible explanation. */
const TenantNotice = () => {
  const { t } = useTranslation();
  const { user } = useAuth();

  const access = user?.tenantAccess;
  if (access !== 'NO_TENANT_ASSIGNED' && access !== 'NO_DATA_ID') {
    return null;
  }

  const text = access === 'NO_TENANT_ASSIGNED'
    ? t('tenantAccess.noneAssigned',
        'No tenant is assigned to your account, so no data can be shown. '
        + 'Please ask your administration to assign one.')
    : t('tenantAccess.withoutDataId',
        'Your tenant has no data ID configured, so no data can be shown. '
        + 'Please ask your administration to complete the tenant setup.');

  return (
    <div
      role="alert"
      data-testid="tenant-notice"
      className="mb-4 flex items-start gap-3 rounded-md border border-amber-300 bg-amber-50 p-4
                 text-amber-900 dark:border-amber-700 dark:bg-amber-900/30 dark:text-amber-100"
    >
      <AlertTriangle className="mt-0.5 h-5 w-5 flex-shrink-0 text-amber-600 dark:text-amber-300" />
      <div>
        <p className="font-medium">{t('tenantAccess.title', 'No data visible')}</p>
        <p className="text-sm">{text}</p>
      </div>
    </div>
  );
};

export default TenantNotice;

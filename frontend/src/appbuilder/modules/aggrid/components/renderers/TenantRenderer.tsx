import React from 'react';
import { ICellRendererParams } from 'ag-grid-community';
import { tenantDisplay, useTenants } from '../../../../utils/tenants';

/**
 * Shows a tenant id as the tenant's name with the id in brackets, because the number is what appears in data and
 * support questions. The register loads asynchronously; until then the number stands.
 */
export const TenantRenderer: React.FC<ICellRendererParams> = ({ value }) => {
  useTenants();
  if (value === undefined || value === null || String(value) === '') return <span>-</span>;
  const text = tenantDisplay(value);
  // Tenant names vary in length; there is no column width that fits every
  // name. So the full text hangs on the title attribute - only the display is
  // truncated, never the information.
  return <span title={text}>{text}</span>;
};

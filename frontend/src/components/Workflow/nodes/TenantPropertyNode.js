import React, { memo } from 'react';
import { Handle, Position } from 'reactflow';
import { Building2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** Canvas node "tenantPropertyNode": sets or clears one tenant/alias property like tenant management (ADMIN only). */
const TenantPropertyNode = ({ data, isConnectable }) => {
  const { t } = useTranslation();
  const c = data.configuration || {};
  return (
    <div className="bg-node-data-50 text-node-data-900 border-2 border-node-data-500 rounded-md px-4 py-3 min-w-[200px]">
      <Handle type="target" position={Position.Top} isConnectable={isConnectable} />
      <div className="flex items-center gap-2">
        <Building2 size={16} />
        {data.label || t('componentProps.workflow.sidebar.node.tenantProperty', 'Tenant property')}
      </div>
      <div className="mt-2 text-xs font-mono">
        {c.property ? `${c.operation || 'set'} ${c.property}` : t('componentProps.workflow.tenantProperty.choose', 'Choose a property')}
      </div>
      <Handle type="source" position={Position.Bottom} isConnectable={isConnectable} />
    </div>
  );
};

export default memo(TenantPropertyNode);

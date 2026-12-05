import React from 'react';
import { useTranslation } from 'react-i18next';

const readPayload = (payloadJson?: string | null): Record<string, unknown> => {
  try {
    const payload = JSON.parse(payloadJson || '{}');
    return payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : {};
  } catch (_e) {
    return {};
  }
};

/** The workflow input captured with a request; null for other actions and for requests raised before inputs were captured. */
export const capturedRunInput = (payloadJson?: string | null): Record<string, unknown> | null => {
  const input = readPayload(payloadJson).workflowInput;
  return input && typeof input === 'object' && !Array.isArray(input) ? (input as Record<string, unknown>) : null;
};

/** The request data (rows and dialog inputs) without the captured input, which has its own section. */
export const requestDataText = (payloadJson?: string | null): string => {
  const { workflowInput: _runInput, ...request } = readPayload(payloadJson);
  return JSON.stringify(request, null, 2);
};

/** Shows the approver exactly the input the workflow runs with once approved. */
const ApprovalRunInput = ({ payloadJson, className = '' }: { payloadJson?: string | null; className?: string }) => {
  const { t } = useTranslation();
  const input = capturedRunInput(payloadJson);
  if (!input) return null;
  const label = t('approvals.runInput', { defaultValue: 'Workflow input (runs exactly like this once approved)' });
  return (
    <div className={className}>
      <div className="text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1">{label}</div>
      <pre aria-label={label} className="text-xs bg-white border border-gray-200 rounded p-2 overflow-auto max-h-48">
        {JSON.stringify(input, null, 2)}
      </pre>
    </div>
  );
};

export default ApprovalRunInput;

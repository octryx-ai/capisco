export interface ApprovalSummaryItem {
  label: string;
  value: string;
}

/** Without a server summary only the first few inputs are shown; a summary the workflow lists is shown in full. */
const DEFAULT_ITEMS = 5;
const MAX_LISTED_ITEMS = 12;

const parse = (value: unknown): unknown => {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};

const isScalar = (value: unknown) => typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';

/**
 * The few values that tell an approval request apart: the server's inputSummary, or for older requests
 * the first scalar inputs (internal "_" keys skipped).
 */
export const approvalSummary = (approval: { inputSummary?: unknown; inputData?: unknown }, limit?: number): ApprovalSummaryItem[] => {
  const cap = (fallback: number) => Math.max(1, Math.min(MAX_LISTED_ITEMS, Number.isFinite(limit) && limit! > 0 ? Math.floor(limit!) : fallback));
  const summary = parse(approval.inputSummary);
  if (Array.isArray(summary)) {
    return summary
      .filter(item => item && typeof item === 'object' && 'label' in item && 'value' in item)
      .slice(0, cap(MAX_LISTED_ITEMS))
      .map(item => ({ label: String(item.label), value: String(item.value) }));
  }
  const input = parse(approval.inputData);
  if (!input || typeof input !== 'object' || Array.isArray(input)) return [];
  return Object.entries(input as Record<string, unknown>)
    .filter(([key, value]) => !key.startsWith('_') && isScalar(value) && String(value).trim() !== '')
    .slice(0, cap(DEFAULT_ITEMS))
    .map(([key, value]) => ({ label: key, value: String(value) }));
};

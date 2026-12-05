import type { TFunc } from '../../../../utils/translateFunction';
import { substituteVars } from '../../../utils/textResolve';

/** A value placed inside a JSON string: quotes, backslashes and line breaks escaped. */
const jsonStringContent = (value: string): string => JSON.stringify(value).slice(1, -1);

/**
 * The fixed values of a workflow button as an object. `${param.x}`, `${filter.x}`, `${input.x}` and `${field}` of the
 * first selected row are filled in first, so a one-record page can pass its page parameter without a selected row.
 */
export const fixedWorkflowValues = (
  workflowInput: string | undefined,
  label: string,
  row: Record<string, any> | null | undefined,
  t: TFunc
): Record<string, any> => {
  if (!workflowInput) return {};
  try {
    const parsed = JSON.parse(substituteVars(workflowInput, row, undefined, jsonStringContent));
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    throw new Error(t('table.jsonObjectExpected', { defaultValue: 'A JSON object is expected, for example {"action":"review"}' }));
  } catch (e) {
    throw new Error(
      t('table.fixedValuesInvalidJson', {
        defaultValue: 'The fixed values of button "{{label}}" are not a valid JSON object: {{detail}}',
        label,
        detail: e instanceof Error ? e.message : String(e)
      })
    );
  }
};

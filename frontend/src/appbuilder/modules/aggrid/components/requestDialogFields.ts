import type { TFunc } from '../../../../utils/translateFunction';
import { getBackendUrl, getAuthHeaders } from '../../../utils/backend';
import { resolveAll, resolveI18n } from '../../../utils/textResolve';
import { serverError } from '../../../utils/serverError';

/** One input of a request dialog shown before an action runs. */
export interface RequestField {
  name: string;
  label: string;
  /** text | number | password | date | datetime | select | checkbox */
  type?: string;
  /** select only: the permitted values */
  options?: Array<{ value: string; label?: string } | string>;
  /** select only: a maintained mapping list, so the choice changes with the list rather than with a deployment. */
  mappingList?: string;
  /** select only: a named page query whose rows become the options, read when the dialog opens. */
  optionsQuery?: string;
  /** optionsQuery only: column for the value (default: first column). */
  valueField?: string;
  /** optionsQuery only: column for the shown text (default: second column, else the value). */
  labelField?: string;
  default?: string;
  mandatory?: boolean;
}

export type RequestOption = { value: string; label: string };

/** The fields of a requestFields JSON text; anything but a non-empty array means no dialog. */
export const parseRequestFields = (json: string | undefined): RequestField[] => {
  if (!json) return [];
  try {
    const fields = JSON.parse(json);
    return Array.isArray(fields) ? fields : [];
  } catch {
    return [];
  }
};

/** Start values: the default (page parameters resolved), else the first fixed option, so a select never shows one value
 * and sends another. */
export const initialRequestValues = (fields: RequestField[]): Record<string, string> => {
  const initial: Record<string, string> = {};
  fields.forEach(f => {
    const first = f.type === 'select' && Array.isArray(f.options) && f.options.length > 0 ? f.options[0] : undefined;
    initial[f.name] = f.default != null ? resolveAll(String(f.default), null) : (first === undefined ? '' : typeof first === 'string' ? first : first.value);
  });
  return initial;
};

/** A managed dialog from the dialog management: its title and fields. */
export const loadManagedDialog = async (dialogId: number | string): Promise<{ title?: string; fields: RequestField[] }> => {
  const resp = await fetch(`${getBackendUrl()}/api/appbuilder/dialogs/${dialogId}`, { headers: getAuthHeaders(true), credentials: 'include' });
  if (!resp.ok) throw await serverError(resp);
  const definition = await resp.json();
  const fields = definition.fieldsJson ? JSON.parse(definition.fieldsJson) : [];
  if (!Array.isArray(fields) || fields.length === 0) throw new Error('the dialog has no fields');
  return { title: definition.title, fields };
};

/** Labels of mandatory fields left empty, for the message inside the dialog. */
export const missingRequestFields = (fields: RequestField[], values: Record<string, string>, t: TFunc): string[] =>
  fields.filter(f => f.mandatory && !String(values[f.name] ?? '').trim()).map(f => resolveI18n(f.label, t) || f.name);

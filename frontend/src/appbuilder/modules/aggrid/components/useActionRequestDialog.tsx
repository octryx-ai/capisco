import React, { useCallback, useRef, useState } from 'react';
import type { TFunc } from '../../../../utils/translateFunction';
import { ActionRequestDialog } from './ActionRequestDialog';
import { initialRequestValues, loadManagedDialog, missingRequestFields, parseRequestFields, type RequestField } from './requestDialogFields';
import { useRequestFieldOptions } from './useRequestFieldOptions';

/** Where an action's request dialog comes from: a managed dialog (wins) or the action's own field list. */
export interface RequestDialogSource {
  label: string;
  requestDialogId?: number | string;
  requestFields?: string;
}

type OpenDialog = { title: string; fields: RequestField[]; values: Record<string, string> };

/**
 * The input dialog an action shows before it runs. `ask` answers the entered values, null when the user cancelled,
 * or undefined when the action asks for nothing; a managed dialog that cannot be loaded throws.
 */
export function useActionRequestDialog(t: TFunc) {
  const [open, setOpen] = useState<OpenDialog | null>(null);
  const [error, setError] = useState<string | null>(null);
  const answer = useRef<((values: Record<string, string> | null) => void) | null>(null);
  const optionsFor = useRequestFieldOptions(open?.fields || [], !!open);

  const ask = useCallback(async (source: RequestDialogSource): Promise<Record<string, string> | null | undefined> => {
    let title = source.label;
    let fields: RequestField[];
    if (source.requestDialogId) {
      const managed = await loadManagedDialog(source.requestDialogId);
      title = managed.title || source.label;
      fields = managed.fields;
    } else {
      fields = parseRequestFields(source.requestFields);
    }
    if (fields.length === 0) return undefined;
    return new Promise(resolve => {
      answer.current = resolve;
      setError(null);
      setOpen({ title, fields, values: initialRequestValues(fields) });
    });
  }, []);

  const close = (values: Record<string, string> | null) => {
    setOpen(null);
    setError(null);
    answer.current?.(values);
    answer.current = null;
  };

  const submit = () => {
    if (!open) return;
    // A required field that is not checked is a promise nobody keeps: the workflow would run with an empty value.
    const missing = missingRequestFields(open.fields, open.values, t);
    if (missing.length > 0) {
      setError(t('table.fieldsRequired', { defaultValue: 'Please fill in: {{fields}}', fields: missing.join(', ') }));
      return;
    }
    close({ ...open.values });
  };

  const dialog = open ? (
    <ActionRequestDialog
      t={t}
      title={open.title}
      fields={open.fields}
      values={open.values}
      setValue={(name, value) => setOpen(prev => (prev ? { ...prev, values: { ...prev.values, [name]: value } } : prev))}
      dialogError={error}
      optionsFor={optionsFor}
      onCancel={() => close(null)}
      onSubmit={submit}
    />
  ) : null;

  return { ask, dialog };
}

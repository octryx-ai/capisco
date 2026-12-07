import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CxDialog } from '../../ui/CxDialog';
import { SettingFieldsForm } from './SettingFieldsForm';
import type { SettingField, SettingValues } from './settingFieldModel';
import { filledValues, formProblem, initialValues } from './settingFieldModel';

/**
 * A dialog with module fields and one submit button: a record of a section, or the inputs a button asks for.
 * Secrets take variable references only; the server checks everything again.
 */
export function SectionValuesForm({ title, fields, stored, submitLabel, onSubmit, onCancel, idPrefix, workspaces }: {
  title: string;
  fields: SettingField[];
  stored?: Record<string, string>;
  submitLabel: string;
  onSubmit: (values: SettingValues) => Promise<void>;
  onCancel: () => void;
  idPrefix: string;
  workspaces?: { id: number; name: string }[];
}) {
  const { t } = useTranslation();
  const [values, setValues] = useState<SettingValues>(() => initialValues(fields, stored));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event?: React.FormEvent) => {
    event?.preventDefault();
    const problem = formProblem(fields, values);
    if (problem) {
      const label = fields.find(f => f.name === problem.field)?.label || problem.field;
      const reasons = {
        required: t('messaging.fieldRequired', { defaultValue: '{{label}} is required.', label }),
        secret: t('messaging.fieldSecret', { defaultValue: '{{label}} must be a variable reference such as ${NAME}.', label }),
        number: t('messaging.fieldNumber', { defaultValue: '{{label}} must be a number.', label })
      };
      setError(reasons[problem.reason]);
      return;
    }
    setBusy(true);
    try {
      await onSubmit(filledValues(values));
      setError('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <CxDialog title={title} size={fields.length > 4 ? 'lg' : 'md'} onClose={onCancel} onSubmit={submit}
              error={error || undefined}
              footer={(
                <>
                  <button type="button" className="cx-btn" onClick={onCancel}>{t('common.cancel', { defaultValue: 'Cancel' })}</button>
                  <button type="submit" className="cx-btn cx-btn--primary" disabled={busy}>{submitLabel}</button>
                </>
              )}>
      <SettingFieldsForm fields={fields} values={values} onChange={setValues} idPrefix={idPrefix} workspaces={workspaces} />
    </CxDialog>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../ui/Button';
import { Field, Input } from '../../ui/Field';
import { SettingFieldsForm } from './SettingFieldsForm';
import { filledValues, formProblem, initialValues } from './settingFieldModel';
import type { SettingField, SettingValues } from './settingFieldModel';

export interface AdapterType {
  type: string;
  label: string;
  pollSeconds: number;
  settings: SettingField[];
}

export interface InboundAccount {
  id: number;
  adapterType: string;
  adapterLabel: string | null;
  name: string;
  tenantId: number | null;
  workspaceId: number | null;
  enabled: boolean;
  settings: Record<string, string>;
  health: string;
  heldHere: boolean;
  nextAttemptAt: string | null;
  consecutiveFailures: number;
  lastPollAt: string | null;
  lastSuccessAt: string | null;
  lastError: string | null;
  receivedTotal: number;
}

export interface Choice {
  id: number;
  name: string;
}

/** Creates or edits an account: the adapter type decides the form, the module declares its fields. */
export function InboundAccountForm({ adapters, workspaces, tenants, account, onSave, onCancel }: {
  adapters: AdapterType[];
  workspaces: Choice[];
  tenants: Choice[];
  account: InboundAccount | null;
  onSave: (body: Record<string, unknown>) => Promise<void>;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [type, setType] = useState(account?.adapterType || adapters[0]?.type || '');
  const adapter = useMemo(() => adapters.find(a => a.type === type), [adapters, type]);
  const [name, setName] = useState(account?.name || '');
  const [workspaceId, setWorkspaceId] = useState(account?.workspaceId ? String(account.workspaceId) : '');
  const [tenantId, setTenantId] = useState(account?.tenantId ? String(account.tenantId) : '');
  const [enabled, setEnabled] = useState(account?.enabled ?? false);
  const [values, setValues] = useState<SettingValues>({});
  const [error, setError] = useState('');

  useEffect(() => {
    setValues(initialValues(adapter?.settings || [], account?.adapterType === type ? account.settings : {}));
  }, [adapter, account, type]);

  const save = async () => {
    const problem = formProblem(adapter?.settings || [], values);
    if (!name.trim()) return setError(t('messaging.nameRequired', { defaultValue: 'A name is required.' }));
    if (problem) {
      const label = adapter?.settings.find(f => f.name === problem.field)?.label || problem.field;
      const reasons = {
        required: t('messaging.fieldRequired', { defaultValue: '{{label}} is required.', label }),
        secret: t('messaging.fieldSecret', { defaultValue: '{{label}} must be a variable reference such as ${NAME}.', label }),
        number: t('messaging.fieldNumber', { defaultValue: '{{label}} must be a number.', label })
      };
      return setError(reasons[problem.reason]);
    }
    try {
      await onSave({
        adapterType: type,
        name: name.trim(),
        workspaceId: workspaceId ? Number(workspaceId) : null,
        tenantId: tenantId ? Number(tenantId) : null,
        enabled,
        settings: filledValues(values)
      });
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <section className="msg-form" aria-label={t('messaging.accountForm', { defaultValue: 'Account' })}>
      <div className="msg-fields">
        <Field id="msg-account-type" label={t('messaging.adapterType', { defaultValue: 'Adapter' })} required>
          <select className="input" value={type} disabled={!!account} onChange={e => setType(e.target.value)}>
            {adapters.map(a => <option key={a.type} value={a.type}>{a.label}</option>)}
          </select>
        </Field>
        <Field id="msg-account-name" label={t('messaging.accountName', { defaultValue: 'Name' })} required>
          <Input value={name} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value)} />
        </Field>
        <Field id="msg-account-workspace" label={t('messaging.workspace', { defaultValue: 'Workspace' })}
               hint={t('messaging.workspaceHint', { defaultValue: 'Owns the conversations of this account.' })}>
          <select className="input" value={workspaceId} onChange={e => setWorkspaceId(e.target.value)}>
            <option value="">{t('messaging.global', { defaultValue: 'Global (administrators only)' })}</option>
            {workspaces.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        </Field>
        <Field id="msg-account-tenant" label={t('messaging.tenant', { defaultValue: 'Tenant' })}>
          <select className="input" value={tenantId} onChange={e => setTenantId(e.target.value)}>
            <option value="">—</option>
            {tenants.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </Field>
      </div>
      {adapter && <SettingFieldsForm fields={adapter.settings} values={values} onChange={setValues} idPrefix="msg-setting" />}
      <label className="msg-muted">
        <input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} />{' '}
        {t('messaging.enabled', { defaultValue: 'Running (the adapter reads this account)' })}
      </label>
      {error && <p className="msg-notice msg-notice--error" role="alert">{error}</p>}
      <div className="msg-form__actions">
        <Button kind="primary" onClick={save}>{t('common.save', { defaultValue: 'Save' })}</Button>
        <Button onClick={onCancel}>{t('common.cancel', { defaultValue: 'Cancel' })}</Button>
      </div>
    </section>
  );
}

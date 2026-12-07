import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CxDialog, CxDialogSection, CxField, CxFieldGrid } from '../../ui/CxDialog';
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

/** Creates or edits an account in a dialog: the adapter type decides the form, the module declares its fields. */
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
    <CxDialog title={account ? account.name : t('messaging.newAccount', { defaultValue: 'New account' })} size="lg"
              onClose={onCancel} onSubmit={(e: React.FormEvent) => { e.preventDefault(); save(); }}
              error={error || undefined}
              footerStart={(
                <label className="msg-switch">
                  <input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} />{' '}
                  {t('messaging.enabledShort', { defaultValue: 'Running' })}
                </label>
              )}
              footer={(
                <>
                  <button type="button" className="cx-btn" onClick={onCancel}>{t('common.cancel', { defaultValue: 'Cancel' })}</button>
                  <button type="submit" className="cx-btn cx-btn--primary">{t('common.save', { defaultValue: 'Save' })}</button>
                </>
              )}>
      <CxDialogSection title={t('messaging.sectionAccount', { defaultValue: 'Account' })}>
        <CxFieldGrid>
          <CxField label={t('messaging.accountName', { defaultValue: 'Name' })} htmlFor="msg-account-name" required>
            <input id="msg-account-name" className="cx-dlg-input" value={name} onChange={e => setName(e.target.value)} />
          </CxField>
          <CxField label={t('messaging.adapterType', { defaultValue: 'Adapter' })} htmlFor="msg-account-type" required>
            <select id="msg-account-type" className="cx-dlg-input" value={type} disabled={!!account} onChange={e => setType(e.target.value)}>
              {adapters.map(a => <option key={a.type} value={a.type}>{a.label}</option>)}
            </select>
          </CxField>
          <CxField label={t('messaging.workspace', { defaultValue: 'Workspace' })} htmlFor="msg-account-workspace">
            <select id="msg-account-workspace" className="cx-dlg-input" value={workspaceId} onChange={e => setWorkspaceId(e.target.value)}>
              <option value="">{t('messaging.globalShort', { defaultValue: 'Global' })}</option>
              {workspaces.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </CxField>
          <CxField label={t('messaging.tenant', { defaultValue: 'Tenant' })} htmlFor="msg-account-tenant">
            <select id="msg-account-tenant" className="cx-dlg-input" value={tenantId} onChange={e => setTenantId(e.target.value)}>
              <option value="">—</option>
              {tenants.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </CxField>
        </CxFieldGrid>
      </CxDialogSection>
      {adapter && (
        <CxDialogSection title={adapter.label}>
          <SettingFieldsForm fields={adapter.settings} values={values} onChange={setValues} idPrefix="msg-setting" workspaces={workspaces} />
        </CxDialogSection>
      )}
    </CxDialog>
  );
}

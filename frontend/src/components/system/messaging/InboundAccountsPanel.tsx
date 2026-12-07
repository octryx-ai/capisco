import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { Button } from '../../ui/Button';
import { EmptyState, Toolbar } from '../../ui/Layout';
import { Status } from '../../ui/Status';
import { Table, TBody, TD, TH, THead, TR } from '../../ui/Table';
import { useConfirm } from '../../../context/ConfirmContext';
import { InboundAccountForm } from './InboundAccountForm';
import type { AdapterType, Choice, InboundAccount } from './InboundAccountForm';
import { useMessagingApi } from './useMessagingApi';

const HEALTH_TONE: Record<string, 'ok' | 'warning' | 'danger' | 'idle'> = {
  RUNNING: 'ok', WAITING: 'idle', STOPPED: 'idle', BACKOFF: 'warning', UNAVAILABLE: 'danger'
};

/** Accounts of the installed inbound adapters with their health; the form comes from the adapter's module. */
export function InboundAccountsPanel() {
  const { t } = useTranslation();
  const api = useMessagingApi();
  const confirm = useConfirm();
  const [adapters, setAdapters] = useState<AdapterType[]>([]);
  const [accounts, setAccounts] = useState<InboundAccount[]>([]);
  const [workspaces, setWorkspaces] = useState<Choice[]>([]);
  const [tenants, setTenants] = useState<Choice[]>([]);
  const [editing, setEditing] = useState<InboundAccount | 'new' | null>(null);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    try {
      const [a, list] = await Promise.all([api('/messaging/adapters'), api('/messaging/accounts')]);
      setAdapters(a);
      setAccounts(list);
      const [ws, ts] = await Promise.all([api('/workspaces').catch(() => []), api('/tenants').catch(() => [])]);
      setWorkspaces((ws || []).map((w: any) => ({ id: w.id, name: w.name })));
      setTenants((ts || []).map((x: any) => ({ id: x.id, name: x.name })));
    } catch (e) {
      setNotice((e as Error).message);
    }
  }, [api]);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (path: string, init?: RequestInit) => {
    try {
      await api(path, init);
      setNotice('');
      await load();
    } catch (e) {
      setNotice((e as Error).message);
    }
  };

  const save = async (body: Record<string, unknown>) => {
    const target = editing && editing !== 'new' ? `/messaging/accounts/${editing.id}` : '/messaging/accounts';
    await api(target, { method: editing && editing !== 'new' ? 'PUT' : 'POST', body: JSON.stringify(body) });
    setEditing(null);
    await load();
  };

  const remove = async (account: InboundAccount) => {
    const ok = await confirm({
      title: t('messaging.deleteTitle', { defaultValue: 'Delete account?' }),
      message: t('messaging.deleteMessage', { defaultValue: 'The account and its read position are removed; conversations stay.' }),
      danger: true
    });
    if (ok) await act(`/messaging/accounts/${account.id}`, { method: 'DELETE' });
  };

  return (
    <div className="msg-page">
      <Toolbar right={
        <Button kind="primary" size="sm" disabled={adapters.length === 0} onClick={() => setEditing('new')}>
          <Plus size={14} aria-hidden="true" /> {t('messaging.newAccount', { defaultValue: 'New account' })}
        </Button>
      }>
        <span className="msg-muted">
          {adapters.length === 0
            ? t('messaging.noAdapters', { defaultValue: 'No inbound adapter is installed. Install a module that brings one.' })
            : t('messaging.adapterList', { defaultValue: 'Installed adapters: {{list}}', list: adapters.map(a => a.label).join(', ') })}
        </span>
      </Toolbar>
      {notice && <p className="msg-notice msg-notice--error" role="alert">{notice}</p>}
      {editing && (
        <InboundAccountForm adapters={adapters} workspaces={workspaces} tenants={tenants}
                            account={editing === 'new' ? null : editing} onSave={save} onCancel={() => setEditing(null)} />
      )}
      {accounts.length === 0 ? (
        <EmptyState title={t('messaging.noAccounts', { defaultValue: 'No accounts yet' })} />
      ) : (
        <Table caption={t('messaging.accounts', { defaultValue: 'Accounts' })}>
          <THead>
            <TR>
              <TH>{t('messaging.accountName', { defaultValue: 'Name' })}</TH>
              <TH>{t('messaging.adapterType', { defaultValue: 'Adapter' })}</TH>
              <TH>{t('messaging.health', { defaultValue: 'Health' })}</TH>
              <TH>{t('messaging.lastPoll', { defaultValue: 'Last poll' })}</TH>
              <TH align="right">{t('messaging.received', { defaultValue: 'Received' })}</TH>
              <TH>{t('common.actions', { defaultValue: 'Actions' })}</TH>
            </TR>
          </THead>
          <TBody>
            {accounts.map(a => (
              <TR key={a.id}>
                <TD>{a.name}</TD>
                <TD>{a.adapterLabel || a.adapterType}</TD>
                <TD>
                  <Status tone={HEALTH_TONE[a.health] || 'idle'}>{a.health}</Status>
                  {a.lastError && <div className="msg-muted" title={a.lastError}>{a.lastError}</div>}
                  {a.nextAttemptAt && a.health === 'BACKOFF' && (
                    <div className="msg-muted">{t('messaging.nextTry', { defaultValue: 'Next try {{at}}', at: a.nextAttemptAt })}</div>
                  )}
                </TD>
                <TD>{a.lastPollAt || '—'}</TD>
                <TD numeric align="right">{a.receivedTotal}</TD>
                <TD>
                  <div className="msg-row-actions">
                    {a.enabled ? (
                      <Button kind="ghost" size="sm" onClick={() => act(`/messaging/accounts/${a.id}/stop`, { method: 'POST' })}>
                        {t('messaging.stop', { defaultValue: 'Stop' })}
                      </Button>
                    ) : (
                      <Button kind="ghost" size="sm" onClick={() => act(`/messaging/accounts/${a.id}/start`, { method: 'POST' })}>
                        {t('messaging.start', { defaultValue: 'Start' })}
                      </Button>
                    )}
                    <Button kind="ghost" size="sm" onClick={() => setEditing(a)}>{t('common.edit', { defaultValue: 'Edit' })}</Button>
                    <Button kind="ghost" size="sm" onClick={() => remove(a)}>{t('common.delete', { defaultValue: 'Delete' })}</Button>
                  </div>
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
    </div>
  );
}

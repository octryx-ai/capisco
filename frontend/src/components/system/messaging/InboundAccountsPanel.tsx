import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pencil, PlugZap, Play, Plus, RefreshCw, Square, Trash2 } from 'lucide-react';
import { useConfirm } from '../../../context/ConfirmContext';
import { InboundAccountForm } from './InboundAccountForm';
import type { AdapterType, Choice, InboundAccount } from './InboundAccountForm';
import type { ActionOutcome } from './moduleSectionModel';
import { useMessagingApi } from './useMessagingApi';
import { HeaderActions, IconAction, OutcomeDialog, StatusBadge, TableCard, formatTime, needsDialog, toastOutcome } from './messagingUi';

const HEALTH_TONE: Record<string, 'ok' | 'warn' | 'danger' | 'idle'> = {
  RUNNING: 'ok', WAITING: 'idle', STOPPED: 'idle', BACKOFF: 'warn', UNAVAILABLE: 'danger'
};

/** Accounts of the installed inbound adapters with health and a connection test; the form comes from the module. */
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
  const [check, setCheck] = useState<ActionOutcome | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [a, list] = await Promise.all([api('/messaging/adapters'), api('/messaging/accounts')]);
      setAdapters(a);
      setAccounts(list);
      const [ws, ts] = await Promise.all([api('/workspaces').catch(() => []), api('/tenants').catch(() => [])]);
      setWorkspaces((ws || []).map((w: any) => ({ id: w.id, name: w.name })));
      setTenants((ts || []).map((x: any) => ({ id: x.id, name: x.name })));
      setNotice('');
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [api]);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (path: string, init?: RequestInit) => {
    try {
      await api(path, init);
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

  const test = async (account: InboundAccount) => {
    try {
      const result: ActionOutcome = await api(`/messaging/accounts/${account.id}/test`, { method: 'POST' });
      if (needsDialog(result)) setCheck(result);
      else toastOutcome(result, t('messaging.testOk', { defaultValue: 'Connected.' }), t('messaging.testFailed', { defaultValue: 'Connection failed.' }));
    } catch (e) {
      setNotice((e as Error).message);
    }
  };

  const remove = async (account: InboundAccount) => {
    const ok = await confirm({
      title: t('messaging.deleteTitle', { defaultValue: 'Delete account?' }),
      message: t('messaging.deleteMessage', { defaultValue: 'The account and its read position are removed; conversations stay.' }),
      danger: true
    });
    if (ok) await act(`/messaging/accounts/${account.id}`, { method: 'DELETE' });
  };

  const workspaceName = (id: number | null) => (id ? workspaces.find(w => w.id === id)?.name || '—' : t('messaging.globalShort', { defaultValue: 'Global' }));

  return (
    <div className="msg-stack">
      <HeaderActions>
        <IconAction label={t('common.refresh', { defaultValue: 'Refresh' })} onClick={load}
                    icon={<RefreshCw size={13} className={loading ? 'animate-spin' : ''} />} />
        <button type="button" className="cx-btn cx-btn--primary" disabled={adapters.length === 0} onClick={() => setEditing('new')}
                title={adapters.length === 0 ? t('messaging.noAdapters', { defaultValue: 'No inbound adapter is installed.' }) : undefined}>
          <Plus size={13} aria-hidden="true" /> {t('messaging.newAccount', { defaultValue: 'New account' })}
        </button>
      </HeaderActions>
      {notice && <div className="msg-alert" role="alert">{notice}</div>}
      <TableCard caption={t('messaging.accounts', { defaultValue: 'Accounts' })} hasRows={accounts.length > 0}
                 empty={t('messaging.noAccounts', { defaultValue: 'No accounts yet' })}
                 columns={[
                   { label: t('messaging.accountName', { defaultValue: 'Name' }) },
                   { label: t('messaging.workspace', { defaultValue: 'Workspace' }) },
                   { label: t('messaging.health', { defaultValue: 'Status' }), width: '200px' },
                   { label: t('messaging.lastPoll', { defaultValue: 'Last poll' }), width: '150px' },
                   { label: t('messaging.received', { defaultValue: 'Received' }), align: 'right', width: '90px' },
                   { label: t('common.actions', { defaultValue: 'Actions' }), hidden: true, width: '150px' }
                 ]}>
        {accounts.map(a => (
          <tr key={a.id}>
            <td>
              <span className="cx-table__name">{a.name}</span>
              <span className="msg-sub">{a.adapterLabel || a.adapterType}</span>
            </td>
            <td>{workspaceName(a.workspaceId)}</td>
            <td>
              <StatusBadge tone={HEALTH_TONE[a.health] || 'idle'}>{a.health.toLowerCase()}</StatusBadge>
              {a.lastError && <span className="msg-sub msg-sub--error" title={a.lastError}>{a.lastError}</span>}
              {a.nextAttemptAt && a.health === 'BACKOFF' && (
                <span className="msg-sub">{t('messaging.nextTry', { defaultValue: 'Next try {{at}}', at: formatTime(a.nextAttemptAt) })}</span>
              )}
            </td>
            <td className="msg-num">{formatTime(a.lastPollAt)}</td>
            <td className="msg-num" style={{ textAlign: 'right' }}>{a.receivedTotal}</td>
            <td>
              <div className="cx-table__actions msg-row-actions">
                <IconAction label={t('messaging.test', { defaultValue: 'Test connection' })} icon={<PlugZap size={13} />} onClick={() => test(a)} />
                {a.enabled
                  ? <IconAction label={t('messaging.stop', { defaultValue: 'Stop' })} icon={<Square size={13} />}
                                onClick={() => act(`/messaging/accounts/${a.id}/stop`, { method: 'POST' })} />
                  : <IconAction label={t('messaging.start', { defaultValue: 'Start' })} icon={<Play size={13} />}
                                onClick={() => act(`/messaging/accounts/${a.id}/start`, { method: 'POST' })} />}
                <IconAction label={t('common.edit', { defaultValue: 'Edit' })} icon={<Pencil size={13} />} onClick={() => setEditing(a)} />
                <IconAction label={t('common.delete', { defaultValue: 'Delete' })} icon={<Trash2 size={13} />} danger onClick={() => remove(a)} />
              </div>
            </td>
          </tr>
        ))}
      </TableCard>
      {editing && (
        <InboundAccountForm adapters={adapters} workspaces={workspaces} tenants={tenants}
                            account={editing === 'new' ? null : editing} onSave={save} onCancel={() => setEditing(null)} />
      )}
      {check && <OutcomeDialog title={t('messaging.test', { defaultValue: 'Test connection' })} outcome={check} onClose={() => setCheck(null)} />}
    </div>
  );
}

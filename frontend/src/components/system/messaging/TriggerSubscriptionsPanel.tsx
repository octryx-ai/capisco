import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2 } from 'lucide-react';
import { CxDialog, CxField, CxFieldGrid } from '../../ui/CxDialog';
import { HeaderActions, IconAction, TableCard } from './messagingUi';
import { useMessagingApi } from './useMessagingApi';

interface TriggerType {
  id: string;
  label: string;
  description: string;
  payloadFields: string[];
  workspaceHook?: boolean;
  workspaceEvent?: boolean;
}

const CUSTOM = 'event.custom';
const CUSTOM_NAME = /^[a-z0-9][a-z0-9.-]{0,60}$/;

interface Subscription {
  id: number;
  triggerType: string;
  workflowId: number;
  workflowName: string | null;
  accountId: number | null;
}

interface Named {
  id: number;
  name: string;
}

/** Which workflows a module's trigger type starts, for all accounts or one. */
export function TriggerSubscriptionsPanel() {
  const { t } = useTranslation();
  const api = useMessagingApi();
  const [types, setTypes] = useState<TriggerType[]>([]);
  const [subs, setSubs] = useState<Subscription[]>([]);
  const [workflows, setWorkflows] = useState<Named[]>([]);
  const [accounts, setAccounts] = useState<Named[]>([]);
  const [draft, setDraft] = useState({ triggerType: '', workflowId: '', accountId: '', eventName: '' });
  const [notice, setNotice] = useState('');
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    try {
      const [tt, s, w, a] = await Promise.all([api('/messaging/trigger-types'), api('/messaging/subscriptions'),
        api('/workflows').catch(() => []), api('/messaging/accounts')]);
      setTypes(tt);
      setSubs(s);
      setWorkflows((w || []).map((x: any) => ({ id: x.id, name: x.name })));
      setAccounts((a || []).map((x: any) => ({ id: x.id, name: x.name })));
    } catch (e) {
      setNotice((e as Error).message);
    }
  }, [api]);

  useEffect(() => {
    load();
  }, [load]);

  const add = async () => {
    try {
      await api('/messaging/subscriptions', {
        method: 'POST',
        body: JSON.stringify({
          triggerType: draft.triggerType === CUSTOM ? `event.${draft.eventName.trim()}` : draft.triggerType,
          workflowId: Number(draft.workflowId),
          accountId: draft.accountId && !workspaceWide ? Number(draft.accountId) : null
        })
      });
      setDraft({ triggerType: '', workflowId: '', accountId: '', eventName: '' });
      setAdding(false);
      setNotice('');
      await load();
    } catch (e) {
      setNotice((e as Error).message);
    }
  };

  const remove = async (id: number) => {
    await api(`/messaging/subscriptions/${id}`, { method: 'DELETE' }).catch(e => setNotice(e.message));
    await load();
  };

  const typeOf = (id: string) => types.find(x => x.id === id);
  const chosen = typeOf(draft.triggerType);
  const workspaceWide = !!(chosen?.workspaceHook || chosen?.workspaceEvent);
  const customName = draft.eventName.trim();
  const customValid = draft.triggerType !== CUSTOM || CUSTOM_NAME.test(customName);
  const labelOf = (id: string) => typeOf(id)?.label
    || (id.startsWith('event.') ? t('messaging.customEvent', { defaultValue: 'Custom event: {{name}}', name: id.slice(6) }) : id);
  const accountCell = (s: Subscription) => {
    const type = typeOf(s.triggerType);
    if (type?.workspaceHook || type?.workspaceEvent || s.triggerType.startsWith('event.')) {
      return t('messaging.ownWorkspace', { defaultValue: "The workflow's workspace" });
    }
    if (!s.accountId) return t('messaging.allAccounts', { defaultValue: 'All accounts' });
    return accounts.find(a => a.id === s.accountId)?.name || `#${s.accountId}`;
  };

  return (
    <div className="msg-stack">
      <HeaderActions>
        <button type="button" className="cx-btn cx-btn--primary" disabled={types.length === 0} onClick={() => setAdding(true)}
                title={types.length === 0 ? t('messaging.noTriggers', { defaultValue: 'No module brings a trigger type yet' }) : undefined}>
          <Plus size={13} aria-hidden="true" /> {t('messaging.newSubscription', { defaultValue: 'Start a workflow' })}
        </button>
      </HeaderActions>
      {notice && <div className="msg-alert" role="alert">{notice}</div>}
      <TableCard caption={t('messaging.subscriptions', { defaultValue: 'Started workflows' })} hasRows={subs.length > 0}
                 empty={types.length === 0
                   ? t('messaging.noTriggers', { defaultValue: 'No module brings a trigger type yet' })
                   : t('messaging.noSubscriptions', { defaultValue: 'No workflow is started yet' })}
                 columns={[
                   { label: t('messaging.triggerType', { defaultValue: 'When' }) },
                   { label: t('messaging.workflow', { defaultValue: 'Start workflow' }) },
                   { label: t('messaging.account', { defaultValue: 'Only for account' }) },
                   { label: t('common.actions', { defaultValue: 'Actions' }), hidden: true, width: '60px' }
                 ]}>
        {subs.map(s => (
          <tr key={s.id}>
            <td><span className="cx-table__name">{labelOf(s.triggerType)}</span></td>
            <td>{s.workflowName || `#${s.workflowId}`}</td>
            <td>{accountCell(s)}</td>
            <td>
              <div className="cx-table__actions msg-row-actions">
                <IconAction label={t('common.delete', { defaultValue: 'Delete' })} icon={<Trash2 size={13} />} danger onClick={() => remove(s.id)} />
              </div>
            </td>
          </tr>
        ))}
      </TableCard>
      {adding && (
        <CxDialog title={t('messaging.newSubscription', { defaultValue: 'Start a workflow' })} size="md" onClose={() => setAdding(false)}
                  onSubmit={(e: React.FormEvent) => { e.preventDefault(); add(); }}
                  footer={(
                    <>
                      <button type="button" className="cx-btn" onClick={() => setAdding(false)}>{t('common.cancel', { defaultValue: 'Cancel' })}</button>
                      <button type="submit" className="cx-btn cx-btn--primary" disabled={!draft.triggerType || !draft.workflowId || !customValid}>
                        {t('messaging.subscribe', { defaultValue: 'Add' })}
                      </button>
                    </>
                  )}>
          <CxFieldGrid cols={1}>
            <CxField label={t('messaging.triggerType', { defaultValue: 'When' })} htmlFor="msg-sub-type" required
                     help={chosen ? `${chosen.description} ${t('messaging.payload', { defaultValue: 'Input' })}: ${chosen.payloadFields.join(', ')}` : undefined}>
              <select id="msg-sub-type" className="cx-dlg-input" value={draft.triggerType} onChange={e => setDraft({ ...draft, triggerType: e.target.value })}>
                <option value="">—</option>
                {types.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}
              </select>
            </CxField>
            {draft.triggerType === CUSTOM && (
              <CxField label={t('messaging.eventName', { defaultValue: 'Event name' })} htmlFor="msg-sub-event" required
                       help={t('messaging.eventNameHelp', { defaultValue: 'The name the "Emit event" node uses, e.g. ticket.assigned: lower-case letters, digits, dots and hyphens.' })}
                       error={customName && !customValid ? t('messaging.eventNameInvalid', { defaultValue: 'Use lower-case letters, digits, dots and hyphens' }) : undefined}>
                <input id="msg-sub-event" className="cx-dlg-input" value={draft.eventName} placeholder="ticket.assigned"
                       onChange={e => setDraft({ ...draft, eventName: e.target.value })} />
              </CxField>
            )}
            <CxField label={t('messaging.workflow', { defaultValue: 'Start workflow' })} htmlFor="msg-sub-workflow" required>
              <select id="msg-sub-workflow" className="cx-dlg-input" value={draft.workflowId} onChange={e => setDraft({ ...draft, workflowId: e.target.value })}>
                <option value="">—</option>
                {workflows.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </CxField>
            {!workspaceWide && <CxField label={t('messaging.account', { defaultValue: 'Only for account' })} htmlFor="msg-sub-account">
              <select id="msg-sub-account" className="cx-dlg-input" value={draft.accountId} onChange={e => setDraft({ ...draft, accountId: e.target.value })}>
                <option value="">{t('messaging.allAccounts', { defaultValue: 'All accounts' })}</option>
                {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </CxField>}
          </CxFieldGrid>
        </CxDialog>
      )}
    </div>
  );
}

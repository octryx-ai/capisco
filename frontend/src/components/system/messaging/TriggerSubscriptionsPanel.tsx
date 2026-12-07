import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../ui/Button';
import { Field } from '../../ui/Field';
import { EmptyState } from '../../ui/Layout';
import { Table, TBody, TD, TH, THead, TR } from '../../ui/Table';
import { useMessagingApi } from './useMessagingApi';

interface TriggerType {
  id: string;
  label: string;
  description: string;
  payloadFields: string[];
}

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
  const [draft, setDraft] = useState({ triggerType: '', workflowId: '', accountId: '' });
  const [notice, setNotice] = useState('');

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
          triggerType: draft.triggerType,
          workflowId: Number(draft.workflowId),
          accountId: draft.accountId ? Number(draft.accountId) : null
        })
      });
      setDraft({ triggerType: '', workflowId: '', accountId: '' });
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

  if (types.length === 0) {
    return <EmptyState title={t('messaging.noTriggers', { defaultValue: 'No module brings a trigger type yet' })} />;
  }

  return (
    <div className="msg-page">
      <section className="msg-form" aria-label={t('messaging.newSubscription', { defaultValue: 'Start a workflow' })}>
        <div className="msg-fields">
          <Field id="msg-sub-type" label={t('messaging.triggerType', { defaultValue: 'When' })} required>
            <select className="input" value={draft.triggerType} onChange={e => setDraft({ ...draft, triggerType: e.target.value })}>
              <option value="">—</option>
              {types.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}
            </select>
          </Field>
          <Field id="msg-sub-workflow" label={t('messaging.workflow', { defaultValue: 'Start workflow' })} required>
            <select className="input" value={draft.workflowId} onChange={e => setDraft({ ...draft, workflowId: e.target.value })}>
              <option value="">—</option>
              {workflows.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </Field>
          <Field id="msg-sub-account" label={t('messaging.account', { defaultValue: 'Only for account' })}>
            <select className="input" value={draft.accountId} onChange={e => setDraft({ ...draft, accountId: e.target.value })}>
              <option value="">{t('messaging.allAccounts', { defaultValue: 'All accounts' })}</option>
              {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </Field>
        </div>
        <p className="msg-muted">
          {types.find(x => x.id === draft.triggerType)?.description}
          {draft.triggerType && ` ${t('messaging.payload', { defaultValue: 'Input' })}: ${types.find(x => x.id === draft.triggerType)?.payloadFields.join(', ')}`}
        </p>
        <div className="msg-form__actions">
          <Button kind="primary" disabled={!draft.triggerType || !draft.workflowId} onClick={add}>
            {t('messaging.subscribe', { defaultValue: 'Add' })}
          </Button>
        </div>
      </section>
      {notice && <p className="msg-notice msg-notice--error" role="alert">{notice}</p>}
      {subs.length > 0 && (
        <Table caption={t('messaging.subscriptions', { defaultValue: 'Started workflows' })}>
          <THead>
            <TR>
              <TH>{t('messaging.triggerType', { defaultValue: 'When' })}</TH>
              <TH>{t('messaging.workflow', { defaultValue: 'Start workflow' })}</TH>
              <TH>{t('messaging.account', { defaultValue: 'Only for account' })}</TH>
              <TH>{t('common.actions', { defaultValue: 'Actions' })}</TH>
            </TR>
          </THead>
          <TBody>
            {subs.map(s => (
              <TR key={s.id}>
                <TD>{types.find(x => x.id === s.triggerType)?.label || s.triggerType}</TD>
                <TD>{s.workflowName || `#${s.workflowId}`}</TD>
                <TD>{s.accountId ? accounts.find(a => a.id === s.accountId)?.name || `#${s.accountId}` : t('messaging.allAccounts', { defaultValue: 'All accounts' })}</TD>
                <TD><Button kind="ghost" size="sm" onClick={() => remove(s.id)}>{t('common.delete', { defaultValue: 'Delete' })}</Button></TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
    </div>
  );
}

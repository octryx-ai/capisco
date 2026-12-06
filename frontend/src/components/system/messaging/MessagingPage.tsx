import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../../ui/Layout';
import { Tabs } from '../../ui/Tabs';
import '../../ui/capisco.css';
import '../../ui/capisco-forms.css';
import './messaging.css';
import { InboundAccountsPanel } from './InboundAccountsPanel';
import { OutboxPanel } from './OutboxPanel';
import { TriggerSubscriptionsPanel } from './TriggerSubscriptionsPanel';

/** Administration of what messaging modules plug in: inbound accounts, the outbox and trigger subscriptions. */
export default function MessagingPage() {
  const { t } = useTranslation();
  const [tab, setTab] = useState('accounts');
  const tabs = [
    { id: 'accounts', label: t('messaging.tabAccounts', { defaultValue: 'Inbound accounts' }) },
    { id: 'outbox', label: t('messaging.tabOutbox', { defaultValue: 'Outbox' }) },
    { id: 'triggers', label: t('messaging.tabTriggers', { defaultValue: 'Triggers' }) }
  ];
  return (
    <div className="msg-page">
      <PageHeader title={t('messaging.title', { defaultValue: 'Messaging' })}
                  description={t('messaging.description', {
                    defaultValue: 'Accounts of inbound adapters, the outbox of sent messages and the workflows module triggers start.'
                  })} />
      <Tabs tabs={tabs} active={tab} onChange={setTab} label={t('messaging.title', { defaultValue: 'Messaging' })} idBase="msg" />
      <div role="tabpanel" id="msg-panel" aria-labelledby={`msg-tab-${tab}`}>
        {tab === 'accounts' && <InboundAccountsPanel />}
        {tab === 'outbox' && <OutboxPanel />}
        {tab === 'triggers' && <TriggerSubscriptionsPanel />}
      </div>
    </div>
  );
}

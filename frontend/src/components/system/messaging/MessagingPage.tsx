import { useState } from 'react';
import { HeaderActionsProvider } from './messagingUi';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../../ui/Layout';
import { Tabs } from '../../ui/Tabs';
import '../../ui/capisco.css';
import '../../ui/capisco-forms.css';
import './messaging.css';
import { InboundAccountsPanel } from './InboundAccountsPanel';
import { ModuleSectionsPanel } from './ModuleSectionsPanel';
import { OutboxPanel } from './OutboxPanel';
import { TriggerSubscriptionsPanel } from './TriggerSubscriptionsPanel';
import { groupSections, groupTabId } from './moduleSectionModel';
import { useModuleSections } from './useModuleSections';

/**
 * Administration of what messaging modules plug in: inbound accounts, the outbox, trigger subscriptions, and one
 * tab per module group with the screens that module describes.
 */
export default function MessagingPage() {
  const { t } = useTranslation();
  const [tab, setTab] = useState('accounts');
  const { sections } = useModuleSections('admin');
  const groups = groupSections(sections);
  const tabs = [
    { id: 'accounts', label: t('messaging.tabAccounts', { defaultValue: 'Inbound accounts' }) },
    { id: 'outbox', label: t('messaging.tabOutbox', { defaultValue: 'Outbox' }) },
    { id: 'triggers', label: t('messaging.tabTriggers', { defaultValue: 'Triggers' }) },
    ...groups.map(g => ({ id: groupTabId(g.group), label: g.group }))
  ];
  const group = groups.find(g => groupTabId(g.group) === tab);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  return (
    <div className="msg-page">
      <PageHeader title={t('messaging.title', { defaultValue: 'Messaging' })}
                  description={t('messaging.description', {
                    defaultValue: 'Accounts of inbound adapters, the outbox of sent messages, the workflows module triggers start, and the settings of installed modules.'
                  })}>
        <div ref={setSlot} className="msg-header-actions" />
      </PageHeader>
      <Tabs tabs={tabs} active={tab} onChange={setTab} label={t('messaging.title', { defaultValue: 'Messaging' })} idBase="msg" />
      <HeaderActionsProvider value={slot}>
        <div role="tabpanel" id="msg-panel" aria-labelledby={`msg-tab-${tab}`}>
          {tab === 'accounts' && <InboundAccountsPanel />}
          {tab === 'outbox' && <OutboxPanel />}
          {tab === 'triggers' && <TriggerSubscriptionsPanel />}
          {group && <ModuleSectionsPanel key={group.group} sections={group.sections} />}
        </div>
      </HeaderActionsProvider>
    </div>
  );
}

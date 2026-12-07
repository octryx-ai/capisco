import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useParams } from 'react-router-dom';
import { PageHeader } from '../../ui/Layout';
import '../../ui/capisco.css';
import './messaging.css';
import { ActionOutcomeNotice } from './ActionOutcomeNotice';
import type { ActionOutcome } from './moduleSectionModel';
import { RETURN_ACTION, returnInput, screenOrigin } from './moduleSectionModel';
import { useMessagingApi } from './useMessagingApi';

/**
 * Where the browser comes back from an external authorisation page: the answer in the address goes, with the
 * signed-in session, to the module screen that started it, which finishes the flow. It is sent once.
 */
export default function MessagingReturnPage() {
  const { t } = useTranslation();
  const api = useMessagingApi();
  const { section = '' } = useParams();
  const location = useLocation();
  const [outcome, setOutcome] = useState<ActionOutcome | null>(null);
  const sent = useRef(false);

  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    const input = returnInput(location.search);
    window.history.replaceState(null, '', window.location.pathname);
    api(`/module-sections/${encodeURIComponent(section)}/actions/${RETURN_ACTION}`, {
      method: 'POST', body: JSON.stringify({ recordId: null, input, origin: screenOrigin() })
    }).then(setOutcome).catch((e: Error) => setOutcome({ ok: false, message: e.message, details: [] }));
  }, [api, location.search, section]);

  return (
    <div className="msg-page">
      <PageHeader title={t('messaging.returnTitle', { defaultValue: 'Authorisation' })}
                  description={t('messaging.returnDescription', { defaultValue: 'Finishing the authorisation you started under Messaging.' })} />
      {outcome ? <ActionOutcomeNotice outcome={outcome} />
        : <p className="msg-sub--inline" role="status">{t('messaging.returnWorking', { defaultValue: 'Finishing…' })}</p>}
      <Link className="cx-btn" style={{ alignSelf: 'flex-start' }} to="/system/messaging">{t('messaging.returnBack', { defaultValue: 'Back to Messaging' })}</Link>
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshCw } from 'lucide-react';
import { Button } from '../../ui/Button';
import { EmptyState, Segmented, Toolbar } from '../../ui/Layout';
import { Status } from '../../ui/Status';
import { Table, TBody, TD, TH, THead, TR } from '../../ui/Table';
import { useMessagingApi } from './useMessagingApi';

interface OutboxRecipient {
  address: string;
  status: string;
  detail: string | null;
}

interface OutboxRow {
  id: number;
  channel: string;
  status: string;
  attempts: number;
  maxAttempts: number;
  nextAttemptAt: string | null;
  lastError: string | null;
  createdAt: string;
  recipients?: OutboxRecipient[];
}

const TONE: Record<string, 'ok' | 'warning' | 'danger' | 'idle'> = {
  SENT: 'ok', PARTIAL: 'warning', PENDING: 'idle', SENDING: 'idle', UNCERTAIN: 'warning', FAILED: 'danger', CANCELLED: 'idle'
};

/** Which decisions a person may take on a message in this status. */
export const decisionsFor = (status: string): Array<'RESEND' | 'MARK_SENT' | 'CANCEL'> => {
  if (status === 'UNCERTAIN') return ['RESEND', 'MARK_SENT', 'CANCEL'];
  if (status === 'FAILED') return ['RESEND', 'CANCEL'];
  if (status === 'PENDING') return ['CANCEL'];
  return [];
};

/** Queued messages with their per-recipient outcome; uncertain ones wait here for a decision. */
export function OutboxPanel() {
  const { t } = useTranslation();
  const api = useMessagingApi();
  const [filter, setFilter] = useState('attention');
  const [rows, setRows] = useState<OutboxRow[]>([]);
  const [open, setOpen] = useState<OutboxRow | null>(null);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    const query = filter === 'attention' ? '?status=UNCERTAIN&status=FAILED&status=PENDING' : '';
    try {
      setRows(await api(`/outbox${query}`));
    } catch (e) {
      setNotice((e as Error).message);
    }
  }, [api, filter]);

  useEffect(() => {
    load();
  }, [load]);

  const show = async (row: OutboxRow) => setOpen(await api(`/outbox/${row.id}`));

  const decide = async (row: OutboxRow, decision: string) => {
    try {
      setOpen(await api(`/outbox/${row.id}/decision`, { method: 'POST', body: JSON.stringify({ decision }) }));
      setNotice('');
      await load();
    } catch (e) {
      setNotice((e as Error).message);
    }
  };

  const labels: Record<string, string> = {
    RESEND: t('messaging.resend', { defaultValue: 'Send again' }),
    MARK_SENT: t('messaging.markSent', { defaultValue: 'Mark as sent' }),
    CANCEL: t('messaging.cancelSend', { defaultValue: 'Cancel' })
  };

  return (
    <div className="msg-page">
      <Toolbar right={<Button size="sm" onClick={load}><RefreshCw size={14} aria-hidden="true" /> {t('common.refresh', { defaultValue: 'Refresh' })}</Button>}>
        <Segmented ariaLabel={t('messaging.outboxFilter', { defaultValue: 'Show' })} value={filter} onChange={setFilter}
                   options={[
                     { value: 'attention', label: t('messaging.needsAttention', { defaultValue: 'Open and uncertain' }) },
                     { value: 'all', label: t('messaging.all', { defaultValue: 'All' }) }
                   ]} />
      </Toolbar>
      {notice && <p className="msg-notice msg-notice--error" role="alert">{notice}</p>}
      {rows.length === 0 ? (
        <EmptyState title={t('messaging.outboxEmpty', { defaultValue: 'Nothing waits in the outbox' })} />
      ) : (
        <Table caption={t('messaging.outbox', { defaultValue: 'Outbox' })}>
          <THead>
            <TR>
              <TH>#</TH>
              <TH>{t('messaging.channel', { defaultValue: 'Channel' })}</TH>
              <TH>{t('messaging.status', { defaultValue: 'Status' })}</TH>
              <TH align="right">{t('messaging.attempts', { defaultValue: 'Attempts' })}</TH>
              <TH>{t('messaging.lastError', { defaultValue: 'Last note' })}</TH>
              <TH>{t('common.actions', { defaultValue: 'Actions' })}</TH>
            </TR>
          </THead>
          <TBody>
            {rows.map(row => (
              <TR key={row.id}>
                <TD numeric>{row.id}</TD>
                <TD>{row.channel}</TD>
                <TD><Status tone={TONE[row.status] || 'idle'}>{row.status}</Status></TD>
                <TD numeric align="right">{row.attempts} / {row.maxAttempts}</TD>
                <TD>
                  <span className="msg-muted">{row.lastError || '—'}</span>
                  {open?.id === row.id && open.recipients && (
                    <ul className="msg-recipients">
                      {open.recipients.map(r => <li key={r.address}>{r.address}: {r.status}{r.detail ? ` (${r.detail})` : ''}</li>)}
                    </ul>
                  )}
                </TD>
                <TD>
                  <div className="msg-row-actions">
                    <Button kind="ghost" size="sm" onClick={() => show(row)}>{t('messaging.recipients', { defaultValue: 'Recipients' })}</Button>
                    {decisionsFor(row.status).map(d => (
                      <Button key={d} kind="ghost" size="sm" onClick={() => decide(row, d)}>{labels[d]}</Button>
                    ))}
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

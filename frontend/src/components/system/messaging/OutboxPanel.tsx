import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshCw, Users } from 'lucide-react';
import { CxDialog } from '../../ui/CxDialog';
import { Segmented } from '../../ui/Layout';
import { HeaderActions, IconAction, StatusBadge, TableCard, formatTime } from './messagingUi';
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

const TONE: Record<string, 'ok' | 'warn' | 'danger' | 'idle'> = {
  SENT: 'ok', DELIVERED: 'ok', PARTIAL: 'warn', PENDING: 'idle', SENDING: 'idle', UNCERTAIN: 'warn', FAILED: 'danger', CANCELLED: 'idle'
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
    <div className="msg-stack">
      <HeaderActions>
        <Segmented ariaLabel={t('messaging.outboxFilter', { defaultValue: 'Show' })} value={filter} onChange={setFilter}
                   options={[
                     { value: 'attention', label: t('messaging.needsAttention', { defaultValue: 'Open and uncertain' }) },
                     { value: 'all', label: t('messaging.all', { defaultValue: 'All' }) }
                   ]} />
        <IconAction label={t('common.refresh', { defaultValue: 'Refresh' })} icon={<RefreshCw size={13} />} onClick={load} />
      </HeaderActions>
      {notice && <div className="msg-alert" role="alert">{notice}</div>}
      <TableCard caption={t('messaging.outbox', { defaultValue: 'Outbox' })} hasRows={rows.length > 0}
                 empty={t('messaging.outboxEmpty', { defaultValue: 'Nothing waits in the outbox' })}
                 columns={[
                   { label: '#', width: '70px' },
                   { label: t('messaging.channel', { defaultValue: 'Channel' }), width: '120px' },
                   { label: t('messaging.status', { defaultValue: 'Status' }), width: '120px' },
                   { label: t('messaging.attempts', { defaultValue: 'Attempts' }), align: 'right', width: '90px' },
                   { label: t('messaging.created', { defaultValue: 'Created' }), width: '150px' },
                   { label: t('messaging.lastError', { defaultValue: 'Last note' }) },
                   { label: t('common.actions', { defaultValue: 'Actions' }), hidden: true, width: '260px' }
                 ]}>
        {rows.map(row => (
          <tr key={row.id}>
            <td className="msg-num">{row.id}</td>
            <td>{row.channel}</td>
            <td><StatusBadge tone={TONE[row.status] || 'idle'}>{row.status.toLowerCase()}</StatusBadge></td>
            <td className="msg-num" style={{ textAlign: 'right' }}>{row.attempts} / {row.maxAttempts}</td>
            <td className="msg-num">{formatTime(row.createdAt)}</td>
            <td><span className="msg-sub msg-sub--inline" title={row.lastError || undefined}>{row.lastError || '—'}</span></td>
            <td>
              <div className="cx-table__actions msg-row-actions">
                {decisionsFor(row.status).map(d => (
                  <button key={d} type="button" className="cx-btn msg-btn-sm" onClick={() => decide(row, d)}>{labels[d]}</button>
                ))}
                <IconAction label={t('messaging.recipients', { defaultValue: 'Recipients' })} icon={<Users size={13} />} onClick={() => show(row)} />
              </div>
            </td>
          </tr>
        ))}
      </TableCard>
      {open && (
        <CxDialog title={t('messaging.recipientsOf', { defaultValue: 'Recipients of #{{id}}', id: open.id })} size="md" onClose={() => setOpen(null)}
                  footer={<button type="button" className="cx-btn cx-btn--primary" onClick={() => setOpen(null)}>{t('common.close', { defaultValue: 'Close' })}</button>}>
          <TableCard caption={t('messaging.recipients', { defaultValue: 'Recipients' })} hasRows={(open.recipients || []).length > 0}
                     empty={t('messaging.noRecipients', { defaultValue: 'No recipients' })}
                     columns={[{ label: t('messaging.address', { defaultValue: 'Address' }) }, { label: t('messaging.status', { defaultValue: 'Status' }) }, { label: t('messaging.detail', { defaultValue: 'Detail' }) }]}>
            {(open.recipients || []).map(r => (
              <tr key={r.address}>
                <td>{r.address}</td>
                <td><StatusBadge tone={TONE[r.status] || 'idle'}>{r.status.toLowerCase()}</StatusBadge></td>
                <td className="msg-sub--inline">{r.detail || '—'}</td>
              </tr>
            ))}
          </TableCard>
        </CxDialog>
      )}
    </div>
  );
}

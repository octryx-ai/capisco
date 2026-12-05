import React, { useCallback, useEffect, useState } from 'react';
import { translate } from '../../appbuilder/utils/translate';
import { useOutletContext } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ShieldCheck, CheckCircle, XCircle, Clock, RotateCcw, AlertTriangle, ChevronDown, ChevronRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { DialogShell } from '../ui';
import { appUrl } from '../../basePath';
import ApprovalRunInput, { requestDataText } from './ApprovalRunInput';

const getBackendUrl = () => process.env.REACT_APP_BACKEND_URL || 'http://localhost:8081';

const statusStyles = t => ({
  PENDING: { label: t('approvals.status.pending', { defaultValue: 'Waiting for approval' }), cls: 'bg-amber-100 text-amber-800', Icon: Clock },
  EXECUTED: { label: t('approvals.status.executed', { defaultValue: 'Approved and executed' }), cls: 'bg-green-100 text-green-800', Icon: CheckCircle },
  FAILED: { label: t('approvals.status.failed', { defaultValue: 'Approved, execution failed' }), cls: 'bg-red-100 text-red-800', Icon: AlertTriangle },
  REJECTED: { label: t('approvals.status.rejected', { defaultValue: 'Rejected' }), cls: 'bg-red-100 text-red-800', Icon: XCircle },
  CANCELLED: { label: t('approvals.status.cancelled', { defaultValue: 'Withdrawn' }), cls: 'bg-gray-100 text-gray-600', Icon: RotateCcw }
});

/**
 * The four-eyes approval queue: the user's own requests and those they may decide (canDecide from the backend).
 * Decisions are checked and executed server-side; this page is only the view.
 */
const ApprovalQueue = () => {
  const { t } = useTranslation();
  // Built from `t` so the labels follow a language switch instead of freezing
  // whatever language happened to be loaded when the module was imported.
  const STATUS_STYLES = React.useMemo(() => statusStyles(t), [t]);
  const outletContext = useOutletContext() || {};
  const { setActiveMenu } = outletContext;
  const { getApiHeaders } = useAuth();
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [statusFilter, setStatusFilter] = useState('PENDING');
  const [expandedId, setExpandedId] = useState(null);
  const [decision, setDecision] = useState(null); // {entry, approve}
  const [comment, setComment] = useState('');
  const [deciding, setDeciding] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const query = statusFilter ? `?status=${statusFilter}` : '';
      const resp = await fetch(`${getBackendUrl()}/api/approvals${query}`, {
        headers: getApiHeaders(),
        credentials: 'include'
      });
      if (!resp.ok) throw new Error(`Status ${resp.status}`);
      setEntries(await resp.json());
    } catch (e) {
      setError(translate('approvals.loadFailed', 'Approvals could not be loaded: {{detail}}', { detail: e.message }));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, getApiHeaders]);

  useEffect(() => {
    if (setActiveMenu) setActiveMenu('approvals');
  }, [setActiveMenu]);

  useEffect(() => {
    load();
  }, [load]);

  const submitDecision = async () => {
    if (!decision) return;
    setDeciding(true);
    try {
      const action = decision.approve ? 'approve' : 'reject';
      const resp = await fetch(`${getBackendUrl()}/api/approvals/${decision.entry.id}/${action}`, {
        method: 'POST',
        headers: { ...getApiHeaders(), 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ comment })
      });
      const result = await resp.json();
      if (!resp.ok) throw new Error(result?.message || result?.error || `Status ${resp.status}`);
      setDecision(null);
      setComment('');
      document.dispatchEvent(new CustomEvent('appbuilder-approvals-changed'));
      await load();
      setExpandedId(decision.entry.id);
    } catch (e) {
      setError(translate('approvals.decisionFailed', 'The decision failed: {{detail}}', { detail: e.message }));
      setDecision(null);
    } finally {
      setDeciding(false);
    }
  };

  const cancelEntry = async entry => {
    try {
      const resp = await fetch(`${getBackendUrl()}/api/approvals/${entry.id}/cancel`, {
        method: 'POST',
        headers: getApiHeaders(),
        credentials: 'include'
      });
      if (!resp.ok) {
        const result = await resp.json().catch(() => ({}));
        throw new Error(result?.message || result?.error || `Status ${resp.status}`);
      }
      await load();
    } catch (e) {
      setError(translate('approvals.withdrawFailed', 'Withdrawing failed: {{detail}}', { detail: e.message }));
    }
  };

  const prettyJson = raw => {
    try {
      return JSON.stringify(JSON.parse(raw), null, 2);
    } catch (_e) {
      return raw;
    }
  };

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center">
          <ShieldCheck className="w-8 h-8 text-blue-600 mr-3" />
          <div>
            <h1 className="text-2xl font-semibold text-gray-900">{t('approvals.title', { defaultValue: 'Approvals' })}</h1>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {t('approvals.intro', {
                defaultValue: 'Four-eyes principle: actions run only after a second user confirms them.'
              })}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="input input-sm">
            <option value="PENDING">{t('approvals.filter.open', { defaultValue: 'Open' })}</option>
            <option value="">{t('approvals.filter.all', { defaultValue: 'All (last 100)' })}</option>
            <option value="EXECUTED">{t('approvals.filter.executed', { defaultValue: 'Executed' })}</option>
            <option value="FAILED">{t('approvals.filter.failed', { defaultValue: 'Failed' })}</option>
            <option value="REJECTED">{t('approvals.filter.rejected', { defaultValue: 'Rejected' })}</option>
            <option value="CANCELLED">{t('approvals.filter.cancelled', { defaultValue: 'Withdrawn' })}</option>
          </select>
          <button onClick={load} className="btn-secondary btn-sm">
            {t('approvals.refresh', { defaultValue: 'Refresh' })}
          </button>
        </div>
      </div>

      {error && <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded text-sm text-red-700">{error}</div>}

      {loading && entries.length === 0 ? (
        <div className="text-gray-500 dark:text-gray-400 text-sm">{t('approvals.loading', { defaultValue: 'Loading approvals…' })}</div>
      ) : entries.length === 0 ? (
        <div className="p-8 text-center text-gray-500 dark:text-gray-400 border border-dashed border-gray-300 rounded">
          {statusFilter === 'PENDING' ? t('approvals.noneOpen', { defaultValue: 'No open requests.' }) : t('approvals.none', { defaultValue: 'No requests.' })}
        </div>
      ) : (
        <div className="bg-white border border-gray-200 rounded-md overflow-hidden overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-gray-600">
              <tr>
                <th className="px-4 py-2 w-8"></th>
                <th className="px-4 py-2">{t('approvals.col.action', { defaultValue: 'Action' })}</th>
                <th className="px-4 py-2">{t('approvals.col.page', { defaultValue: 'Page' })}</th>
                <th className="px-4 py-2">{t('approvals.col.requestedBy', { defaultValue: 'Requested by' })}</th>
                <th className="px-4 py-2">{t('approvals.col.time', { defaultValue: 'Time' })}</th>
                <th className="px-4 py-2">{t('approvals.col.role', { defaultValue: 'Role' })}</th>
                <th className="px-4 py-2">{t('approvals.col.status', { defaultValue: 'Status' })}</th>
                <th className="px-4 py-2 text-right">{t('approvals.col.decision', { defaultValue: 'Decision' })}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {entries.map(e => {
                const st = STATUS_STYLES[e.status] || STATUS_STYLES.PENDING;
                const expanded = expandedId === e.id;
                return (
                  <React.Fragment key={e.id}>
                    <tr className="hover:bg-gray-50">
                      <td className="px-4 py-2">
                        <button onClick={() => setExpandedId(expanded ? null : e.id)} className="btn-icon">
                          {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                        </button>
                      </td>
                      <td className="px-4 py-2 font-medium text-gray-900">
                        {e.buttonLabel || e.buttonId}
                        <span className="ml-2 text-xs text-gray-500 dark:text-gray-400">{e.actionType}</span>
                      </td>
                      <td className="px-4 py-2 text-gray-600">
                        <a className="text-blue-600 hover:underline" href={appUrl(`/appbuilder/${e.pageId}/view`)}>
                          {t('approvals.pageN', { defaultValue: 'Page {{id}}', id: e.pageId })}
                        </a>
                      </td>
                      <td className="px-4 py-2 text-gray-600">
                        {e.requestedBy}
                        {e.own ? ` (${t('approvals.me', { defaultValue: 'me' })})` : ''}
                      </td>
                      <td className="px-4 py-2 text-gray-600">{e.requestedAt ? e.requestedAt.replace('T', ' ').slice(0, 19) : ''}</td>
                      <td className="px-4 py-2 text-gray-600">{e.approverRole || '–'}</td>
                      <td className="px-4 py-2">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium ${st.cls}`}>
                          <st.Icon size={12} />
                          {st.label}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-right whitespace-nowrap">
                        {e.status === 'PENDING' && e.canDecide && (
                          <>
                            <button
                              onClick={() => {
                                setDecision({ entry: e, approve: true });
                                setComment('');
                              }}
                              className="btn-primary btn-sm mr-1"
                            >
                              {t('approvals.approve', { defaultValue: 'Approve' })}
                            </button>
                            <button
                              onClick={() => {
                                setDecision({ entry: e, approve: false });
                                setComment('');
                              }}
                              className="btn-danger btn-sm"
                            >
                              {t('approvals.reject', { defaultValue: 'Reject' })}
                            </button>
                          </>
                        )}
                        {e.status === 'PENDING' && e.own && (
                          <button onClick={() => cancelEntry(e)} className="btn-secondary btn-sm">
                            {t('approvals.withdraw', { defaultValue: 'Withdraw' })}
                          </button>
                        )}
                        {e.status === 'PENDING' && !e.canDecide && !e.own && (
                          <span className="text-xs text-gray-500 dark:text-gray-400">{t('approvals.noPermission', { defaultValue: 'no permission' })}</span>
                        )}
                      </td>
                    </tr>
                    {expanded && (
                      <tr className="bg-gray-50">
                        <td></td>
                        <td colSpan={7} className="px-4 py-2">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <ApprovalRunInput payloadJson={e.payloadJson} className="mb-3" />
                              <div className="text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1">
                                {t('approvals.payload', { defaultValue: 'Request data (rows + inputs)' })}
                              </div>
                              <pre className="text-xs bg-white border border-gray-200 rounded p-2 overflow-auto max-h-48">
                                {requestDataText(e.payloadJson)}
                              </pre>
                            </div>
                            <div>
                              <div className="text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1">
                                {e.status === 'PENDING'
                                  ? t('approvals.undecided', { defaultValue: 'Not decided yet' })
                                  : t('approvals.decidedBy', {
                                      defaultValue: 'Decided by {{who}} {{when}}',
                                      who: e.decidedBy || '–',
                                      when: e.decidedAt ? '(' + e.decidedAt.replace('T', ' ').slice(0, 19) + ')' : ''
                                    })}
                              </div>
                              {e.decisionComment && (
                                <div className="text-xs text-gray-700 mb-1">
                                  {t('approvals.comment', { defaultValue: 'Comment' })}: {e.decisionComment}
                                </div>
                              )}
                              {e.resultJson && (
                                <pre className="text-xs bg-white border border-gray-200 rounded p-2 overflow-auto max-h-48">{prettyJson(e.resultJson)}</pre>
                              )}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Decision dialog with a comment */}
      {decision && (
        <DialogShell onClose={() => setDecision(null)} width="28rem" labelledBy="approvalqueue-dialog-title" role="alertdialog">
          <div className="p-6">
            <h2 id="approvalqueue-dialog-title" className="text-base font-semibold text-gray-900 mb-2 flex items-center gap-2">
              {decision.approve ? <CheckCircle size={18} className="text-green-600" /> : <XCircle size={18} className="text-red-600" />}
              {decision.approve
                ? t('approvals.confirmApprove', { defaultValue: 'Approve and run the action?' })
                : t('approvals.confirmReject', { defaultValue: 'Reject the request?' })}
            </h2>
            <p className="text-sm text-gray-600 mb-3">
              {t('approvals.requestedByLine', {
                defaultValue: '"{{label}}" - requested by {{who}}.',
                label: decision.entry.buttonLabel || decision.entry.buttonId,
                who: decision.entry.requestedBy
              })}
              {decision.approve &&
                ` ${t('approvals.runsImmediately', {
                  defaultValue: 'The action runs on the server straight away.'
                })}`}
            </p>
            {decision.approve && <ApprovalRunInput payloadJson={decision.entry.payloadJson} className="mb-3" />}
            <textarea
              value={comment}
              onChange={e => setComment(e.target.value)}
              placeholder={t('approvals.commentPlaceholder', { defaultValue: 'Comment (optional)' })}
              className="input w-full mb-3"
              rows={2}
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setDecision(null)} className="btn-secondary btn-sm" disabled={deciding}>
                {t('approvals.cancel', { defaultValue: 'Cancel' })}
              </button>
              <button
                onClick={submitDecision}
                disabled={deciding}
                className={`px-3 py-1.5 text-sm text-white rounded ${decision.approve ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'}
                  disabled:opacity-50`}
              >
                {deciding
                  ? t('approvals.running', { defaultValue: 'Running…' })
                  : decision.approve
                    ? t('approvals.approve', { defaultValue: 'Approve' })
                    : t('approvals.reject', { defaultValue: 'Reject' })}
              </button>
            </div>
          </div>
        </DialogShell>
      )}
    </div>
  );
};

export default ApprovalQueue;

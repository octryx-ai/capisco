import React, { useState, useEffect, useCallback } from 'react';
import { toast } from 'react-toastify';
import {
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
  Inbox,
  Send,
  ListChecks
} from 'lucide-react';
import useDynamicTranslation from '../../hooks/useDynamicTranslation';
import approvalService from '../../services/approvalService';
import { approvalSummary } from '../../services/approvalSummary';

const TABS = {
  ACTIONABLE: 'actionable',
  MY_REQUESTS: 'myRequests',
  PENDING: 'pending'
};

/**
 * Inbox for workflow approvals: approve/reject requests assigned to the
 * current user and track own approval requests.
 */
const ApprovalInbox = () => {
  const { translate } = useDynamicTranslation();
  const [activeTab, setActiveTab] = useState(TABS.ACTIONABLE);
  const [approvals, setApprovals] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(false);
  const [commentFor, setCommentFor] = useState(null); // { approvalId, action }
  const [comment, setComment] = useState('');

  const loadApprovals = useCallback(async (tab) => {
    setLoading(true);
    try {
      let data;
      if (tab === TABS.ACTIONABLE) {
        data = await approvalService.getActionable();
      } else if (tab === TABS.MY_REQUESTS) {
        data = await approvalService.getMyRequests();
      } else {
        data = await approvalService.getPending();
      }
      setApprovals(Array.isArray(data) ? data : []);
    } catch (error) {
      toast.error(translate('componentProps.workflow.approvals.error.loading', 'Failed to load approvals.'));
      setApprovals([]);
    } finally {
      setLoading(false);
    }
  }, [translate]);

  const loadStats = useCallback(async () => {
    try {
      setStats(await approvalService.getStats());
    } catch (error) {
      // stats are non-critical
    }
  }, []);

  useEffect(() => {
    loadApprovals(activeTab);
    loadStats();
  }, [activeTab, loadApprovals, loadStats]);

  const submitDecision = async () => {
    if (!commentFor) return;
    const { approvalId, action } = commentFor;
    try {
      if (action === 'approve') {
        await approvalService.approve(approvalId, comment);
        toast.success(translate('componentProps.workflow.approvals.approved', 'Request approved - workflow continues.'));
      } else {
        await approvalService.reject(approvalId, comment);
        toast.success(translate('componentProps.workflow.approvals.rejected', 'Request rejected.'));
      }
      setCommentFor(null);
      setComment('');
      loadApprovals(activeTab);
      loadStats();
    } catch (error) {
      const message = error.response?.data?.error
        || translate('componentProps.workflow.approvals.error.decision', 'Decision could not be saved.');
      toast.error(message);
    }
  };

  const statusBadge = (status) => {
    const styles = {
      PENDING: 'bg-yellow-100 text-yellow-800',
      APPROVED: 'bg-green-100 text-green-800',
      REJECTED: 'bg-red-100 text-red-800',
      EXPIRED: 'bg-gray-100 text-gray-600'
    };
    return (
      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${styles[status] || 'bg-gray-100 text-gray-600'}`}>
        {status}
      </span>
    );
  };

  const formatDate = (value) => {
    if (!value) return '-';
    try {
      return new Date(value).toLocaleString();
    } catch (error) {
      return String(value);
    }
  };

  const tabs = [
    { key: TABS.ACTIONABLE, icon: Inbox, label: translate('componentProps.workflow.approvals.tab.actionable', 'For me to decide') },
    { key: TABS.MY_REQUESTS, icon: Send, label: translate('componentProps.workflow.approvals.tab.myRequests', 'My requests') },
    { key: TABS.PENDING, icon: ListChecks, label: translate('componentProps.workflow.approvals.tab.pending', 'All pending') }
  ];

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-2xl font-semibold text-gray-800 dark:text-gray-100">
            {translate('componentProps.workflow.approvals.title', 'Workflow Approvals')}
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {translate('componentProps.workflow.approvals.subtitle', 'Approve or reject paused workflows.')}
          </p>
        </div>
        <button
          onClick={() => { loadApprovals(activeTab); loadStats(); }}
          className="btn-secondary btn-sm"
        >
          <RefreshCw size={14} className="mr-1.5" />
          {translate('actions.refresh', 'Refresh')}
        </button>
      </div>

      {/* Stats */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
          {[
            { label: translate('componentProps.workflow.approvals.stats.actionable', 'Actionable by me'), value: stats.actionableByMe },
            { label: translate('componentProps.workflow.approvals.stats.pending', 'Pending'), value: stats.pendingCount },
            { label: translate('componentProps.workflow.approvals.stats.approved', 'Approved'), value: stats.approvedCount },
            { label: translate('componentProps.workflow.approvals.stats.rejected', 'Rejected'), value: stats.rejectedCount }
          ].map((item) => (
            <div key={item.label} className="bg-white dark:bg-gray-800 rounded border border-gray-200 dark:border-gray-700 p-3">
              <p className="text-xs text-gray-500 dark:text-gray-400">{item.label}</p>
              <p className="text-lg font-semibold text-gray-800 dark:text-gray-100">{item.value ?? 0}</p>
            </div>
          ))}
        </div>
      )}

      {/* Tabs */}
      <div className="flex border-b border-gray-200 dark:border-gray-700 mb-4">
        {tabs.map(({ key, icon: Icon, label }) => (
          <button
            key={key}
            onClick={() => setActiveTab(key)}
            className={`tab ${activeTab === key ? 'tab-active' : ''}`}
          >
            <Icon size={14} className="mr-1.5" />
            {label}
          </button>
        ))}
      </div>

      {/* List */}
      {loading ? (
        <div className="text-center py-10 text-gray-500 dark:text-gray-400">
          {translate('app.loading', 'Loading...')}
        </div>
      ) : approvals.length === 0 ? (
        <div className="text-center py-10 text-gray-500 dark:text-gray-400 bg-white dark:bg-gray-800 rounded border border-gray-200 dark:border-gray-700">
          <Clock size={24} className="mx-auto mb-2 text-gray-400" />
          {translate('componentProps.workflow.approvals.empty', 'No approvals found.')}
        </div>
      ) : (
        <div className="space-y-3">
          {approvals.map((approval) => (
            <div
              key={approval.approvalId}
              className="bg-white dark:bg-gray-800 rounded border border-gray-200 dark:border-gray-700 p-4"
            >
              <div className="flex items-start justify-between">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-medium text-gray-800 dark:text-gray-100 truncate">{approval.title}</h3>
                    {statusBadge(approval.status)}
                  </div>
                  {approval.description && (
                    <p className="text-sm text-gray-600 dark:text-gray-300 mt-1">{approval.description}</p>
                  )}
                  {approvalSummary(approval).length > 0 && (
                    <div data-testid="approval-summary" className="flex flex-wrap gap-x-3 gap-y-1 mt-1 text-xs text-gray-700 dark:text-gray-200">
                      {approvalSummary(approval).map((item) => (
                        <span key={item.label}>
                          <span className="text-gray-500 dark:text-gray-400">{item.label}:</span> {item.value}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-xs text-gray-500 dark:text-gray-400">
                    <span>{translate('componentProps.workflow.approvals.requestedBy', 'Requested by')}: {approval.requestedBy}</span>
                    <span>{translate('componentProps.workflow.approvals.workflow', 'Workflow')}: #{approval.workflowId} (v{approval.workflowVersion})</span>
                    <span>{translate('componentProps.workflow.approvals.createdAt', 'Created')}: {formatDate(approval.createdAt)}</span>
                    {approval.expiresAt && (
                      <span>{translate('componentProps.workflow.approvals.expiresAt', 'Expires')}: {formatDate(approval.expiresAt)}</span>
                    )}
                    {approval.approvedBy && (
                      <span>{translate('componentProps.workflow.approvals.decidedBy', 'Decided by')}: {approval.approvedBy}</span>
                    )}
                  </div>
                  {approval.approvalComment && (
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 italic">
                      "{approval.approvalComment}"
                    </p>
                  )}
                </div>
                {activeTab === TABS.ACTIONABLE && approval.status === 'PENDING' && (
                  <div className="flex gap-2 ml-4 flex-shrink-0">
                    <button
                      onClick={() => { setCommentFor({ approvalId: approval.approvalId, action: 'approve' }); setComment(''); }}
                      className="btn-primary btn-sm"
                    >
                      <CheckCircle2 size={14} className="mr-1" />
                      {translate('componentProps.workflow.approvals.approve', 'Approve')}
                    </button>
                    <button
                      onClick={() => { setCommentFor({ approvalId: approval.approvalId, action: 'reject' }); setComment(''); }}
                      className="btn-danger btn-sm"
                    >
                      <XCircle size={14} className="mr-1" />
                      {translate('componentProps.workflow.approvals.reject', 'Reject')}
                    </button>
                  </div>
                )}
              </div>

              {/* Inline comment box for the decision */}
              {commentFor && commentFor.approvalId === approval.approvalId && (
                <div className="mt-3 border-t border-gray-200 dark:border-gray-700 pt-3">
                  <textarea
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder={translate('componentProps.workflow.approvals.commentPlaceholder', 'Optional comment...')}
                    rows={2}
                    className="input w-full"
                  />
                  <div className="flex justify-end gap-2 mt-2">
                    <button
                      onClick={() => { setCommentFor(null); setComment(''); }}
                      className="btn-secondary btn-sm"
                    >
                      {translate('actions.cancel', 'Cancel')}
                    </button>
                    <button
                      onClick={submitDecision}
                      className={`px-3 py-1.5 text-sm rounded text-white ${
                        commentFor.action === 'approve'
                          ? 'bg-green-600 hover:bg-green-700'
                          : 'bg-red-600 hover:bg-red-700'
                      }`}
                    >
                      {commentFor.action === 'approve'
                        ? translate('componentProps.workflow.approvals.confirmApprove', 'Confirm approval')
                        : translate('componentProps.workflow.approvals.confirmReject', 'Confirm rejection')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default ApprovalInbox;

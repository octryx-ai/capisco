import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, XCircle, RefreshCw, Clock } from 'lucide-react';
import approvalService from '../../../services/approvalService';
import { approvalSummary } from '../../../services/approvalSummary';
import { resolveI18n } from '../../utils/textResolve';
import { showNotification } from '../../utils/notification';
import { ComponentRenderProps } from '../registry';
import { refreshPageData } from '../../utils/pageDataRefresh';

interface ApprovalItem {
  approvalId: string;
  title: string;
  description?: string;
  status: string;
  requestedBy: string;
  workflowId: number;
  workflowVersion: number;
  createdAt?: string;
  expiresAt?: string;
  inputSummary?: unknown;
  inputData?: unknown;
}

/**
 * Approval panel: shows the pending workflow approvals the logged-in user may
 * decide on, directly on an AppBuilder page, and allows approving/rejecting
 * with an optional comment.
 */
export const ApprovalPanelComponent: React.FC<ComponentRenderProps> = ({ component, editMode, onClick }) => {
  const { t } = useTranslation();
  const [approvals, setApprovals] = useState<ApprovalItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [decision, setDecision] = useState<{ approvalId: string; action: 'approve' | 'reject' } | null>(null);
  const [comment, setComment] = useState('');

  const refreshSeconds = Number(component.properties?.refreshSeconds ?? 60);
  const maxItems = Number(component.properties?.maxItems ?? 10);
  const summaryLimit = Number(component.properties?.summaryLimit) || undefined;
  const title = resolveI18n(component.content, t) || t('widget.approval.title', { defaultValue: 'Open approvals' });

  const load = useCallback(async () => {
    if (editMode) return;
    setLoading(true);
    try {
      const data = await approvalService.getActionable();
      setApprovals(Array.isArray(data) ? data.slice(0, maxItems) : []);
    } catch (error) {
      // The panel stays empty; no toast spam on refreshes
    } finally {
      setLoading(false);
    }
  }, [editMode, maxItems]);

  useEffect(() => {
    load();
    if (editMode || refreshSeconds <= 0) return;
    const interval = setInterval(load, Math.max(10, refreshSeconds) * 1000);
    return () => clearInterval(interval);
  }, [load, refreshSeconds, editMode]);

  const submitDecision = async () => {
    if (!decision) return;
    try {
      if (decision.action === 'approve') {
        await approvalService.approve(decision.approvalId, comment);
        showNotification(t('widget.approval.granted', { defaultValue: 'Approval granted - the workflow continues' }), 'success');
      } else {
        await approvalService.reject(decision.approvalId, comment);
        showNotification(t('widget.approval.rejected', { defaultValue: 'Request rejected' }), 'success');
      }
      setDecision(null);
      setComment('');
      load();
      // The grids and queries beside the panel show the decision; the resumed workflow may write a moment later
      void refreshPageData(component.id, 1500);
    } catch (error: any) {
      showNotification(error?.response?.data?.error || t('widget.approval.decisionFailed', { defaultValue: 'The decision failed' }), 'error');
    }
  };

  const formatDate = (value?: string) => {
    if (!value) return '';
    try {
      return new Date(value).toLocaleString();
    } catch (e) {
      return value;
    }
  };

  // Sample data in edit mode, so that the widget stays designable
  const displayed: ApprovalItem[] = editMode
    ? [
        {
          approvalId: 'demo',
          title: t('widget.approval.sampleTitle', { defaultValue: 'Example: approve an amount' }),
          status: 'PENDING',
          requestedBy: 'sample.user',
          workflowId: 1,
          workflowVersion: 1,
          description: t('widget.approval.sampleDescription', {
            defaultValue: 'This is how open approvals look in the viewer.'
          }),
          inputSummary: [{ label: 'orderId', value: '1042' }]
        }
      ]
    : approvals;

  return (
    <div
      onClick={editMode ? onClick : undefined}
      style={{
        backgroundColor: 'var(--apb-surface)',
        border: '1px solid var(--apb-border)',
        borderRadius: 'var(--apb-radius)',
        padding: '12px 14px',
        cursor: editMode ? 'pointer' : 'default'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Clock size={14} style={{ color: 'var(--cs-warn)' }} />
          <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--apb-heading)' }}>{title}</span>
          {displayed.length > 0 && (
            <span
              style={{
                fontSize: '11px',
                backgroundColor: 'color-mix(in srgb, var(--cs-warn) 12%, var(--apb-surface))',
                color: 'color-mix(in srgb, var(--cs-warn) 65%, var(--apb-heading))',
                borderRadius: 'var(--apb-radius-sm)',
                padding: '1px 6px',
                fontWeight: 600,
                fontVariantNumeric: 'tabular-nums'
              }}
            >
              {displayed.length}
            </span>
          )}
        </div>
        {!editMode && (
          <button
            onClick={load}
            title={t('widget.refresh', { defaultValue: 'Refresh' })}
            style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'var(--apb-muted)' }}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : undefined} />
          </button>
        )}
      </div>

      {displayed.length === 0 ? (
        <div style={{ fontSize: '12px', color: 'var(--apb-muted)', textAlign: 'center', padding: '14px 0' }}>
          {t('widget.approval.none', { defaultValue: 'No open approvals' })}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {displayed.map(approval => (
            <div
              key={approval.approvalId}
              style={{
                border: '1px solid var(--apb-border)',
                backgroundColor: 'var(--apb-surface-sunken)',
                borderRadius: 'var(--apb-radius-sm)',
                padding: '10px 12px'
              }}
            >
              <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--apb-heading)' }}>{approval.title}</div>
              {approval.description && <div style={{ fontSize: '12px', color: 'var(--apb-text)', marginTop: '2px' }}>{approval.description}</div>}
              {approvalSummary(approval, summaryLimit).length > 0 && (
                <div data-testid="approval-summary" style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 10px', marginTop: '4px', fontSize: '11px' }}>
                  {approvalSummary(approval, summaryLimit).map(item => (
                    <span key={item.label} style={{ color: 'var(--apb-text)' }}>
                      <span style={{ color: 'var(--apb-muted)' }}>{item.label}:</span> {item.value}
                    </span>
                  ))}
                </div>
              )}
              <div style={{ fontSize: '11px', color: 'var(--apb-muted)', marginTop: '4px' }}>
                {t('widget.approval.requestedBy', {
                  defaultValue: 'From {{user}} · workflow #{{workflow}}',
                  user: approval.requestedBy,
                  workflow: approval.workflowId
                })}
                {approval.expiresAt &&
                  ' · ' +
                    t('widget.approval.expiresAt', {
                      defaultValue: 'expires: {{date}}',
                      date: formatDate(approval.expiresAt)
                    })}
              </div>

              {decision?.approvalId === approval.approvalId ? (
                <div style={{ marginTop: '8px' }}>
                  <textarea
                    value={comment}
                    onChange={e => setComment(e.target.value)}
                    placeholder={t('widget.approval.commentPlaceholder', { defaultValue: 'Optional comment...' })}
                    rows={2}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      fontSize: '12px',
                      padding: '6px 8px',
                      backgroundColor: 'var(--apb-surface)',
                      color: 'var(--apb-heading)',
                      border: '1px solid var(--apb-border)',
                      borderRadius: 'var(--apb-radius-sm)'
                    }}
                  />
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px', marginTop: '6px' }}>
                    <button
                      onClick={() => {
                        setDecision(null);
                        setComment('');
                      }}
                      style={{
                        color: 'var(--apb-text)',
                        padding: '4px 10px',
                        fontSize: '12px',
                        border: '1px solid var(--apb-border)',
                        borderRadius: 'var(--apb-radius-sm)',
                        background: 'var(--apb-surface)',
                        cursor: 'pointer'
                      }}
                    >
                      {t('widget.cancel', { defaultValue: 'Cancel' })}
                    </button>
                    <button
                      onClick={submitDecision}
                      style={{
                        padding: '4px 10px',
                        fontSize: '12px',
                        border: 'none',
                        borderRadius: 'var(--apb-radius-sm)',
                        background: decision.action === 'approve' ? 'var(--cs-ok)' : 'var(--cs-danger)',
                        color: decision.action === 'approve' ? 'var(--cs-on-ok, #fff)' : 'var(--cs-on-danger, #fff)',
                        cursor: 'pointer'
                      }}
                    >
                      {decision.action === 'approve'
                        ? t('widget.approval.confirmApprove', { defaultValue: 'Confirm approval' })
                        : t('widget.approval.confirmReject', { defaultValue: 'Confirm rejection' })}
                    </button>
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', gap: '6px', marginTop: '8px' }}>
                  <button
                    disabled={editMode}
                    onClick={() => {
                      setDecision({ approvalId: approval.approvalId, action: 'approve' });
                      setComment('');
                    }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '4px 10px',
                      fontSize: '12px',
                      border: 'none',
                      borderRadius: 'var(--apb-radius-sm)',
                      background: 'var(--cs-ok)',
                      color: 'var(--cs-on-ok, #fff)',
                      cursor: editMode ? 'default' : 'pointer'
                    }}
                  >
                    <CheckCircle2 size={12} /> {t('approvals.approve', { defaultValue: 'Approve' })}
                  </button>
                  <button
                    disabled={editMode}
                    onClick={() => {
                      setDecision({ approvalId: approval.approvalId, action: 'reject' });
                      setComment('');
                    }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '4px 10px',
                      fontSize: '12px',
                      border: 'none',
                      borderRadius: 'var(--apb-radius-sm)',
                      background: 'var(--cs-danger)',
                      color: 'var(--cs-on-danger, #fff)',
                      cursor: editMode ? 'default' : 'pointer'
                    }}
                  >
                    <XCircle size={12} /> {t('approvals.reject', { defaultValue: 'Reject' })}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

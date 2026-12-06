import React, { useId } from 'react';
import { X, CheckCircle, AlertTriangle, AlertCircle } from 'lucide-react';
import i18next from 'i18next';
import { resolveI18n } from '../../../utils/textResolve';
import { translate } from '../../../utils/translate';
import { followInWindow } from '../../../utils/pageWindow';
import { appUrl } from '../../../../basePath';
import { responseFields } from './workflowResponseView';

interface WorkflowResultDialogProps {
  result: {
    success: boolean;
    message: string;
    data?: any;
    workflow: string;
    errorLevel?: 'info' | 'warning' | 'error';
    /** Key figures from the workflow's summary. */
    stats?: { iterations?: number; changed?: number; failedSteps?: number; writes?: number; connectorWrites?: number };
    /** What the workflow's response node answered; its sentence is the message, its plain fields are listed. */
    response?: unknown;
    /** The action's own label: the title says what the user did, not which workflow ran. */
    title?: string;
    /** Where the result can be seen (e.g. the record page with the analysis) - one row only. */
    link?: { href: string; label: string; config: any };
  } | null;
  onClose: () => void;
}

export const WorkflowResultDialog: React.FC<WorkflowResultDialogProps> = ({
  result,
  onClose
}) => {
  const titleId = useId();
  if (!result) return null;

  let icon;
  let color;
  let bgColor;
  
  // A warning is not a success: a run that completes cleanly but changes
  // nothing must not look green.
  if (result.success && result.errorLevel === 'warning') {
    icon = <AlertTriangle size={24} />;
    color = 'color-mix(in srgb, var(--cs-warn) 70%, var(--apb-heading))';
    bgColor = 'color-mix(in srgb, var(--cs-warn) 10%, var(--apb-surface))';
  } else if (result.success && result.errorLevel === 'info') {
    // Started but not finished (waiting for an approval or a timer): neither green nor an error.
    icon = <AlertCircle size={24} />;
    color = 'color-mix(in srgb, var(--cs-accent) 70%, var(--apb-heading))';
    bgColor = 'var(--cs-accent-soft)';
  } else if (result.success) {
    icon = <CheckCircle size={24} />;
    color = 'color-mix(in srgb, var(--cs-ok) 70%, var(--apb-heading))';
    bgColor = 'color-mix(in srgb, var(--cs-ok) 10%, var(--apb-surface))';
  } else {
    switch (result.errorLevel) {
      case 'info':
        icon = <AlertCircle size={24} />;
        color = 'color-mix(in srgb, var(--cs-accent) 70%, var(--apb-heading))';
        bgColor = 'var(--cs-accent-soft)';
        break;
      case 'warning':
        icon = <AlertTriangle size={24} />;
        color = 'color-mix(in srgb, var(--cs-warn) 70%, var(--apb-heading))';
        bgColor = 'color-mix(in srgb, var(--cs-warn) 10%, var(--apb-surface))';
        break;
      default:
        icon = <AlertCircle size={24} />;
        color = 'color-mix(in srgb, var(--cs-danger) 75%, var(--apb-heading))';
        bgColor = 'color-mix(in srgb, var(--cs-danger) 10%, var(--apb-surface))';
    }
  }

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)',
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      zIndex: 1000
    }}>
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} style={{
        backgroundColor: 'var(--apb-surface)',
        borderRadius: 'var(--apb-radius)',
        width: '100%',
        maxWidth: '600px',
        padding: '20px',
        boxShadow: 'var(--apb-shadow-float)'
      }}>
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '16px'
        }}>
          <h3 id={titleId} style={{
            margin: 0,
            fontSize: '18px', 
            fontWeight: 600, 
            display: 'flex', 
            alignItems: 'center',
            color
          }}>
            <span style={{ marginRight: '8px', color }}>{icon}</span>
            {result.title
              ? resolveI18n(result.title, i18next.t.bind(i18next) as any)
              : <>{translate('workflow.result.title', 'Workflow result')}{': '}{resolveI18n(result.workflow, i18next.t.bind(i18next) as any)}</>}
          </h3>
          <button
            onClick={onClose}
            style={{
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
              color: 'var(--apb-muted)'
            }}
          >
            <X size={20} />
          </button>
        </div>
        
        <div style={{ 
          backgroundColor: bgColor, 
          padding: '12px', 
          borderRadius: 'var(--apb-radius)',
          marginBottom: '16px'
        }}>
          <p style={{ margin: 0, color }}>
            {result.message}
          </p>
        </div>
        
        {/* Key figures: what the run did, readable in one line. */}
        {result.stats && (
          <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', marginBottom: '16px', fontSize: '14px' }}>
            {typeof result.stats.iterations === 'number' && (
              <span><strong>{result.stats.iterations}</strong>{' '}
                {translate('workflow.result.iterations', 'row(s) processed')}</span>
            )}
            {typeof result.stats.changed === 'number' && (result.stats.changed > 0 || !result.stats.connectorWrites) && (
              <span><strong>{result.stats.changed}</strong>{' '}
                {translate('workflow.result.changed', 'record(s) changed')}</span>
            )}
            {typeof result.stats.connectorWrites === 'number' && result.stats.connectorWrites > 0 && (
              <span><strong>{result.stats.connectorWrites}</strong>{' '}
                {translate('workflow.result.connectorWrites', 'write(s) to connected systems')}</span>
            )}
            {typeof result.stats.failedSteps === 'number' && result.stats.failedSteps > 0 && (
              <span style={{ color: 'color-mix(in srgb, var(--cs-warn) 70%, var(--apb-heading))' }}><strong>{result.stats.failedSteps}</strong>{' '}
                {translate('workflow.result.failedSteps', 'step(s) failed')}</span>
            )}
          </div>
        )}

        {responseFields(result.response).length > 0 && (
          <dl data-testid="workflow-response" style={{ display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: '4px 12px',
                       margin: '0 0 16px', fontSize: '14px' }}>
            {responseFields(result.response).map(([key, value]) => (
              <React.Fragment key={key}>
                <dt style={{ color: 'var(--apb-muted)' }}>{key}</dt>
                <dd style={{ margin: 0, color: 'var(--apb-heading)', overflowWrap: 'anywhere' }}>{value}</dd>
              </React.Fragment>
            ))}
          </dl>
        )}

        {result.link && (
          <a href={appUrl(result.link.href)}
             onClick={(event) => { if (followInWindow(result.link!.config, result.link!.href, result.link!.label, event)) onClose(); }}
             style={{ display: 'inline-block', marginBottom: '16px', padding: '8px 14px', borderRadius: 'var(--apb-radius-sm)',
                      background: 'var(--apb-primary, #2f5ba8)', color: '#fff', textDecoration: 'none', fontSize: '14px' }}>
            {resolveI18n(result.link.label, i18next.t.bind(i18next) as any)}
          </a>
        )}

        {/* The full response only when something went wrong - for the user a finished request needs no JSON;
            before, it was the only thing the dialog showed. */}
        {result.data && !result.success && (
          <details style={{ marginBottom: '16px' }}>
            <summary style={{ fontSize: '14px', cursor: 'pointer', color: 'var(--apb-muted)' }}>
              {translate('workflow.result.details', 'Details')}
            </summary>
            <pre style={{ 
              color: 'var(--apb-heading)',
      backgroundColor: 'var(--apb-surface-sunken)',
              padding: '12px',
              borderRadius: 'var(--apb-radius)',
              overflow: 'auto',
              maxHeight: '200px',
              fontSize: '12px',
              marginTop: '8px'
            }}>
              {typeof result.data === 'string' ? result.data : JSON.stringify(result.data, null, 2)}
            </pre>
          </details>
        )}
        
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            onClick={onClose}
            style={{
              padding: '8px 16px',
              backgroundColor: 'var(--apb-surface-alt)',
              color: 'var(--apb-text)',
              border: '1px solid var(--apb-border)',
              borderRadius: 'var(--apb-radius-sm)',
              cursor: 'pointer',
              fontSize: '14px'
            }}
          >
            {translate('common.close', 'Close')}
          </button>
        </div>
      </div>
    </div>
  );
};

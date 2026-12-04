import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ExternalLink, AlertTriangle, RefreshCw } from 'lucide-react';
import { ComponentRenderProps } from '../registry';
import { resolveAll, resolveI18n } from '../../utils/textResolve';
import { safeUrl } from '../../utils/safeHtml';

/**
 * Embed or open an external application. The URL is built from a template with placeholders, e.g.
 * https://host/path?
 */

const DEFAULT_SANDBOX = 'allow-scripts allow-forms allow-popups allow-same-origin';

export const IframeComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const props = component.properties || {};

  const mode = (props.mode as string) || 'inline';
  const openTarget = (props.openTarget as string) || 'tab';
  const listenSource = (props.listenTo as string) || 'capiscoSelectedRow';
  const requireSelection = props.requireSelection === 'true';
  const useSandbox = props.sandbox !== 'false';

  const [row, setRow] = useState<any>(null);
  const [reloadKey, setReloadKey] = useState(0);

  // React to row selection: the URL usually depends on an id
  useEffect(() => {
    const read = () => setRow((window as any)[listenSource] ?? null);
    read();
    const onRowSelected = () => read();
    document.addEventListener('row-selected', onRowSelected);
    const interval = setInterval(read, 1000);
    return () => {
      document.removeEventListener('row-selected', onRowSelected);
      clearInterval(interval);
    };
  }, [listenSource]);

  const template = (props.url as string) || '';

  const url = useMemo(() => {
    if (!template) return '';
    const resolved = resolveAll(template, row).trim();
    // Unresolved placeholders produce broken URLs - better nothing then
    if (resolved.includes('${') || resolved.includes('{{')) return '';
    // A row value must not turn the frame into javascript: or data: content.
    return safeUrl(resolved) ?? '';
  }, [template, row]);

  /** If a placeholder value is missing the URL is incomplete - do not load. */
  const missingValues = useMemo(() => {
    if (!template) return [];
    const names = Array.from(template.matchAll(/\$\{([^}]+)\}/g)).map(m => String(m[1]).trim());
    if (names.length === 0) return [];
    const resolvedSingle = names.filter(n => {
      const single = resolveAll('${' + n + '}', row);
      return !single || single.trim() === '';
    });
    return resolvedSingle;
  }, [template, row]);

  const ready = !!url && missingValues.length === 0 && (!requireSelection || !!row);

  const open = useCallback(() => {
    if (!ready) return;
    if (openTarget === 'window') {
      const w = parseInt(String(props.windowWidth || '1200'), 10);
      const h = parseInt(String(props.windowHeight || '800'), 10);
      window.open(
        url,
        props.windowName ? String(props.windowName) : '_blank',
        `noopener,noreferrer,width=${Number.isNaN(w) ? 1200 : w},height=${Number.isNaN(h) ? 800 : h}`
      );
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }, [ready, url, openTarget, props.windowWidth, props.windowHeight, props.windowName]);

  const label = resolveI18n(props.buttonLabel as string, t) || t('widget.iframe.openExternal', { defaultValue: 'Open the external application' });
  const title = resolveI18n(component.content || '', t);
  const height = String(props.height || '100%');

  const button = (
    <button
      onClick={open}
      disabled={!ready}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: '6px 12px',
        fontSize: '14px',
        borderRadius: 'var(--apb-radius-sm)',
        border: '1px solid ' + (ready ? 'var(--cs-accent)' : 'var(--apb-border-field)'),
        background: ready ? 'var(--cs-accent)' : 'var(--apb-surface-alt)',
        color: ready ? 'var(--cs-on-accent, #fff)' : 'var(--apb-placeholder)',
        cursor: ready ? 'pointer' : 'not-allowed'
      }}
      title={ready ? url : t('widget.iframe.urlIncomplete', { defaultValue: 'The URL is not complete yet' })}
    >
      <ExternalLink size={14} /> {label}
    </button>
  );

  const hint = (text: string) => (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '10px 12px',
        background: 'var(--cs-warn-soft)',
        border: '1px solid var(--cs-warn)',
        borderRadius: 'var(--apb-radius-sm)',
        color: 'var(--cs-warn-ink)',
        fontSize: '12px'
      }}
    >
      <AlertTriangle size={14} /> {text}
    </div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: 8 }}>
      {(title || mode !== 'inline' || editMode) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {title && <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--apb-text, #4a5058)' }}>{title}</span>}
          {(mode === 'button' || mode === 'both') && button}
          {mode !== 'button' && ready && (
            <button
              onClick={() => setReloadKey(k => k + 1)}
              style={{
                color: 'var(--apb-text, #4a5058)',
                marginLeft: 'auto',
                border: '1px solid var(--apb-border, #e8e9ec)',
                background: 'var(--apb-surface, #ffffff)',
                borderRadius: 'var(--apb-radius-sm)',
                padding: '4px 6px',
                cursor: 'pointer'
              }}
              title={t('widget.iframe.reloadFrame', { defaultValue: 'Reload the frame' })}
            >
              <RefreshCw size={13} />
            </button>
          )}
        </div>
      )}

      {editMode &&
        !template &&
        hint(
          t('widget.iframe.noUrl', {
            defaultValue: 'No URL configured. For example: https://service/orders?id=${order_id}'
          })
        )}

      {!editMode &&
        !ready &&
        template !== '' &&
        hint(
          missingValues.length > 0
            ? t('widget.iframe.waitingFor', {
                defaultValue: 'Waiting for values for: {{fields}}',
                fields: missingValues.join(', ')
              })
            : t('widget.iframe.urlIncomplete', { defaultValue: 'The URL is not complete yet' })
        )}

      {mode !== 'button' &&
        (editMode ? (
          <div
            style={{
              flex: 1,
              minHeight: 80,
              border: '1px dashed var(--apb-border, #e8e9ec)',
              borderRadius: 'var(--apb-radius-sm)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--apb-muted)',
              fontSize: '12px',
              textAlign: 'center',
              padding: 8,
              wordBreak: 'break-all'
            }}
          >
            {template
              ? t('widget.iframe.frameOn', { defaultValue: 'Frame on: {{url}}', url: template })
              : t('widget.iframe.frameNoUrl', { defaultValue: 'Frame (set the URL in the properties)' })}
          </div>
        ) : ready ? (
          <iframe
            key={reloadKey}
            src={url}
            title={title || t('widget.iframe.embedded', { defaultValue: 'Embedded application' })}
            style={{
              color: 'var(--apb-text, #4a5058)',
              flex: 1,
              width: '100%',
              height,
              border: '1px solid var(--apb-border, #e8e9ec)',
              borderRadius: 'var(--apb-radius-sm)',
              background: 'var(--apb-surface, #ffffff)'
            }}
            sandbox={useSandbox ? (props.sandboxFlags as string) || DEFAULT_SANDBOX : undefined}
            referrerPolicy="no-referrer"
            loading="lazy"
          />
        ) : null)}

      {mode !== 'button' && !editMode && ready && (
        <div style={{ fontSize: '11px', color: 'var(--apb-muted, #656c7a)' }}>
          {t('props.iframe.blockedHint', { defaultValue: 'If nothing appears, the target application forbids embedding -' })}{' '}
          <button
            onClick={open}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--apb-primary, #2f5ba8)',
              cursor: 'pointer',
              padding: 0,
              fontSize: '11px',
              textDecoration: 'underline'
            }}
          >
            {t('widget.iframe.openInNewTab', { defaultValue: 'open in a new tab' })}
          </button>
        </div>
      )}
    </div>
  );
};

export default IframeComponent;

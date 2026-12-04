import React, { useCallback, useEffect, useState } from 'react';
import i18next from 'i18next';
import { X } from 'lucide-react';
import { ComponentRenderProps } from '../registry';
import { resolveAll, resolveAllHtml, resolveI18n } from '../../utils/textResolve';
import { sanitizeHtml } from '../../utils/safeHtml';

/**
 * Dialog opened via an event: document.dispatchEvent(new CustomEvent('appbuilder-open-modal', { detail: {
 * target: '<component.id>', data: { ... } } })) Without detail.target the dialog also reacts (broadcast).
 */

const asBool = (value: any, fallback: boolean): boolean => {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'boolean') return value;
  return String(value).toLowerCase() === 'true';
};

const asNumber = (value: any, fallback: number): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

export const ModalComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const t = i18next.t.bind(i18next) as any;
  const props = component.properties || {};

  const openOn = String(props.openOn || 'appbuilder-open-modal');
  const closeOn = String(props.closeOn || 'appbuilder-close-modal');

  const [open, setOpen] = useState(false);
  const [payload, setPayload] = useState<Record<string, any> | null>(null);

  useEffect(() => {
    if (editMode) return;

    const matchesTarget = (detail: any): boolean => {
      const target = detail?.target;
      if (target === undefined || target === null || target === '') return true;
      return String(target) === String(component.id);
    };

    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (!matchesTarget(detail)) return;
      setPayload(detail?.data && typeof detail.data === 'object' ? detail.data : null);
      setOpen(true);
    };

    const onClose = (event: Event) => {
      if (!matchesTarget((event as CustomEvent).detail)) return;
      setOpen(false);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener(openOn, onOpen as EventListener);
    document.addEventListener(closeOn, onClose as EventListener);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener(openOn, onOpen as EventListener);
      document.removeEventListener(closeOn, onClose as EventListener);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openOn, closeOn, component.id, editMode]);

  const close = useCallback(() => {
    setOpen(false);
    document.dispatchEvent(
      new CustomEvent('appbuilder-modal-closed', { detail: { componentId: component.id } })
    );
  }, [component.id]);

  const title = resolveAll(resolveI18n(props.title, t), payload);
  const bodyRaw = resolveAll(resolveI18n(component.content, t), payload);
  const closeLabel = resolveI18n(props.closeLabel, t) || t('widget.close', { defaultValue: 'Close' });
  const contentIsHtml = asBool(props.contentIsHtml, true);
  const width = asNumber(props.width, 480);

  const dialogBody = (
    <>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          paddingBottom: '10px',
          marginBottom: '12px',
          borderBottom: '1px solid var(--apb-border, #e8e9ec)'
        }}
      >
        <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 600, color: 'var(--apb-heading, #16181d)' }}>
          {title || 'Dialog'}
        </h3>
        <button
          type="button"
          onClick={editMode ? undefined : close}
          style={{ border: 'none', background: 'transparent', cursor: editMode ? 'default' : 'pointer', color: 'var(--apb-muted, #656c7a)' }}
        >
          <X size={16} />
        </button>
      </div>

      <div style={{ fontSize: '14px', color: 'var(--apb-text, #4a5058)' }}>
        {contentIsHtml ? (
          <div dangerouslySetInnerHTML={{ __html: sanitizeHtml(resolveAllHtml(resolveI18n(component.content, t), payload)) }} />
        ) : (
          <div style={{ whiteSpace: 'pre-wrap' }}>{bodyRaw}</div>
        )}
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '14px' }}>
        <button
          type="button"
          onClick={editMode ? undefined : close}
          style={{
            height: '30px',
            padding: '0 12px',
            backgroundColor: 'var(--apb-surface-alt, #f3f4f6)',
            color: 'var(--apb-text, #4a5058)',
            border: '1px solid var(--apb-border, #e8e9ec)',
            borderRadius: 'var(--apb-radius-sm)',
            cursor: editMode ? 'default' : 'pointer',
            fontSize: '12px',
            fontWeight: 500
          }}
        >
          {closeLabel}
        </button>
      </div>
    </>
  );

  // Editor: an embedded preview instead of an overlay, so the widget stays visible
  if (editMode) {
    return (
      <div style={{ width: '100%' }}>
        <div style={{ fontSize: '11px', color: 'var(--apb-muted, #656c7a)', marginBottom: '6px' }}>
          {t('widget.modal.editHint', {
          defaultValue: 'Modal (opens on "{{event}}", target = {{id}})',
          event: openOn,
          id: component.id
        })}
        </div>
        <div
          style={{
            border: '1px dashed var(--apb-border, #e8e9ec)',
            borderRadius: 'var(--apb-radius)',
            padding: '16px',
            backgroundColor: 'var(--apb-surface, #ffffff)',
            maxWidth: `${width}px`
          }}
        >
          {dialogBody}
        </div>
      </div>
    );
  }

  if (!open) return <></>;

  return (
    <div
      onClick={asBool(props.closeOnOverlay, true) ? close : undefined}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0,0,0,0.5)',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 1000
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: 'var(--apb-surface, #ffffff)',
          border: '1px solid var(--apb-border, #e8e9ec)',
          borderRadius: 'var(--apb-radius)',
          padding: '16px',
          width: `${width}px`,
          maxWidth: '92%',
          maxHeight: '85vh',
          overflowY: 'auto',
          boxShadow: 'var(--apb-shadow-float)'
        }}
      >
        {dialogBody}
      </div>
    </div>
  );
};

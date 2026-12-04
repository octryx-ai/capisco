import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusTrap } from '../../utils/useFocusTrap';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Check, Eye, Pencil, Braces } from 'lucide-react';
import { Container, ContainerComponent } from '../../types';
import { getComponentModule } from '../../modules/registry';
import { PropertiesPanel } from './PropertiesPanel';
import { WidgetBoundary } from '../canvas/WidgetBoundary';
import { BoundRender } from '../canvas/BoundRender';
import { BindingAssistantBar } from './BindingAssistantBar';
import { resolveI18n } from '../../utils/textResolve';

interface WidgetFocusModalProps {
  container: Container;
  component: ContainerComponent;
  layouts: any[];
  datasets: any[];
  dataSources: any[];
  onUpdateContainer: (containerId: string, updates: Partial<Container>) => void;
  onUpdateComponent: (componentId: string, containerId: string, updates: Partial<ContainerComponent>) => void;
  onClose: () => void;
}

/*
 * Grafana-style Widget Focus Editor (hybrid inspector + focus mode):
 * - Left: live interactive preview of the focused widget in isolation + Live Binding Assistant
 * - Center: drag-resizable split handle (30% - 75%) for AG Grid / Chart / Form tuning
 * - Right: spacious segmented Inspector without 300px wrapping
 */
export const WidgetFocusModal: React.FC<WidgetFocusModalProps> = ({
  container,
  component,
  layouts,
  datasets,
  dataSources,
  onUpdateContainer,
  onUpdateComponent,
  onClose
}) => {
  const { t } = useTranslation();
  const overlayRef = useRef<HTMLDivElement>(null);
  useFocusTrap(overlayRef, true);
  const [interactive, setInteractive] = useState(true);
  const [showBindings, setShowBindings] = useState(true);
  const [splitPercent, setSplitPercent] = useState(52);
  const [resizing, setResizing] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      const active = document.activeElement;
      if (active && active.closest('[role="dialog"]') && !active.closest('.ab-focus-overlay')) return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const onMove = useCallback((event: MouseEvent) => {
    const pct = Math.round((event.clientX / Math.max(1, window.innerWidth)) * 100);
    setSplitPercent(Math.min(74, Math.max(30, pct)));
  }, []);

  const onUp = useCallback(() => setResizing(false), []);

  useEffect(() => {
    if (!resizing) return undefined;
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [resizing, onMove, onUp]);

  const moduleDef = getComponentModule(component.type);
  const compProps: any = component.properties || (component as any).props || {};
  const rawTitle =
    (typeof compProps.title === 'string' && compProps.title.trim()) ||
    (typeof compProps.label === 'string' && compProps.label.trim()) ||
    '';
  const widgetTitle =
    (rawTitle ? resolveI18n(rawTitle, t) : '') ||
    t(`palette.type.${component.type}`, { defaultValue: moduleDef?.label || component.type });
  const rawContainerTitle = container.disclosureTitle || (container as any).title || '';
  const containerTitle =
    (rawContainerTitle ? resolveI18n(rawContainerTitle, t) : '') || container.layoutType || 'container';

  return createPortal(
    <div
      ref={overlayRef}
      tabIndex={-1}
      className="ab-focus-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={t('editor.focusEditorTitle', { defaultValue: 'Widget Focus Editor: {{name}}', name: widgetTitle })}
      style={{ cursor: resizing ? 'col-resize' : undefined }}
    >
      <header className="ab-focus-header">
        <div className="ab-focus-title-group">
          <span className="ab-focus-badge">{component.type}</span>
          <strong style={{ fontSize: '14px', color: 'var(--apb-heading)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {widgetTitle}
          </strong>
          <span className="ab-focus-id">#{component.id}</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className="ab-btn"
            data-active={showBindings || undefined}
            onClick={() => setShowBindings((v) => !v)}
            title={t('editor.toggleBindings', { defaultValue: 'Toggle Live Binding Assistant' })}
          >
            <Braces size={13} />
            <span>{t('editor.bindings', { defaultValue: 'Bindings' })}</span>
          </button>

          <div className="ab-seg" role="group" aria-label={t('editor.previewMode', { defaultValue: 'Preview mode' })}>
            <button
              type="button"
              className="ab-seg-btn"
              data-active={interactive || undefined}
              onClick={() => setInteractive(true)}
            >
              <Eye size={13} />
              <span>{t('editor.livePreview', { defaultValue: 'Live preview' })}</span>
            </button>
            <button
              type="button"
              className="ab-seg-btn"
              data-active={!interactive || undefined}
              onClick={() => setInteractive(false)}
            >
              <Pencil size={13} />
              <span>{t('editor.editPreview', { defaultValue: 'Edit frame' })}</span>
            </button>
          </div>

          <button type="button" className="ab-btn ab-btn-primary" onClick={onClose}>
            <Check size={14} />
            <span>{t('common.done', { defaultValue: 'Done' })}</span>
            <kbd className="cs-kbd" style={{ color: '#ffffff', borderColor: 'rgba(255,255,255,0.35)' }}>Esc</kbd>
          </button>
        </div>
      </header>

      <div
        className="ab-focus-body"
        style={{ gridTemplateColumns: `minmax(320px, ${splitPercent}%) 5px minmax(360px, 1fr)` }}
      >
        <section className="ab-focus-preview-pane">
          <div className="ab-focus-pane-bar">
            <span>{t('editor.widgetPreview', { defaultValue: 'Widget Preview' })}</span>
            <span style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontWeight: 500 }}>
              {containerTitle}
            </span>
          </div>
          <div className="ab-focus-preview-stage">
            <div className="ab-focus-preview-card">
              {moduleDef ? (
                <WidgetBoundary tileType={component.type}>
                  <BoundRender
                    module={moduleDef}
                    rprops={{
                      component,
                      editMode: !interactive,
                      containerId: container.id,
                      onClick: () => {},
                      onOpenSettings: () => {}
                    }}
                  />
                </WidgetBoundary>
              ) : (
                <div style={{ padding: 24, textAlign: 'center', color: 'var(--apb-muted)', fontSize: '12px' }}>
                  {t('editor.unknownWidget', { defaultValue: 'Preview unavailable for widget type "{{type}}".', type: component.type })}
                </div>
              )}
            </div>
          </div>
          {showBindings && <BindingAssistantBar />}
        </section>

        <div
          className="ab-focus-splitter"
          data-active={resizing || undefined}
          role="separator"
          aria-orientation="vertical"
          aria-label={t('editor.resizeSplit', { defaultValue: 'Resize preview and inspector split' })}
          onMouseDown={(e) => {
            e.preventDefault();
            setResizing(true);
          }}
        />

        <section className="ab-focus-config-pane">
          <PropertiesPanel
            selectedContainer={container}
            selectedComponent={{ component, containerId: container.id }}
            selectedComponentsList={[{ component, containerId: container.id }]}
            layouts={layouts}
            datasets={datasets}
            dataSources={dataSources}
            onUpdateContainer={onUpdateContainer}
            onUpdateComponent={onUpdateComponent}
            onMinimize={onClose}
          />
        </section>
      </div>
    </div>,
    document.body
  );
};

export default WidgetFocusModal;

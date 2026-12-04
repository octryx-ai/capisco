import React, { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Puzzle } from 'lucide-react';
import WorkflowService from '../../../services/WorkflowService';
import { useAuth } from '../../../context/AuthContext';
import { showNotification } from '../../utils/notification';
import { ComponentRenderProps, ComponentPropertiesProps, ComponentModule } from '../registry';

export interface CustomWidgetDefinition {
  id: number;
  name: string;
  label: string;
  description?: string;
  icon?: string;
  category?: string;
  code?: string;
  propertiesSchema?: string;
  enabled?: boolean;
}

export interface CustomWidgetField {
  key: string;
  label?: string;
  type?: 'text' | 'number' | 'boolean' | 'select' | 'textarea';
  options?: string[];
  defaultValue?: any;
}

export const parseWidgetFields = (schema?: string): CustomWidgetField[] => {
  try {
    const parsed = JSON.parse(schema || '[]');
    return Array.isArray(parsed) ? parsed.filter((f: any) => f && f.key) : [];
  } catch (e) {
    return [];
  }
};

/**
 * Bridge script that runs in the iframe before the customer code. Provides `Widget`:
 *   Widget.props                       - configured properties
 *   Widget.onProps(cb)                 - changes to the properties
 *   Widget.runWorkflow(name, payload)  - runs a workflow (Promise)
 *   Widget.notify(message, type)       - toast in the host
 *   Widget.setHeight(px)               - set the widget's height
 */
const BRIDGE_SCRIPT = `
<script>
(function(){
  var seq = 0; var pending = {}; var propsCbs = [];
  window.Widget = {
    props: {},
    onProps: function(cb){ propsCbs.push(cb); if (Object.keys(Widget.props).length) cb(Widget.props); },
    runWorkflow: function(name, payload){
      return new Promise(function(resolve, reject){
        var id = 'wf' + (++seq);
        pending[id] = { resolve: resolve, reject: reject };
        parent.postMessage({ __cw: true, type: 'run-workflow', requestId: id, name: name, payload: payload || {} }, '*');
      });
    },
    notify: function(message, type){ parent.postMessage({ __cw: true, type: 'notify', message: message, level: type || 'info' }, '*'); },
    setHeight: function(px){ parent.postMessage({ __cw: true, type: 'set-height', height: px }, '*'); }
  };
  window.addEventListener('message', function(event){
    var data = event.data || {};
    if (!data.__cw) return;
    if (data.type === 'props') {
      Widget.props = data.props || {};
      propsCbs.forEach(function(cb){ try { cb(Widget.props); } catch(e) { console.error(e); } });
    } else if (data.type === 'workflow-result' && pending[data.requestId]) {
      var p = pending[data.requestId]; delete pending[data.requestId];
      data.error ? p.reject(new Error(data.error)) : p.resolve(data.result);
    }
  });
  parent.postMessage({ __cw: true, type: 'widget-ready' }, '*');
})();
</script>
`;

/** Sandboxed renderer for a customer-defined widget. */
export const CustomWidgetRenderer: React.FC<ComponentRenderProps & { widget: CustomWidgetDefinition }> = ({ component, editMode, onClick, widget }) => {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders, user } = useAuth() as any;
  const frameRef = useRef<HTMLIFrameElement | null>(null);

  const config = useMemo(() => {
    const fields = parseWidgetFields(widget.propertiesSchema);
    const values: Record<string, any> = {};
    fields.forEach(field => {
      values[field.key] = component.properties?.config?.[field.key] ?? field.defaultValue ?? '';
    });
    return values;
  }, [component.properties?.config, widget.propertiesSchema]);

  const srcDoc = useMemo(
    () =>
      `<!DOCTYPE html><html><head><meta charset="utf-8">${BRIDGE_SCRIPT}</head><body style="margin:0;font-family:system-ui,sans-serif;">${widget.code || ''}</body></html>`,
    [widget.code]
  );

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;

    const postProps = () => {
      frame.contentWindow?.postMessage({ __cw: true, type: 'props', props: config }, '*');
    };

    const onMessage = async (event: MessageEvent) => {
      if (event.source !== frame.contentWindow) return;
      const data = event.data || {};
      if (!data.__cw) return;
      if (data.type === 'widget-ready') {
        postProps();
      } else if (data.type === 'set-height' && typeof data.height === 'number') {
        frame.style.height = `${Math.max(40, Math.min(2000, data.height))}px`;
      } else if (data.type === 'notify') {
        showNotification(String(data.message ?? ''), data.level === 'error' ? 'error' : data.level === 'success' ? 'success' : 'info');
      } else if (data.type === 'run-workflow') {
        try {
          const service = new WorkflowService(getBackendUrl, getApiHeaders);
          const result = await service.executeWorkflow(String(data.name), data.payload || {}, {
            includeUserContext: true,
            user
          });
          frame.contentWindow?.postMessage(
            {
              __cw: true,
              type: 'workflow-result',
              requestId: data.requestId,
              result
            },
            '*'
          );
        } catch (error: any) {
          frame.contentWindow?.postMessage(
            {
              __cw: true,
              type: 'workflow-result',
              requestId: data.requestId,
              error: error?.message || t('widget.workflowFailed', { defaultValue: 'The workflow could not be run.' })
            },
            '*'
          );
        }
      }
    };

    window.addEventListener('message', onMessage);
    postProps();
    return () => window.removeEventListener('message', onMessage);
  }, [config, getBackendUrl, getApiHeaders, user]);

  return (
    <div onClick={editMode ? onClick : undefined} style={{ position: 'relative', cursor: editMode ? 'pointer' : 'default' }}>
      {editMode && (
        <div
          style={{
            position: 'absolute',
            top: 4,
            right: 4,
            zIndex: 2,
            fontSize: '11px',
            backgroundColor: 'var(--cs-accent-soft)',
            color: 'var(--apb-heading)',
            borderRadius: 'var(--apb-radius-sm)',
            padding: '1px 6px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '3px'
          }}
        >
          <Puzzle size={10} /> {widget.label}
        </div>
      )}
      <iframe
        ref={frameRef}
        title={`custom-widget-${widget.name}-${component.id}`}
        sandbox="allow-scripts allow-forms"
        srcDoc={srcDoc}
        style={{
          width: '100%',
          minHeight: '120px',
          border: '1px solid var(--apb-border, #e8e9ec)',
          borderRadius: 'var(--apb-radius)',
          backgroundColor: 'var(--apb-surface, #ffffff)',
          pointerEvents: editMode ? 'none' : 'auto'
        }}
      />
    </div>
  );
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '6px 8px',
  fontSize: '12px',
  border: '1px solid var(--apb-border, #e8e9ec)',
  borderRadius: 'var(--apb-radius-sm)'
};

/** Schema-driven properties panel for custom widgets. */
const CustomWidgetProperties: React.FC<ComponentPropertiesProps & { widget: CustomWidgetDefinition }> = ({
  component,
  containerId,
  onUpdateComponent,
  widget
}) => {
  const { t } = useTranslation();
  const fields = parseWidgetFields(widget.propertiesSchema);
  const config = component.properties?.config || {};
  const setValue = (key: string, value: any) => {
    onUpdateComponent(component.id, containerId, {
      properties: { ...component.properties, config: { ...config, [key]: value } }
    });
  };

  if (fields.length === 0) {
    return (
      <div style={{ fontSize: '12px', color: 'var(--apb-muted, #656c7a)' }}>
        {t('widget.custom.noProperties', { defaultValue: 'This widget has no configurable properties.' })}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      {fields.map(field => {
        const value = config[field.key] ?? field.defaultValue ?? '';
        const label = (
          <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: 'var(--apb-text, #4a5058)', marginBottom: '3px' }}>
            {field.label || field.key}
          </label>
        );
        switch (field.type) {
          case 'boolean':
            return (
              <label key={field.key} style={{ fontSize: '12px', color: 'var(--apb-text, #4a5058)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <input type="checkbox" checked={Boolean(value)} onChange={e => setValue(field.key, e.target.checked)} />
                {field.label || field.key}
              </label>
            );
          case 'number':
            return (
              <div key={field.key}>
                {label}
                <input
                  type="number"
                  style={inputStyle}
                  value={value}
                  onChange={e => setValue(field.key, e.target.value === '' ? '' : Number(e.target.value))}
                />
              </div>
            );
          case 'select':
            return (
              <div key={field.key}>
                {label}
                <select style={inputStyle} value={value} onChange={e => setValue(field.key, e.target.value)}>
                  <option value="">{t('widget.pleaseChoose', { defaultValue: 'Please choose...' })}</option>
                  {(field.options || []).map(option => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </div>
            );
          case 'textarea':
            return (
              <div key={field.key}>
                {label}
                <textarea style={{ ...inputStyle, minHeight: '60px' }} value={value} onChange={e => setValue(field.key, e.target.value)} />
              </div>
            );
          default:
            return (
              <div key={field.key}>
                {label}
                <input type="text" style={inputStyle} value={value} onChange={e => setValue(field.key, e.target.value)} />
              </div>
            );
        }
      })}
    </div>
  );
};

/** Builds a registrable ComponentModule from a widget definition. */
export const buildCustomWidgetModule = (widget: CustomWidgetDefinition): ComponentModule => {
  const fields = parseWidgetFields(widget.propertiesSchema);
  const defaults: Record<string, any> = {};
  fields.forEach(field => {
    if (field.defaultValue !== undefined) defaults[field.key] = field.defaultValue;
  });
  return {
    type: `custom:${widget.name}`,
    icon: React.createElement(Puzzle, { size: 20 }),
    label: widget.label,
    category: widget.category || 'Custom Widgets',
    render: props => React.createElement(CustomWidgetRenderer, { ...props, widget }),
    renderProperties: props => React.createElement(CustomWidgetProperties, { ...props, widget }),
    createNew: () => ({
      id: `custom-${widget.name}-${Date.now()}`,
      type: `custom:${widget.name}`,
      content: widget.label,
      properties: { config: defaults }
    })
  };
};

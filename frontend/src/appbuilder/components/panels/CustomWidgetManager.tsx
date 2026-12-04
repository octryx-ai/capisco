import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Puzzle, Plus, Trash2, X, Save } from 'lucide-react';
import { customWidgetApi, loadCustomWidgets } from '../../modules/customwidget/loadCustomWidgets';
import { CustomWidgetDefinition } from '../../modules/customwidget/CustomWidgetRuntime';
import { showNotification } from '../../utils/notification';

const SAMPLE_CODE = `<div id="app" style="padding:16px;">
  <h3 id="title" style="margin:0 0 8px;">...</h3>
  <button id="btn" style="padding:6px 12px;">Start workflow</button>
  <pre id="out" style="font-size:11px;color:#555;"></pre>
</div>
<script>
Widget.onProps(function(props) {
  document.getElementById('title').textContent = props.title || 'My widget';
});
document.getElementById('btn').onclick = function() {
  Widget.runWorkflow(Widget.props.workflowName, { source: 'custom-widget' })
    .then(function(result) {
      document.getElementById('out').textContent = JSON.stringify(result, null, 2);
      Widget.notify(t('customWidget.workflowRun', { defaultValue: 'Workflow run' }), 'success');
    })
    .catch(function(err) { Widget.notify(err.message, 'error'); });
};
Widget.setHeight(220);
</script>`;

// Starting point the author edits, not chrome the platform renders: these
// labels end up inside the widget definition the author saves, so they are a
// plain English sample rather than something translated at insert time - a
// translated sample would bake whatever language was active into their widget.
const SAMPLE_SCHEMA = JSON.stringify(
  [
    { key: 'title', label: 'Title', type: 'text', defaultValue: 'My widget' },
    { key: 'workflowName', label: 'Workflow name', type: 'text', defaultValue: '' }
  ],
  null,
  2
);

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '6px 8px',
  fontSize: '12px',
  border: '1px solid var(--apb-border-field, #c9ced6)',
  borderRadius: 'var(--apb-radius-sm)',
  background: 'var(--apb-surface)',
  color: 'var(--apb-text)'
};

const emptyForm: Partial<CustomWidgetDefinition> = {
  name: '',
  label: '',
  description: '',
  category: 'Custom Widgets',
  code: SAMPLE_CODE,
  propertiesSchema: SAMPLE_SCHEMA,
  enabled: true
};

/**
 * Management of the customer-defined widgets: list, editor (code + properties
 * schema); saving immediately re-registers the widget in the palette.
 */
export const CustomWidgetManager: React.FC<{ onClose?: () => void; inline?: boolean }> = ({ onClose, inline = false }) => {
  const { t } = useTranslation();
  const [widgets, setWidgets] = useState<CustomWidgetDefinition[]>([]);
  const [form, setForm] = useState<Partial<CustomWidgetDefinition> | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<CustomWidgetDefinition | null>(null);

  const load = async () => {
    try {
      setWidgets(await customWidgetApi.getAll());
    } catch (error) {
      showNotification(t('widgets.loadFailed', { defaultValue: 'Widgets could not be loaded (ADMIN required)' }), 'error');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const save = async () => {
    if (!form?.name || !form?.label) {
      showNotification(t('widgets.nameLabelRequired', { defaultValue: 'Name and label are required' }), 'error');
      return;
    }
    try {
      JSON.parse(form.propertiesSchema || '[]');
    } catch (e) {
      showNotification(t('widgets.schemaInvalid', { defaultValue: 'The properties schema must be valid JSON' }), 'error');
      return;
    }
    try {
      if (form.id) {
        await customWidgetApi.update(form.id, form);
      } else {
        await customWidgetApi.create(form);
      }
      showNotification(t('widgets.saved', { defaultValue: 'Widget saved' }), 'success');
      setForm(null);
      await load();
      await loadCustomWidgets(); // refresh the palette right away
    } catch (error: any) {
      showNotification(error?.response?.data?.error || t('widgets.saveFailed', { defaultValue: 'Saving failed' }), 'error');
    }
  };

  const remove = async (widget: CustomWidgetDefinition) => {
    try {
      await customWidgetApi.remove(widget.id);
      showNotification(t('widgets.deleted', { defaultValue: 'Widget deleted' }), 'success');
      load();
    } catch (error) {
      showNotification(t('widgets.deleteFailed', { defaultValue: 'Deleting failed' }), 'error');
    } finally {
      setConfirmDelete(null);
    }
  };

  const content = (
    <div
      style={
        inline
          ? {
              backgroundColor: 'var(--apb-surface)',
              color: 'var(--apb-text)',
              borderRadius: 'var(--apb-radius)',
              border: '1px solid var(--apb-border)',
              padding: '18px'
            }
          : {
              backgroundColor: 'var(--apb-surface)',
              color: 'var(--apb-text)',
              borderRadius: 'var(--apb-radius)',
              width: 'min(860px, 94vw)',
              maxHeight: '90vh',
              overflow: 'auto',
              padding: '18px'
            }
      }
    >
      <div style={{ display: 'flex', justifyContent: inline ? 'flex-end' : 'space-between', alignItems: 'center', marginBottom: '12px' }}>
        {!inline && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600, color: 'var(--apb-heading, #16181d)' }}>
            <Puzzle size={18} /> {t('widgets.title', { defaultValue: 'Custom widgets' })}
          </div>
        )}
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            onClick={() => setForm({ ...emptyForm })}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '6px 12px',
              fontSize: '12px',
              fontWeight: 500,
              background: 'var(--cs-accent)',
              color: 'var(--cs-on-accent, #fff)',
              border: 'none',
              borderRadius: 'var(--apb-radius-sm)',
              cursor: 'pointer'
            }}
          >
            <Plus size={14} /> {t('widgets.newWidget', { defaultValue: 'New widget' })}
          </button>
          {onClose && (
            <button onClick={onClose} style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'var(--apb-muted, #656c7a)' }}>
              <X size={18} />
            </button>
          )}
        </div>
      </div>

      {!form && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {widgets.length === 0 && (
            <div style={{ fontSize: '12px', color: 'var(--apb-muted, #656c7a)', padding: '16px', textAlign: 'center' }}>
              {t('widgets.empty', { defaultValue: 'No custom widgets yet. Start with "New widget" – a sample with a workflow call is prefilled.' })}
            </div>
          )}
          {widgets.map(widget => (
            <div
              key={widget.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                border: '1px solid var(--apb-border, #e8e9ec)',
                borderRadius: 'var(--apb-radius)',
                padding: '8px 10px'
              }}
            >
              <Puzzle size={14} style={{ color: 'var(--apb-muted)' }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--apb-heading, #16181d)' }}>
                  {widget.label} <span style={{ color: 'var(--apb-muted, #656c7a)', fontWeight: 400 }}>({widget.name})</span>
                  {!widget.enabled && (
                    <span style={{ marginLeft: 6, fontSize: '11px', color: 'var(--cs-danger)' }}>
                      {t('customWidget.disabled', { defaultValue: 'disabled' })}
                    </span>
                  )}
                </div>
                {widget.description && <div style={{ fontSize: '11px', color: 'var(--apb-muted, #656c7a)' }}>{widget.description}</div>}
              </div>
              <button
                onClick={() => setForm({ ...widget })}
                style={{
                  color: 'var(--apb-text, #4a5058)',
                  padding: '4px 10px',
                  fontSize: '12px',
                  border: '1px solid var(--apb-border, #e8e9ec)',
                  borderRadius: 'var(--apb-radius-sm)',
                  background: 'var(--apb-surface, #ffffff)',
                  cursor: 'pointer'
                }}
              >
                {t('common.edit', { defaultValue: 'Edit' })}
              </button>
              <button
                onClick={() => setConfirmDelete(widget)}
                style={{
                  padding: '4px 8px',
                  border: '1px solid color-mix(in srgb, var(--cs-danger) 40%, var(--apb-surface))',
                  borderRadius: 'var(--apb-radius-sm)',
                  background: 'var(--apb-surface, #ffffff)',
                  color: 'var(--cs-danger)',
                  cursor: 'pointer'
                }}
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>
      )}

      {form && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
            <div>
              <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--apb-text, #4a5058)' }}>
                {t('widgets.technicalName', { defaultValue: 'Technical name *' })}
              </label>
              <input
                type="text"
                style={inputStyle}
                value={form.name || ''}
                disabled={Boolean(form.id)}
                onChange={e => setForm({ ...form, name: e.target.value.replace(/[^a-zA-Z0-9-_]/g, '') })}
              />
            </div>
            <div>
              <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--apb-text, #4a5058)' }}>{t('widgets.label', { defaultValue: 'Label *' })}</label>
              <input type="text" style={inputStyle} value={form.label || ''} onChange={e => setForm({ ...form, label: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--apb-text, #4a5058)' }}>
                {t('widgets.category', { defaultValue: 'Category' })}
              </label>
              <input type="text" style={inputStyle} value={form.category || 'Custom'} onChange={e => setForm({ ...form, category: e.target.value })} />
            </div>
          </div>
          <div>
            <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--apb-text, #4a5058)' }}>
              {t('widgets.description', { defaultValue: 'Description' })}
            </label>
            <input type="text" style={inputStyle} value={form.description || ''} onChange={e => setForm({ ...form, description: e.target.value })} />
          </div>
          <div
            style={{
              fontSize: '11px',
              color: 'var(--apb-text)',
              backgroundColor: 'var(--cs-accent-soft)',
              border: '1px solid color-mix(in srgb, var(--cs-accent) 35%, var(--apb-surface))',
              borderRadius: 'var(--apb-radius-sm)',
              padding: '8px 10px'
            }}
          >
            {t('editor.bridgeApiDocs', { defaultValue: 'Full documentation of the bridge API with an example:' })} <code>WIDGET_SDK.md</code>{' '}
            {t('editor.bridgeApiDocsWhere', { defaultValue: 'in the frontend repository. In short:' })} <code>Widget.props</code> ·{' '}
            <code>Widget.onProps(cb)</code> · <code>Widget.runWorkflow(name, payload) → Promise</code> · <code>Widget.notify(msg, type)</code> ·{' '}
            <code>Widget.setHeight(px)</code>
          </div>
          <div>
            <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--apb-text, #4a5058)' }}>
              {t('editor.customWidgetCode', {
                defaultValue: 'Code (HTML/CSS/JS - bridge API: Widget.props, Widget.onProps, Widget.runWorkflow, Widget.notify, Widget.setHeight)'
              })}
            </label>
            <textarea
              style={{ ...inputStyle, minHeight: '220px', fontFamily: 'monospace' }}
              value={form.code || ''}
              onChange={e => setForm({ ...form, code: e.target.value })}
            />
          </div>
          <div>
            <label style={{ fontSize: '11px', fontWeight: 600, color: 'var(--apb-text, #4a5058)' }}>
              {t('editor.customWidgetSchema', {
                defaultValue: 'Properties schema (JSON array: key, label, type: text|number|boolean|select|textarea, options, defaultValue)'
              })}
            </label>
            <textarea
              style={{ ...inputStyle, minHeight: '100px', fontFamily: 'monospace' }}
              value={form.propertiesSchema || ''}
              onChange={e => setForm({ ...form, propertiesSchema: e.target.value })}
            />
          </div>
          <label style={{ fontSize: '12px', color: 'var(--apb-text, #4a5058)', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <input type="checkbox" checked={form.enabled !== false} onChange={e => setForm({ ...form, enabled: e.target.checked })} />
            {t('widgets.enabledLabel', { defaultValue: 'Active (visible in the palette)' })}
          </label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button
              onClick={() => setForm(null)}
              style={{
                color: 'var(--apb-text, #4a5058)',
                padding: '6px 12px',
                fontSize: '12px',
                border: '1px solid var(--apb-border, #e8e9ec)',
                borderRadius: 'var(--apb-radius-sm)',
                background: 'var(--apb-surface, #ffffff)',
                cursor: 'pointer'
              }}
            >
              {t('common.cancel', { defaultValue: 'Cancel' })}
            </button>
            <button
              onClick={save}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '6px 14px',
                fontSize: '12px',
                background: 'var(--cs-accent)',
                color: 'var(--cs-on-accent, #fff)',
                border: 'none',
                borderRadius: 'var(--apb-radius-sm)',
                cursor: 'pointer'
              }}
            >
              <Save size={13} /> {t('common.save', { defaultValue: 'Save' })}
            </button>
          </div>
        </div>
      )}

      {confirmDelete && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.3)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1100
          }}
        >
          <div
            style={{
              color: 'var(--apb-text, #4a5058)',
              backgroundColor: 'var(--apb-surface, #ffffff)',
              borderRadius: 'var(--apb-radius)',
              padding: '20px',
              width: 'min(400px, 90vw)'
            }}
          >
            <div style={{ fontWeight: 600, marginBottom: 8 }}>{t('widgets.deleteTitle', { defaultValue: 'Delete widget' })}</div>
            <div style={{ fontSize: '14px', color: 'var(--apb-text, #4a5058)', marginBottom: 16 }}>
              {t('widgets.deleteText', { defaultValue: 'Delete "{{name}}"? Pages using it will show an empty placeholder.', name: confirmDelete.label })}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                onClick={() => setConfirmDelete(null)}
                style={{
                  color: 'var(--apb-text, #4a5058)',
                  padding: '6px 12px',
                  fontSize: '12px',
                  border: '1px solid var(--apb-border, #e8e9ec)',
                  borderRadius: 'var(--apb-radius-sm)',
                  background: 'var(--apb-surface, #ffffff)',
                  cursor: 'pointer'
                }}
              >
                {t('common.cancel', { defaultValue: 'Cancel' })}
              </button>
              <button
                onClick={() => remove(confirmDelete)}
                style={{
                  padding: '6px 12px',
                  fontSize: '12px',
                  border: 'none',
                  borderRadius: 'var(--apb-radius-sm)',
                  background: 'var(--cs-danger)',
                  color: 'var(--cs-on-danger, #fff)',
                  cursor: 'pointer'
                }}
              >
                {t('common.delete', { defaultValue: 'Delete' })}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (inline) return content;
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0,0,0,0.4)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000
      }}
    >
      {content}
    </div>
  );
};

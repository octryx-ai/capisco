/**
 * EventEditor: events trigger workflows, configured per event as a workflow choice plus an optional payload.
 * New handlers are always runWorkflow; old handlers of other action types stay editable.
 */

import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ToggleField } from '../props';
import { Plus, Trash2, ChevronDown, ChevronRight, Workflow as WorkflowIcon } from 'lucide-react';
import type { ContainerComponent } from '../../types';
import type { EventHandler } from '../../events/types';
import { COMMON_EVENTS } from '../../events/types';
import type { ComponentModule } from '../../modules/registry';
import { BindingInput } from '../common/BindingInput';
import { getBackendUrl, getAuthHeaders } from '../../utils/backend';
import { inputStyle, labelStyle } from '../props/legacyStyles';

interface EventEditorProps {
  component: ContainerComponent;
  module: ComponentModule;
  onUpdateEvents: (events: Record<string, EventHandler[]>) => void;
  /** Inside the panel's "Events" section the section header is the title. */
  hideTitle?: boolean;
}

// Load the workflows once per editor session
let cachedWorkflows: string[] | null = null;
let workflowsPromise: Promise<string[]> | null = null;
const loadWorkflows = (): Promise<string[]> => {
  if (cachedWorkflows) return Promise.resolve(cachedWorkflows);
  if (workflowsPromise) return workflowsPromise;
  workflowsPromise = fetch(`${getBackendUrl()}/api/workflows`, { headers: getAuthHeaders(), credentials: 'include' })
    .then(r => (r.ok ? r.json() : []))
    .then((list: any[]) => {
      cachedWorkflows = (Array.isArray(list) ? list : [])
        .map(w => w?.name)
        .filter(Boolean)
        .sort((a: string, b: string) => a.localeCompare(b));
      workflowsPromise = null;
      return cachedWorkflows;
    })
    .catch(() => {
      workflowsPromise = null;
      return [];
    });
  return workflowsPromise;
};

export const EventEditor: React.FC<EventEditorProps> = ({ component, module, onUpdateEvents, hideTitle = false }) => {
  const { t } = useTranslation();
  const [expandedEvents, setExpandedEvents] = useState<Set<string>>(new Set());
  const [workflows, setWorkflows] = useState<string[]>(cachedWorkflows || []);
  const [payloadOpen, setPayloadOpen] = useState<Set<string>>(new Set());

  const events = component.events || {};

  useEffect(() => {
    if (!cachedWorkflows) loadWorkflows().then(setWorkflows);
  }, []);

  const getAvailableEvents = () => module.availableEvents || COMMON_EVENTS;

  const toggleEventExpanded = (eventName: string) => {
    const next = new Set(expandedEvents);
    next.has(eventName) ? next.delete(eventName) : next.add(eventName);
    setExpandedEvents(next);
  };

  const togglePayload = (handlerId: string) => {
    const next = new Set(payloadOpen);
    next.has(handlerId) ? next.delete(handlerId) : next.add(handlerId);
    setPayloadOpen(next);
  };

  const addEventHandler = (eventName: string) => {
    const newHandler: EventHandler = {
      id: `handler-${Date.now()}`,
      eventName,
      actionType: 'runWorkflow',
      config: { workflowName: '' },
      enabled: true
    };
    onUpdateEvents({
      ...events,
      [eventName]: [...(events[eventName] || []), newHandler]
    });
    setExpandedEvents(new Set([...expandedEvents, eventName]));
  };

  const removeEventHandler = (eventName: string, handlerId: string) => {
    const handlers = (events[eventName] || []).filter(h => h.id !== handlerId);
    const updated = { ...events };
    if (handlers.length === 0) delete updated[eventName];
    else updated[eventName] = handlers;
    onUpdateEvents(updated);
  };

  const updateEventHandler = (eventName: string, handlerId: string, updates: Partial<EventHandler>) => {
    onUpdateEvents({
      ...events,
      [eventName]: (events[eventName] || []).map(h => (h.id === handlerId ? { ...h, ...updates } : h))
    });
  };

  const availableEvents = getAvailableEvents();

  return (
    <div style={hideTitle ? undefined : { marginTop: '16px' }}>
      {!hideTitle && <h4 style={{ marginBottom: '4px', fontSize: '14px', fontWeight: 600 }}>{t('editor.events', { defaultValue: 'Events' })}</h4>}
      <div style={{ fontSize: '11px', color: 'var(--apb-muted, #656c7a)', marginBottom: '12px' }}>
        {t('editor.eventsHelp', { defaultValue: 'Events trigger workflows. Business logic lives in workflows (Development → Workflows).' })}
      </div>

      {availableEvents.map(eventDef => {
        const eventName = eventDef.name;
        const handlers = events[eventName] || [];
        const isExpanded = expandedEvents.has(eventName);
        const hasHandlers = handlers.length > 0;

        return (
          <div
            key={eventName}
            style={{
              marginBottom: '8px',
              border: '1px solid var(--apb-border, #e8e9ec)',
              borderRadius: 'var(--apb-radius)',
              overflow: 'hidden'
            }}
          >
            {/* Event Header */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 12px',
                backgroundColor: hasHandlers ? 'var(--apb-surface-sunken, #f9fafb)' : 'var(--apb-surface, #ffffff)',
                color: 'var(--apb-text, #4a5058)',
                cursor: 'pointer'
              }}
              onClick={() => toggleEventExpanded(eventName)}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                <span style={{ fontSize: '14px', fontWeight: 500 }}>{t(`events.${eventDef.name}`, { defaultValue: eventDef.displayName })}</span>
                {hasHandlers && (
                  <span
                    style={{
                      fontSize: '11px',
                      padding: '2px 6px',
                      backgroundColor: 'var(--cs-accent, #2d72d2)',
                      color: '#ffffff',
                      borderRadius: '999px'
                    }}
                  >
                    {handlers.length}
                  </span>
                )}
              </div>
              <button
                onClick={e => {
                  e.stopPropagation();
                  addEventHandler(eventName);
                }}
                style={{
                  color: 'var(--apb-text, #4a5058)',
                  padding: '4px 8px',
                  fontSize: '12px',
                  border: '1px solid var(--apb-border, #e8e9ec)',
                  borderRadius: 'var(--apb-radius-sm)',
                  backgroundColor: 'var(--apb-surface, #ffffff)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
              >
                <Plus size={12} />
                {t('editor.addWorkflow', { defaultValue: 'Add workflow' })}
              </button>
            </div>

            {/* Event Handlers */}
            {isExpanded && hasHandlers && (
              <div style={{ color: 'var(--apb-text, #4a5058)', padding: '12px', backgroundColor: 'var(--apb-surface, #ffffff)' }}>
                {handlers.map((handler, index) => {
                  const isWorkflow = handler.actionType === 'runWorkflow';
                  return (
                    <div
                      key={handler.id}
                      style={{
                        color: 'var(--apb-text, #4a5058)',
                        marginBottom: index < handlers.length - 1 ? '8px' : '0',
                        padding: '12px',
                        border: '1px solid var(--apb-border, #e8e9ec)',
                        borderRadius: 'var(--apb-radius-sm)',
                        backgroundColor: 'var(--apb-surface-sunken, #f9fafb)'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                        <div style={{ flex: 1 }}>
                          {isWorkflow ? (
                            <>
                              <label style={labelStyle}>
                                <WorkflowIcon size={11} style={{ marginRight: '4px', verticalAlign: 'text-top' }} />
                                {t('editor.workflow', { defaultValue: 'Workflow' })}
                              </label>
                              <select
                                value={String((handler.config as any)?.workflowName || '')}
                                onChange={e =>
                                  updateEventHandler(eventName, handler.id, {
                                    config: { ...(handler.config as any), workflowName: e.target.value }
                                  })
                                }
                                style={inputStyle}
                              >
                                <option value="">{t('editor.selectWorkflow', { defaultValue: '-- select workflow --' })}</option>
                                {workflows.map(name => (
                                  <option key={name} value={name}>
                                    {name}
                                  </option>
                                ))}
                              </select>
                            </>
                          ) : (
                            <>
                              <label style={labelStyle}>
                                {t('editor.legacyAction', { defaultValue: 'Legacy action ({{type}})', type: handler.actionType })}
                              </label>
                              <textarea
                                value={JSON.stringify(handler.config, null, 2)}
                                onChange={e => {
                                  try {
                                    updateEventHandler(eventName, handler.id, { config: JSON.parse(e.target.value) });
                                  } catch {
                                    /* ignore invalid JSON */
                                  }
                                }}
                                style={{ ...inputStyle, fontFamily: 'monospace', minHeight: '70px', resize: 'vertical' }}
                              />
                            </>
                          )}
                        </div>
                        <button
                          onClick={() => removeEventHandler(eventName, handler.id)}
                          style={{
                            padding: '6px',
                            border: 'none',
                            backgroundColor: '#c02f2f',
                            color: 'white',
                            borderRadius: 'var(--apb-radius-sm)',
                            cursor: 'pointer'
                          }}
                          title={t('common.delete', { defaultValue: 'Delete' })}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>

                      {isWorkflow && (
                        <div style={{ marginTop: '8px' }}>
                          <button
                            onClick={() => togglePayload(handler.id)}
                            style={{
                              border: 'none',
                              background: 'none',
                              cursor: 'pointer',
                              fontSize: '11px',
                              color: 'var(--apb-primary, #2f5ba8)',
                              padding: 0
                            }}
                          >
                            {payloadOpen.has(handler.id)
                              ? t('editor.hidePayload', { defaultValue: 'Hide payload' })
                              : t('editor.showPayload', { defaultValue: 'Payload (optional)' })}
                          </button>
                          {payloadOpen.has(handler.id) && (
                            <div style={{ marginTop: '4px' }}>
                              <textarea
                                value={JSON.stringify((handler.config as any)?.payload || {}, null, 2)}
                                onChange={e => {
                                  try {
                                    updateEventHandler(eventName, handler.id, {
                                      config: { ...(handler.config as any), payload: JSON.parse(e.target.value) }
                                    });
                                  } catch {
                                    /* ignore invalid JSON */
                                  }
                                }}
                                style={{ ...inputStyle, fontFamily: 'monospace', minHeight: '60px', resize: 'vertical' }}
                              />
                              <div style={{ fontSize: '11px', color: 'var(--apb-muted, #656c7a)', marginTop: '2px' }}>
                                {t('editor.payloadHelp', {
                                  defaultValue: 'Sent as workflow input; {{...}} bindings are resolved. Selection and event context are added automatically.'
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Condition (optional) */}
                      <div style={{ marginTop: '8px' }}>
                        <label style={labelStyle}>{t('editor.conditionOptional', { defaultValue: 'Condition (optional)' })}</label>
                        <BindingInput
                          value={handler.condition || ''}
                          onChange={next => updateEventHandler(eventName, handler.id, { condition: next })}
                          placeholder={t('editor.conditionPlaceholder', { defaultValue: 'e.g. {{vars.count > 0}}' })}
                          style={{ padding: '6px 8px', fontSize: '12px' }}
                        />
                      </div>

                      <ToggleField
                        label={t('editor.enabled', { defaultValue: 'Enabled' })}
                        checked={handler.enabled !== false}
                        onChange={checked => updateEventHandler(eventName, handler.id, { enabled: checked })}
                      />
                    </div>
                  );
                })}
              </div>
            )}

            {/* Empty state */}
            {isExpanded && !hasHandlers && (
              <div style={{ padding: '16px', textAlign: 'center', color: 'var(--apb-muted, #656c7a)', fontSize: '12px' }}>
                {t('editor.noWorkflowsConfigured', { defaultValue: 'No workflows configured. Use "Add workflow".' })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

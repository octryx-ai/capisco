import React, { useCallback, useEffect, useMemo, useRef, useState, lazy, Suspense } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import en from './en.json';
import { useAuth } from '../context/AuthContext';
import { assistantApi } from './api';
import { getAppBuilderStore } from '../appbuilder/store/storeRegistry';
import { clearSelection, clearFilters } from '../appbuilder/utils/selection';
import { captureAssistantContext, approvedReferences, emptyContext, editorMatches, noSelection, selectionBinding, type AssistantContext } from './context';
const AssistantDrawer = lazy(() => import('./AssistantDrawer'));
import { AssistantState } from './AssistantState';
export function AssistantProvider({ children }: { children: React.ReactNode }) {
  const { i18n } = useTranslation();
  useEffect(() => {
    const seed = () => {
      i18n.addResourceBundle('en', 'translation', en, true, false);
    };
    seed();
    i18n.on('loaded', seed);
    return () => {
      i18n.off('loaded', seed);
    };
  }, [i18n]);
  const { user } = useAuth() as any;
  const location = useLocation();
  const [open, setOpen] = useState(false),
    [capabilities, setCapabilities] = useState<any>(null);
  const [conversations, setConversations] = useState<any[]>([]),
    [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<any[]>([]),
    [run, setRun] = useState<any>(null),
    [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false),
    [context, setContext] = useState<AssistantContext>(emptyContext);
  const [selectionFeedback, setSelectionFeedback] = useState(noSelection);
  const contextRef = useRef(context),
    feedbackRef = useRef(selectionFeedback);
  contextRef.current = context;
  feedbackRef.current = selectionFeedback;
  const staleSelection = useRef(false);
  const [model, setModel] = useState(''),
    [includeContext, setIncludeContext] = useState(true),
    [includeSelection, setIncludeSelectionState] = useState(false);
  const selectionPreference = useRef<'auto' | 'on' | 'off'>('auto');
  const setIncludeSelection = useCallback((include: boolean) => {
    selectionPreference.current = include ? 'on' : 'off';
    setIncludeSelectionState(include);
  }, []);
  const generation = useRef(0),
    runRef = useRef<any>(null),
    busy = useRef(false),
    historyBusy = useRef(false),
    historyRequest = useRef(0),
    finishedRuns = useRef(new Set<string>()),
    lastPath = useRef(location.pathname),
    scopeKey = useRef<string | undefined>(undefined),
    latestLocation = useRef(location.pathname);
  latestLocation.current = location.pathname;
  const userKey = user ? `${user.username}:${JSON.stringify(user.roles || [])}` : '';
  const previousUserKey = useRef(userKey);
  useEffect(() => {
    generation.current++;
    historyRequest.current++;
    historyBusy.current = false;
    finishedRuns.current.clear();
    runRef.current = null;
    busy.current = false;
    scopeKey.current = undefined;
    const changed = previousUserKey.current !== userKey;
    previousUserKey.current = userKey;
    if (changed) {
      clearSelection();
      clearFilters();
    }
    staleSelection.current = changed;
    setSelectionFeedback(noSelection());
    selectionPreference.current = 'auto';
    setIncludeSelectionState(false);
    setOpen(false);
    setModel('');
    setCapabilities(null);
    setConversations([]);
    setConversationId(null);
    setMessages([]);
    setRun(null);
    setError(null);
    setLoading(false);
    setContext(emptyContext());
  }, [userKey]);
  // A context is captured again on send. The assistant route keeps the context explicitly pinned on entry.
  useEffect(() => {
    if (location.pathname !== '/assistant') {
      lastPath.current = location.pathname;
      setContext(captureAssistantContext(location.pathname, capabilities?.dataPolicy || [], true, staleSelection.current, model).context);
    }
  }, [location.pathname, location.search, capabilities, includeSelection, model]);
  useEffect(() => {
    const update = () => {
      if (latestLocation.current === '/assistant') {
        const pinned = contextRef.current;
        const rules = capabilities?.dataPolicy || [];
        const references = staleSelection.current ? [] : approvedReferences(pinned.selections, rules, model);
        setSelectionFeedback({
          ...feedbackRef.current,
          approved: references.length,
          blocked: pinned.selections.length - references.length,
          complete: references.length > 0 && references.every(ref => rules.some((rule: any) => rule.dataset === ref.dataset && rule.allFields)),
          reason: staleSelection.current ? 'stale' : !pinned.selections.length ? 'none' : references.length ? 'ready' : 'modelBlocked'
        });
        return;
      }
      const inspection = captureAssistantContext(location.pathname, capabilities?.dataPolicy || [], true, staleSelection.current, model);
      setSelectionFeedback(inspection.feedback);
      if (location.pathname !== '/assistant') setContext(inspection.context);
    };
    const selected = () => {
      if (latestLocation.current === '/assistant') return;
      staleSelection.current = false;
      update();
    };
    const invalidated = (event?: Event) => {
      if (latestLocation.current === '/assistant') return;
      const owner = (event as CustomEvent)?.detail?.componentId;
      if (owner && owner !== (window as any).capiscoSelectedRowOwner) return;
      staleSelection.current = true;
      update();
    };
    const selectionEvents = ['row-selected', 'rows-selected', 'assistant-context-changed'];
    const invalidationEvents = ['filter-changed', 'appbuilder-filters-changed', 'appbuilder-data-changed', 'appbuilder-query-refresh'];
    selectionEvents.forEach(event => document.addEventListener(event, selected));
    invalidationEvents.forEach(event => document.addEventListener(event, invalidated));
    let binding = selectionBinding();
    const unsubscribe = getAppBuilderStore()?.subscribe?.(() => {
      const next = selectionBinding();
      if (next !== binding) {
        binding = next;
        invalidated();
      }
    });
    update();
    return () => {
      selectionEvents.forEach(event => document.removeEventListener(event, selected));
      invalidationEvents.forEach(event => document.removeEventListener(event, invalidated));
      unsubscribe?.();
    };
  }, [location.pathname, capabilities, model]);
  useEffect(() => {
    setIncludeSelectionState(includeContext && selectionFeedback.approved > 0 && selectionPreference.current !== 'off');
  }, [includeContext, selectionFeedback.approved]);
  const applyCapabilities = useCallback((caps: any) => {
    if (scopeKey.current && scopeKey.current !== caps.scopeKey) {
      generation.current++;
      historyRequest.current++;
      historyBusy.current = false;
      setConversationId(null);
      setMessages([]);
      setContext(emptyContext());
      setRun(null);
      runRef.current = null;
      busy.current = false;
      setConversations([]);
      setIncludeSelectionState(false);
      setSelectionFeedback(noSelection());
    }
    scopeKey.current = caps.scopeKey;
    setCapabilities(caps);
    setModel(previous => (caps.models?.some((m: any) => m.alias === previous) ? previous : caps.defaultModel || ''));
    if (!caps.enabled || !caps.allowed) {
      setOpen(false);
      setMessages([]);
      setConversationId(null);
      setConversations([]);
    }
  }, []);
  const refresh = useCallback(async () => {
    const g = generation.current;
    setLoading(true);
    setError(null);
    try {
      const caps = await assistantApi('/capabilities');
      if (g !== generation.current) return;
      applyCapabilities(caps);
      if (caps.enabled && caps.allowed) {
        const current = generation.current,
          list = await assistantApi('/conversations');
        if (current === generation.current) setConversations(list);
      }
    } catch (e) {
      if (g === generation.current) setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [applyCapabilities]);
  // Fetch permissions globally before rendering any chat entry, and refresh on focus/route/periodically.
  useEffect(() => {
    if (!userKey) return;
    let active = true;
    const check = async () => {
      const g = generation.current;
      try {
        const caps = await assistantApi('/capabilities');
        if (active && g === generation.current) applyCapabilities(caps);
      } catch (e) {
        if (active && g === generation.current) {
          setCapabilities(null);
          setOpen(false);
          setError((e as Error).message);
        }
      }
    };
    void check();
    const timer = setInterval(check, 30000);
    window.addEventListener('focus', check);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('focus', check);
    };
  }, [userKey, location.pathname, applyCapabilities]);
  useEffect(() => {
    if (userKey && (open || location.pathname === '/assistant') && capabilities?.enabled && capabilities?.allowed) void refresh();
  }, [userKey, open, location.pathname, capabilities?.enabled, capabilities?.allowed, refresh]);
  // Offered only when the assistant can really answer: switched on, allowed for this user, and the server reports the gateway ready.
  const visible = Boolean(capabilities?.enabled && capabilities?.ready && capabilities?.allowed);
  const openDrawer = useCallback(() => {
    if (!visible || location.pathname === '/assistant') return;
    setOpen(true);
    setContext(captureAssistantContext(location.pathname, capabilities?.dataPolicy || [], true, staleSelection.current, model).context);
  }, [location.pathname, capabilities, visible, model]);
  const select = useCallback(async (id: string) => {
    if (busy.current) return;
    const g = generation.current,
      request = ++historyRequest.current;
    historyBusy.current = true;
    setLoading(true);
    setError(null);
    try {
      const c = await assistantApi(`/conversations/${id}`);
      if (g === generation.current && request === historyRequest.current) {
        setConversationId(id);
        setMessages(c.messages);
      }
    } catch (e) {
      if (g === generation.current && request === historyRequest.current) {
        const key = (e as Error).message;
        setError(key);
        if (['assistant.scopeChanged', 'assistant.notFound', 'assistant.accessDenied', 'assistant.modelDenied'].includes(key)) {
          setConversationId(null);
          setMessages([]);
        }
      }
    } finally {
      if (g === generation.current && request === historyRequest.current) {
        historyBusy.current = false;
        setLoading(false);
      }
    }
  }, []);
  const fresh = useCallback(() => {
    if (busy.current || historyBusy.current) return;
    historyRequest.current++;
    setConversationId(null);
    setMessages([]);
    setError(null);
    setRun(null);
  }, []);
  const remove = useCallback(
    async (id: string) => {
      if (busy.current || historyBusy.current) return;
      const g = generation.current;
      try {
        await assistantApi(`/conversations/${id}`, 'DELETE');
        if (g !== generation.current) return;
        setConversations(c => c.filter(x => x.id !== id));
        if (id === conversationId) fresh();
      } catch (e) {
        if (g === generation.current) setError((e as Error).message);
      }
    },
    [conversationId, fresh]
  );
  const send = useCallback(
    async (prompt: string) => {
      if (busy.current || historyBusy.current || !visible || !model || !prompt.trim()) return false;
      busy.current = true;
      setError(null);
      const g = generation.current;
      try {
        let id = conversationId;
        if (!id) {
          const c = await assistantApi('/conversations', 'POST');
          if (g !== generation.current) return false;
          id = c.id;
          setConversationId(id);
          setConversations(list => [c, ...list]);
        }
        const captured =
          location.pathname === '/assistant'
            ? context
            : captureAssistantContext(location.pathname, capabilities?.dataPolicy || [], includeSelection, staleSelection.current, model).context;
        const chosen = includeContext ? captured : emptyContext();
        const approved = staleSelection.current ? [] : approvedReferences(chosen.selections, capabilities?.dataPolicy || [], model);
        // Explicit wire projection: local selection diagnostics and raw rows never travel.
        const ctx = {
          pageId: chosen.pageId,
          draft: chosen.draft,
          filters: chosen.filters,
          selections: includeContext && includeSelection && chosen.pageId != null ? approved : []
        };
        const r = await assistantApi(`/conversations/${id}/messages`, 'POST', { prompt, context: ctx, model });
        if (g !== generation.current) return false;
        runRef.current = r;
        setRun(r);
        setMessages(list => [...list, { role: 'user', text: prompt, createdAt: new Date().toISOString() }]);
        return true;
      } catch (e) {
        if (g === generation.current) setError((e as Error).message);
        return false;
      } finally {
        if (g === generation.current && !runRef.current) busy.current = false;
      }
    },
    [conversationId, location.pathname, context, capabilities, includeContext, includeSelection, model, visible]
  );
  const finish = useCallback((r: any) => {
    if (finishedRuns.current.has(r.id)) return;
    finishedRuns.current.add(r.id);
    runRef.current = null;
    busy.current = false;
    setRun(r);
    if (r.reply) setMessages(list => [...list, r.reply]);
    if (r.error) setError(r.error);
  }, []);
  useEffect(() => {
    if (!run || ['COMPLETED', 'FAILED', 'CANCELLED'].includes(run.status)) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const controller = new AbortController();
    const g = generation.current;
    const poll = async () => {
      try {
        const r = await assistantApi(`/runs/${run.id}`, 'GET', undefined, controller.signal);
        if (!active || g !== generation.current || runRef.current?.id !== run.id) return;
        setError(null);
        setRun(r);
        if (['COMPLETED', 'FAILED', 'CANCELLED'].includes(r.status)) {
          finish(r);
        } else timer = setTimeout(poll, 1500);
      } catch (e) {
        if (!active || g !== generation.current || runRef.current?.id !== run.id) return;
        const key = (e as Error).message;
        if (['assistant.scopeChanged', 'assistant.notFound', 'assistant.accessDenied', 'assistant.modelDenied'].includes(key)) {
          runRef.current = null;
          busy.current = false;
          setRun(null);
          setMessages([]);
          setConversationId(null);
          setError(key);
        } else {
          setError('assistant.pollingInterrupted');
          timer = setTimeout(poll, 3000);
        }
      }
    };
    timer = setTimeout(poll, 300);
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [run?.id, finish]);
  const cancel = useCallback(async () => {
    const r = runRef.current;
    if (!r) return;
    const g = generation.current;
    try {
      const cancelled = await assistantApi(`/runs/${r.id}/cancel`, 'POST');
      if (g !== generation.current) return;
      finish(cancelled);
    } catch (e) {
      if (g === generation.current) setError((e as Error).message);
    }
  }, [finish]);
  const accept = useCallback(
    async (proposal: any) => {
      if (!conversationId) return;
      setError(null);
      const g = generation.current;
      const editing = location.pathname === `/appbuilder/${proposal.pageId}/edit`;
      if (editing && !editorMatches(proposal.before)) throw new Error('assistant.unsavedEditor');
      const result = await assistantApi(`/conversations/${conversationId}/proposals/${proposal.id}/accept`, 'POST');
      if (g !== generation.current) return result;
      if (editing && latestLocation.current === `/appbuilder/${proposal.pageId}/edit` && editorMatches(proposal.before)) {
        const store = getAppBuilderStore()?.getState();
        store?.setLayoutDocument(proposal.after);
        store?.setContainers(proposal.after.containers, { pushToHistory: false });
        store?.setSettings(proposal.after.settings || {});
        store?.setPageQueries(proposal.after.queries || []);
        store?.addRevision({
          id: `0.${result.draftVersion}`,
          name: `Version 0.${result.draftVersion}`,
          timestamp: result.createdAt,
          author: result.author,
          comment: 'Assistant draft'
        });
      }
      setMessages(list =>
        list.map(m => ({
          ...m,
          proposals: m.proposals?.map((p: any) => (p.id === proposal.id ? { ...p, status: 'ACCEPTED', draftVersion: result.draftVersion } : p))
        }))
      );
      return result;
    },
    [conversationId, location.pathname]
  );
  const value = useMemo(
    () => ({
      open,
      visible,
      model,
      setModel,
      openDrawer,
      close: () => setOpen(false),
      capabilities,
      conversations,
      conversationId,
      messages,
      run,
      error,
      loading,
      context,
      selectionFeedback,
      includeContext,
      setIncludeContext,
      includeSelection,
      setIncludeSelection,
      refresh,
      select,
      fresh,
      remove,
      send,
      cancel,
      accept
    }),
    [
      open,
      visible,
      model,
      openDrawer,
      capabilities,
      conversations,
      conversationId,
      messages,
      run,
      error,
      loading,
      context,
      selectionFeedback,
      includeContext,
      includeSelection,
      setIncludeSelection,
      refresh,
      select,
      fresh,
      remove,
      send,
      cancel,
      accept
    ]
  );
  return (
    <AssistantState.Provider value={value}>
      {children}
      {open && location.pathname !== '/assistant' ? (
        <Suspense fallback={null}>
          <AssistantDrawer />
        </Suspense>
      ) : null}
    </AssistantState.Provider>
  );
}

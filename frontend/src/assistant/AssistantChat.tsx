import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Plus, Send, Square, Trash2 } from 'lucide-react';
import { useAssistant } from './AssistantState';
import Button from '../components/ui/Button';

function Proposal({ proposal: p }: { proposal: any }) {
  const a = useAssistant(),
    { t } = useTranslation(),
    [view, setView] = useState('preview'),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const accept = async () => {
    setBusy(true);
    setError('');
    try {
      await a.accept(p);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const before = JSON.stringify(p.before, null, 2),
    after = JSON.stringify(p.after, null, 2);
  return (
    <section className="mt-3 border border-gray-200 dark:border-gray-700 rounded-[var(--apb-radius)] p-3">
      <p className="font-medium">{t('assistant.pageProposal', { page: p.pageId, version: p.baseVersion })}</p>
      <p className="text-xs text-gray-500 dark:text-gray-400">{t('assistant.validated')}</p>
      <div className="flex gap-2 my-2" role="group" aria-label={t('assistant.proposalViews')}>
        {['preview', 'diff'].map(v => (
          <button type="button" key={v} aria-pressed={view === v} className="px-2 py-1 border rounded" onClick={() => setView(v)}>
            {t(`assistant.${v}`)}
          </button>
        ))}
      </div>
      {view === 'preview' ? (
        <div className="grid gap-2 bg-[var(--apb-surface-2)] text-[var(--apb-text)] p-3 rounded" aria-label={t('assistant.preview')}>
          <p className="text-xs">{t('assistant.previewNotice')}</p>
          {(p.changes || []).map((c: any, i: number) => {
            const widget = (p.after?.containers || []).flatMap((x: any) => x.components || []).find((x: any) => x.id === c.componentId);
            return (
              <div key={i} className="p-3 rounded border border-gray-300 dark:border-gray-600">
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  {c.op === 'add' ? t('assistant.newComponent') : t('assistant.changedComponent')} · {widget?.type} · {widget?.id}
                </p>
                <p className="font-medium">{widget?.content || widget?.properties?.label || widget?.properties?.title || c.value}</p>
                {widget?.properties?.queryName ? (
                  <p className="text-sm">
                    {t('assistant.queryReference')} {widget.properties.queryName}
                    {widget.properties.valueField ? ` → ${widget.properties.valueField}` : ''}
                  </p>
                ) : null}
                {c.area === 'styles' ? (
                  <p className="text-sm">
                    {c.key}: {c.value}
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          <div>
            <p>{t('assistant.before')}</p>
            <pre className="text-xs max-h-72 overflow-auto p-2 bg-gray-50 dark:bg-gray-800 whitespace-pre-wrap">{before}</pre>
          </div>
          <div>
            <p>{t('assistant.after')}</p>
            <pre className="text-xs max-h-72 overflow-auto p-2 bg-gray-50 dark:bg-gray-800 whitespace-pre-wrap">{after}</pre>
          </div>
        </div>
      )}
      {error ? (
        <p role="alert" className="text-red-700 dark:text-red-300">
          {t(`assistant.${error.replace(/^assistant\./, '')}`)}
        </p>
      ) : null}
      <div className="flex gap-3 items-center mt-3">
        {p.status === 'ACCEPTED' ? (
          <span>{t('assistant.draftSaved', { version: p.draftVersion })}</span>
        ) : (
          <Button type="button" kind="primary" disabled={busy} onClick={accept}>
            {t('assistant.accept')}
          </Button>
        )}
        <Link to={`/appbuilder/${p.pageId}/edit`} onClick={a.close} className="text-blue-700 dark:text-blue-300 underline">
          {t('assistant.openEditor')}
        </Link>
      </div>
    </section>
  );
}
export default function AssistantChat() {
  const a = useAssistant(),
    { t } = useTranslation(),
    navigate = useNavigate();
  const [prompt, setPrompt] = useState(''),
    [deleting, setDeleting] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  const running = a.run && !['COMPLETED', 'FAILED', 'CANCELLED'].includes(a.run.status);
  const ready = a.capabilities?.enabled && a.capabilities?.allowed && a.capabilities?.dataRouteApproved && Boolean(a.model);
  useEffect(() => {
    bottom.current?.scrollIntoView?.({ block: 'nearest' });
  }, [a.messages.length]);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = prompt.trim();
    if (!value || running || a.loading || !ready) return;
    const accepted = await a.send(value);
    if (accepted) setPrompt(current => (current === value ? '' : current));
  };
  const remove = async () => {
    if (a.conversationId) await a.remove(a.conversationId);
    setDeleting(false);
  };
  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="p-3 flex gap-2 border-b border-gray-200 dark:border-gray-700">
        <select
          aria-label={t('assistant.conversations')}
          value={a.conversationId || ''}
          disabled={running || a.loading}
          className="flex-1 min-w-0 bg-white dark:bg-gray-800 rounded border border-gray-300 dark:border-gray-600 p-2"
          onChange={e => (e.target.value ? a.select(e.target.value) : a.fresh())}
        >
          <option value="">{t('assistant.newConversation')}</option>
          {a.conversations.map((c: any) => (
            <option key={c.id} value={c.id}>
              {new Date(c.createdAt).toLocaleString()}
            </option>
          ))}
        </select>
        <button type="button" aria-label={t('assistant.newConversation')} disabled={running || a.loading} onClick={a.fresh} className="p-2">
          <Plus size={18} />
        </button>
        <button
          type="button"
          aria-label={t('assistant.delete')}
          disabled={!a.conversationId || running || a.loading}
          onClick={() => setDeleting(true)}
          className="p-2 disabled:opacity-40"
        >
          <Trash2 size={18} />
        </button>
      </div>
      {deleting ? (
        <div className="p-3 border-b" role="group" aria-label={t('assistant.deleteTitle')}>
          <p>{t('assistant.deleteConfirm')}</p>
          <div className="flex gap-2 mt-2">
            <Button type="button" kind="danger" onClick={remove}>
              {t('assistant.delete')}
            </Button>
            <Button type="button" onClick={() => setDeleting(false)}>
              {t('assistant.close')}
            </Button>
          </div>
        </div>
      ) : null}
      <div className="flex-1 overflow-y-auto p-4 space-y-4" role="log" aria-live="polite" aria-label={t('assistant.messages')}>
        {!a.capabilities && a.loading ? <p role="status">{t('assistant.loading')}</p> : null}
        {a.capabilities && !ready ? (
          <div role="status" className="rounded p-3 border border-amber-300 bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-100">
            {t(a.capabilities.enabled ? 'assistant.dataRouteBlocked' : 'assistant.disabled')}
          </div>
        ) : null}
        {!a.messages.length ? (
          <div>
            <p className="font-medium">{t('assistant.welcome')}</p>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">{t('assistant.scopeNotice')}</p>
          </div>
        ) : null}
        {a.messages.map((m: any, i: number) => (
          <article
            key={i}
            className={`rounded-[var(--apb-radius)] p-3
              ${m.role === 'user' ? 'bg-blue-50 text-gray-900 dark:bg-blue-950 dark:text-gray-100' : 'bg-[var(--apb-surface-2)] text-[var(--apb-text)]'}`}
          >
            <p className="text-xs font-semibold mb-1">{t(m.role === 'user' ? 'assistant.you' : 'assistant.title')}</p>
            <p className="whitespace-pre-wrap break-words text-sm">{m.text}</p>
            {m.role === 'assistant' ? (
              <p className="text-xs mt-2 text-gray-600 dark:text-gray-300">
                {t('assistant.model')}: {m.model ? `${m.model.alias} · ${m.model.label} · ${m.model.region}` : t('assistant.modelUnknown')}
              </p>
            ) : null}
            {(m.sources || []).length ? (
              <ul className="text-xs mt-3 space-y-1 text-gray-600 dark:text-gray-300">
                {m.sources.map((s: any, j: number) => (
                  <li key={j}>
                    {s.kind === 'PAGE'
                      ? t('assistant.pageSource', { name: s.name, version: s.version })
                      : `${s.dataset} · ${s.dataAsOf} · ${t('assistant.rows', { count: s.rowCount })} · ${t(s.truncated ? 'assistant.truncated' : 'assistant.notTruncated')}`}{' '}
                    · {new Date(s.retrievedAt).toLocaleString()}
                  </li>
                ))}
              </ul>
            ) : null}
            {(m.proposals || []).map((p: any) => (
              <Proposal key={p.id} proposal={p} />
            ))}
            {(m.sqlSuggestions || []).map((s: any, j: number) => (
              <section key={j} className="border rounded p-3 mt-3">
                <p>{t('assistant.sqlSuggestion', { source: s.source })}</p>
                <pre className="whitespace-pre-wrap text-xs my-2">{s.sql}</pre>
                <button
                  type="button"
                  className="text-blue-700 dark:text-blue-300 underline"
                  onClick={() => {
                    a.close();
                    navigate('/data-management/workbench', { state: { assistantSql: s.sql, assistantDataSourceId: s.dataSourceId } });
                  }}
                >
                  {t('assistant.openWorkbench')}
                </button>
              </section>
            ))}
          </article>
        ))}
        {running ? (
          <p role="status">
            {a.run.model ? `${a.run.model.alias} · ${a.run.model.label} — ` : ''}
            {t(`assistant.${String(a.run.stage).replace(/^assistant\./, '')}`, { defaultValue: t('assistant.thinking') })}
          </p>
        ) : null}
        {a.run?.status === 'CANCELLED' ? <p role="status">{t('assistant.cancelled')}</p> : null}
        {a.error ? (
          <div role="alert">
            <p className="text-red-700 dark:text-red-300">
              {t(`assistant.${String(a.error).replace(/^assistant\./, '')}`, { defaultValue: t('assistant.failed') })}
            </p>
            <button type="button" onClick={a.refresh} className="underline">
              {t('assistant.retry')}
            </button>
          </div>
        ) : null}
        <div ref={bottom} />
      </div>
      <form onSubmit={send} className="p-4 border-t border-gray-200 dark:border-gray-700 space-y-2">
        <label className="block text-sm">
          {t('assistant.model')}
          <select
            aria-label={t('assistant.model')}
            value={a.model || ''}
            disabled={running || a.loading}
            onChange={e => a.setModel(e.target.value)}
            className="mt-1 w-full rounded border border-gray-300 dark:border-gray-600 bg-white text-gray-900 dark:bg-gray-800 dark:text-gray-100 p-2"
          >
            {(a.capabilities?.models || []).map((m: any) => (
              <option key={m.alias} value={m.alias}>
                {m.alias} · {m.label} · {m.region}
              </option>
            ))}
          </select>
        </label>
        <div className="text-xs text-gray-600 dark:text-gray-300 flex flex-wrap gap-3">
          <label>
            <input type="checkbox" checked={a.includeContext} onChange={e => a.setIncludeContext(e.target.checked)} /> {t('assistant.useContext')}
            {a.context.pageId ? ` (#${a.context.pageId})` : ''}
          </label>
          <label>
            <input
              type="checkbox"
              checked={a.includeContext && a.context.selections.length > 0 && a.includeSelection}
              disabled={!a.includeContext || a.context.selections.length === 0}
              onChange={e => a.setIncludeSelection(e.target.checked)}
            />{' '}
            {t('assistant.useSelection', { count: a.context.selections.length })}
          </label>
        </div>
        {a.selectionFeedback ? (
          <p className="text-xs text-gray-600 dark:text-gray-300" aria-live="polite">
            {a.selectionFeedback.reason === 'adapter'
              ? t('assistant.selectionApproved', { count: a.selectionFeedback.approved })
              : t('assistant.selectionCount', { count: a.selectionFeedback.selected, approved: a.selectionFeedback.approved })}{' '}
            {t(`assistant.selectionReason.${a.selectionFeedback.reason}`, { count: a.selectionFeedback.excess, missing: a.selectionFeedback.missingKeys })}
          </p>
        ) : null}
        {a.selectionFeedback?.approved > 0 && a.selectionFeedback.complete ? (
          <p className="text-xs text-gray-600 dark:text-gray-300">{t('assistant.completeSelection', { count: a.selectionFeedback.approved })}</p>
        ) : null}
        <label className="sr-only" htmlFor="assistant-prompt">
          {t('assistant.prompt')}
        </label>
        <textarea
          id="assistant-prompt"
          maxLength={6000}
          rows={3}
          value={prompt}
          disabled={!ready || running || a.loading}
          onChange={e => setPrompt(e.target.value)}
          placeholder={t('assistant.promptPlaceholder')}
          className="w-full bg-white text-gray-900 dark:bg-gray-800 dark:text-gray-100 border border-gray-300 dark:border-gray-600 rounded-[var(--apb-radius)]
            p-3 resize-y disabled:opacity-50"
        />
        <div className="flex gap-3 items-center justify-between">
          <p className="text-xs text-gray-500 dark:text-gray-400">{t('assistant.privacy', { days: a.capabilities?.retentionDays || 7 })}</p>
          {running ? (
            <button type="button" onClick={a.cancel} className="flex items-center gap-2 border rounded px-3 py-2">
              <Square size={14} />
              {t('assistant.stop')}
            </button>
          ) : (
            <Button type="submit" kind="primary" disabled={!ready || a.loading || !prompt.trim()} className="flex items-center gap-2">
              <Send size={16} />
              {t('assistant.send')}
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}

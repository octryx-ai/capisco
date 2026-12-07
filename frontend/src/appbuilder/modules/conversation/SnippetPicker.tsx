import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { FileText, Settings2 } from 'lucide-react';
import { useSnippetApi, type Snippet } from './snippetApi';
import { SnippetManager } from './SnippetManager';

interface Props {
  conversation: string;
  onInsert: (text: string) => void;
}

/** "Snippets" in the composer: pick a team or own snippet, fill its asked values, insert the filled text. */
export function SnippetPicker({ conversation, onInsert }: Props) {
  const { t } = useTranslation();
  const api = useSnippetApi();
  const [open, setOpen] = useState(false);
  const [managing, setManaging] = useState(false);
  const [list, setList] = useState<Snippet[]>([]);
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<Snippet | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(null);

  const load = () => api.list(conversation).then(setList).catch(e => setProblem(e.message));
  useEffect(() => {
    if (open) void load();
  }, [open, conversation]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? list.filter(s => s.name.toLowerCase().includes(q) || s.body.toLowerCase().includes(q)) : list;
  }, [list, query]);

  const insert = async (s: Snippet, asked: Record<string, string>) => {
    try {
      const { text } = await api.render(s.id, conversation, asked);
      onInsert(text);
      setOpen(false);
      setChosen(null);
      setValues({});
      setProblem(null);
    } catch (e) {
      setProblem((e as Error).message);
    }
  };

  const pick = (s: Snippet) => (s.prompts.length ? setChosen(s) : void insert(s, {}));

  return (
    <div className="apb-conv-snippets">
      <button type="button" className="apb-conv-btn" aria-expanded={open} onClick={() => setOpen(o => !o)}>
        <FileText size={14} aria-hidden="true" />
        {t('conversation.snippets', { defaultValue: 'Snippets' })}
      </button>
      {open && (
        // The picker sits inside the composer's form: Enter and Escape must not send or close the message.
        <div className="apb-conv-snippet-pop" role="dialog" aria-label={t('conversation.snippets', { defaultValue: 'Snippets' })}
             onKeyDown={e => {
               if (e.key === 'Enter') {
                 e.preventDefault();
                 if (chosen) void insert(chosen, values);
               }
               if (e.key === 'Escape') setOpen(false);
               e.stopPropagation();
             }}>
          {chosen ? (
            <div>
              <strong>{chosen.name}</strong>
              {chosen.prompts.map(p => (
                <label key={p} className="apb-conv-field">
                  <span>{p}</span>
                  <input value={values[p] || ''} onChange={e => setValues({ ...values, [p]: e.target.value })} required />
                </label>
              ))}
              <div className="apb-conv-composer-foot">
                <button type="button" className="apb-conv-btn" onClick={() => setChosen(null)}>{t('conversation.back', { defaultValue: 'Back' })}</button>
                <button type="button" className="apb-conv-btn is-primary" onClick={() => void insert(chosen, values)}>
                  {t('conversation.insert', { defaultValue: 'Insert' })}
                </button>
              </div>
            </div>
          ) : (
            <>
              <input className="apb-conv-snippet-search" value={query} autoFocus onChange={e => setQuery(e.target.value)}
                     placeholder={t('conversation.snippetSearch', { defaultValue: 'Search snippets' })}
                     aria-label={t('conversation.snippetSearch', { defaultValue: 'Search snippets' })} />
              <ul className="apb-conv-snippet-list">
                {shown.map(s => (
                  <li key={s.id}>
                    <button type="button" onClick={() => pick(s)}>
                      <span>{s.name}</span>
                      {s.personal && <em>{t('conversation.snippetOwn', { defaultValue: 'own' })}</em>}
                      {s.language && <em>{s.language}</em>}
                    </button>
                  </li>
                ))}
                {shown.length === 0 && <li className="apb-conv-hint">{t('conversation.noSnippets', { defaultValue: 'No snippets yet' })}</li>}
              </ul>
              <button type="button" className="apb-conv-btn" onClick={() => setManaging(true)}>
                <Settings2 size={14} aria-hidden="true" />
                {t('conversation.manageSnippets', { defaultValue: 'Manage snippets' })}
              </button>
            </>
          )}
          {problem && <p className="apb-conv-problem" role="alert">{problem}</p>}
        </div>
      )}
      {managing && createPortal(
        // A portal keeps the manager's form out of the composer's form; its events stop here for the same reason.
        <div onSubmit={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>
          <SnippetManager conversation={conversation} snippets={list} onClose={() => { setManaging(false); void load(); }} />
        </div>,
        document.body
      )}
    </div>
  );
}

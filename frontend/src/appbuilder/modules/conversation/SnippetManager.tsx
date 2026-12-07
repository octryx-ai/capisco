import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CxDialog, CxField, CxFieldGrid } from '../../../components/ui/CxDialog';
import { CxButton } from '../../../components/ui/CxTable';
import { useSnippetApi, type Snippet, type SnippetDraft } from './snippetApi';

interface Props {
  conversation: string;
  snippets: Snippet[];
  onClose: () => void;
}

const EMPTY: SnippetDraft = { name: '', language: '', body: '', prompts: [], personal: false };
const PLACEHOLDERS = '{{requester.name}} {{conversation.reference}} {{conversation.subject}} {{me.name}} {{today}} {{prompt.<name>}}';

/** Creates, edits and deletes the workspace's team snippets and one's own; every save keeps a version. */
export function SnippetManager({ conversation, snippets, onClose }: Props) {
  const { t } = useTranslation();
  const api = useSnippetApi();
  const [editing, setEditing] = useState<Snippet | null>(null);
  const [draft, setDraft] = useState<SnippetDraft>(EMPTY);
  const [problem, setProblem] = useState<string | null>(null);
  const [list, setList] = useState(snippets);

  const edit = (s: Snippet | null) => {
    setEditing(s);
    setDraft(s ? { name: s.name, language: s.language || '', body: s.body, prompts: s.prompts, personal: s.personal } : EMPTY);
    setProblem(null);
  };

  const save = async () => {
    try {
      const saved = editing ? await api.update(editing.id, draft) : await api.create(conversation, draft);
      setList(l => [...l.filter(x => x.id !== saved.id), saved].sort((a, b) => a.name.localeCompare(b.name)));
      edit(saved);
    } catch (e) {
      setProblem((e as Error).message);
    }
  };

  const remove = async () => {
    if (!editing) return;
    try {
      await api.remove(editing.id);
      setList(l => l.filter(x => x.id !== editing.id));
      edit(null);
    } catch (e) {
      setProblem((e as Error).message);
    }
  };

  return (
    <CxDialog title={t('conversation.manageSnippets', { defaultValue: 'Manage snippets' })} size="lg" onClose={onClose}
              error={problem || undefined}
              onSubmit={(e: React.FormEvent) => { e.preventDefault(); void save(); }}
              footerStart={editing && <CxButton kind="danger" type="button" onClick={remove}>{t('common.delete', { defaultValue: 'Delete' })}</CxButton>}
              footer={(
                <>
                  <CxButton type="button" onClick={onClose}>{t('common.close', { defaultValue: 'Close' })}</CxButton>
                  <CxButton kind="primary" type="submit">{t('common.save', { defaultValue: 'Save' })}</CxButton>
                </>
              )}>
      <div className="apb-conv-snippet-manager">
        <ul className="apb-conv-snippet-list">
          <li><button type="button" aria-pressed={!editing} onClick={() => edit(null)}>{t('conversation.newSnippet', { defaultValue: 'New snippet' })}</button></li>
          {list.map(s => (
            <li key={s.id}>
              <button type="button" aria-pressed={editing?.id === s.id} onClick={() => edit(s)}>
                <span>{s.name}</span>{s.personal && <em>{t('conversation.snippetOwn', { defaultValue: 'own' })}</em>}
              </button>
            </li>
          ))}
        </ul>
        <CxFieldGrid>
          <CxField label={t('conversation.snippetName', { defaultValue: 'Name' })} htmlFor="snip-name" required>
            <input id="snip-name" className="cx-dlg-input" value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} />
          </CxField>
          <CxField label={t('conversation.snippetLanguage', { defaultValue: 'Language' })} htmlFor="snip-lang">
            <input id="snip-lang" className="cx-dlg-input" value={draft.language} placeholder="en" onChange={e => setDraft({ ...draft, language: e.target.value })} />
          </CxField>
          <CxField span={2} label={t('conversation.snippetText', { defaultValue: 'Text' })} htmlFor="snip-body" required
                   help={t('conversation.snippetPlaceholders', { defaultValue: 'Placeholders: {{list}}', list: PLACEHOLDERS, interpolation: { escapeValue: false } })}>
            <textarea id="snip-body" className="cx-dlg-input" rows={8} value={draft.body} onChange={e => setDraft({ ...draft, body: e.target.value })} />
          </CxField>
          <CxField label={t('conversation.snippetPrompts', { defaultValue: 'Values asked on insert' })} htmlFor="snip-prompts"
                   help={t('conversation.snippetPromptsHelp', { defaultValue: 'Names separated by commas, used as {{prompt.name}}' , interpolation: { escapeValue: false } })}>
            <input id="snip-prompts" className="cx-dlg-input" value={draft.prompts.join(', ')}
                   onChange={e => setDraft({ ...draft, prompts: e.target.value.split(',').map(p => p.trim()).filter(Boolean) })} />
          </CxField>
          <CxField label={t('conversation.snippetVisibility', { defaultValue: 'Who uses it' })} htmlFor="snip-own">
            <label className="apb-conv-check">
              <input id="snip-own" type="checkbox" checked={draft.personal} disabled={!!editing}
                     onChange={e => setDraft({ ...draft, personal: e.target.checked })} />
              {t('conversation.snippetPersonal', { defaultValue: 'Only me' })}
            </label>
          </CxField>
        </CxFieldGrid>
      </div>
    </CxDialog>
  );
}

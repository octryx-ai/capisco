import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import { BookOpen, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button, Code, Dialog, EmptyState, Field, Input, Loading, PageHeader, RowTitle, Status, Table, TBody, TD, TH, THead, TR } from '../../ui';
import { useConfirm } from '../../../context/ConfirmContext';
import { errorCode, useHelpApi, type HelpPageSummary, type HelpTargets } from '../../../help/api';
import { useContentLanguages } from '../../../help/useContentLanguages';
import { describeAssignment, slugify, SLUG, targetOptions } from './helpTargets';

/** Published, published with newer drafts, or never published - in one word. */
export function pageState(p: HelpPageSummary): { tone: 'ok' | 'warning' | 'idle'; state: 'draft' | 'changes' | 'published' } {
  const published = p.published ?? p.publishedRevision != null;
  const pending = Object.values(p.translationStatus || {}).some(s => s.unpublishedChanges);
  if (!published) return { tone: 'idle', state: 'draft' };
  if (pending) return { tone: 'warning', state: 'changes' };
  return { tone: 'ok', state: 'published' };
}

export default function HelpPagesPage() {
  const { t } = useTranslation();
  const api = useHelpApi();
  const navigate = useNavigate();
  const confirm = useConfirm() as (o: any) => Promise<boolean>;
  const { languages, defaultLanguage } = useContentLanguages();
  const [pages, setPages] = useState<HelpPageSummary[] | null>(null);
  const [targets, setTargets] = useState<HelpTargets>({ applications: [], pages: [], menuItems: [] });
  const [creating, setCreating] = useState(false);

  const load = useCallback(
    () =>
      api
        .listHelpPages()
        .then(setPages)
        .catch(() => setPages([])),
    [api]
  );
  useEffect(() => {
    load();
    api
      .targets()
      .then(setTargets)
      .catch(() => {});
  }, [load, api]);
  const options = useMemo(() => targetOptions(targets), [targets]);
  const open = (p: HelpPageSummary) => navigate(`/system/help/${p.uuid}`);
  const titleOf = (p: HelpPageSummary) => p.title || (defaultLanguage && p.contents[defaultLanguage.code]?.title) || p.slug;

  const remove = async (p: HelpPageSummary) => {
    const ok = await confirm({
      title: t('helpAdmin.deleteTitle', { defaultValue: 'Delete help page?' }),
      message: t('helpAdmin.deleteMessage', { defaultValue: '"{{title}}" is removed in every language, with its images and assignments.', title: titleOf(p) }),
      confirmText: t('common.delete', { defaultValue: 'Delete' })
    });
    if (!ok) return;
    try {
      await api.deleteHelpPage(p.uuid);
      toast.success(t('helpAdmin.deleted', { defaultValue: 'Help page deleted' }));
      load();
    } catch {
      toast.error(t('helpAdmin.deleteFailed', { defaultValue: 'The help page could not be deleted' }));
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="System"
        title={t('helpAdmin.title', { defaultValue: 'Help pages' })}
        description={t('helpAdmin.subtitle', { defaultValue: 'Documentation that opens beside an app, a page or a menu entry.' })}
      >
        <Button kind="primary" size="sm" onClick={() => setCreating(true)}>
          <Plus size={14} className="mr-1" />
          {t('helpAdmin.new', { defaultValue: 'New help page' })}
        </Button>
      </PageHeader>

      {pages === null ? (
        <Loading />
      ) : pages.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title={t('helpAdmin.none', { defaultValue: 'No help pages yet' })}
          description={t('helpAdmin.noneHint', { defaultValue: 'Write the first page and assign it to an app - it opens behind the "?" in the header.' })}
        >
          <Button kind="primary" onClick={() => setCreating(true)}>
            <Plus size={16} className="mr-2" />
            {t('helpAdmin.new', { defaultValue: 'New help page' })}
          </Button>
        </EmptyState>
      ) : (
        <Table caption={t('helpAdmin.title', { defaultValue: 'Help pages' })}>
          <THead>
            <tr>
              <TH>{t('helpAdmin.titleField', { defaultValue: 'Title' })}</TH>
              <TH>{t('helpAdmin.assignedTo', { defaultValue: 'Assigned to' })}</TH>
              <TH>{t('helpAdmin.languages', { defaultValue: 'Languages' })}</TH>
              <TH>{t('helpAdmin.stateLabel', { defaultValue: 'State' })}</TH>
              <TH>
                <span className="sr-only">{t('common.actions', { defaultValue: 'Actions' })}</span>
              </TH>
            </tr>
          </THead>
          <TBody>
            {pages.map(p => {
              const state = pageState(p);
              const assigned = p.assignments.map(a => describeAssignment(a, options));
              return (
                <TR key={p.uuid}>
                  <TD>
                    <RowTitle title={titleOf(p)} onClick={() => open(p)} />
                    <Code>{p.slug}</Code>
                  </TD>
                  <TD style={{ fontSize: '12px' }}>
                    {p.isDefault && (
                      <div style={{ color: 'var(--apb-heading)', fontWeight: 500 }}>{t('helpAdmin.general', { defaultValue: 'General help' })}</div>
                    )}
                    {assigned.slice(0, 2).map(o => (
                      <div key={o.key} className="truncate" style={{ maxWidth: '28ch' }}>
                        {o.label}
                        {o.context && (
                          <span style={{ color: 'var(--apb-muted)' }}>
                            {' · '}
                            {o.context}
                          </span>
                        )}
                      </div>
                    ))}
                    {assigned.length > 2 && (
                      <div style={{ color: 'var(--apb-muted)' }}>{t('helpAdmin.andMore', { defaultValue: '+{{count}} more', count: assigned.length - 2 })}</div>
                    )}
                    {!p.isDefault && !assigned.length && (
                      <span style={{ color: 'var(--apb-muted)' }}>{t('helpAdmin.unassigned', { defaultValue: 'Not assigned' })}</span>
                    )}
                  </TD>
                  <TD>
                    <LanguageStates page={p} codes={(languages || []).map(l => l.code)} />
                  </TD>
                  <TD>
                    <Status tone={state.tone}>
                      {state.state === 'draft'
                        ? t('helpAdmin.state.draft', { defaultValue: 'Draft' })
                        : state.state === 'changes'
                          ? t('helpAdmin.state.changes', { defaultValue: 'Unpublished changes' })
                          : t('helpAdmin.state.published', { defaultValue: 'Published' })}
                    </Status>
                  </TD>
                  <TD align="right">
                    <span className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        className="btn-icon"
                        onClick={() => open(p)}
                        aria-label={t('common.edit', { defaultValue: 'Edit' })}
                        title={t('common.edit', { defaultValue: 'Edit' })}
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        type="button"
                        className="btn-icon-danger"
                        onClick={() => remove(p)}
                        aria-label={t('common.delete', { defaultValue: 'Delete' })}
                        title={t('common.delete', { defaultValue: 'Delete' })}
                      >
                        <Trash2 size={14} />
                      </button>
                    </span>
                  </TD>
                </TR>
              );
            })}
          </TBody>
        </Table>
      )}

      {creating && defaultLanguage && (
        <CreateDialog
          defaultCode={defaultLanguage.code}
          defaultName={defaultLanguage.name}
          onClose={() => setCreating(false)}
          onCreated={uuid => navigate(`/system/help/${uuid}`)}
        />
      )}
    </div>
  );
}

/** Per language a code and a dot: filled = published, ring = draft only, none = missing. */
function LanguageStates({ page, codes }: { page: HelpPageSummary; codes: string[] }) {
  const { t } = useTranslation();
  return (
    <span className="inline-flex items-center gap-3">
      {codes.map(code => {
        const s = page.translationStatus?.[code];
        const draft = s ? s.draft : Boolean(page.contents[code]?.draftHtml);
        const published = s ? s.published : Boolean(page.contents[code]?.publishedHtml);
        const word = published
          ? t('helpAdmin.state.published', { defaultValue: 'Published' })
          : draft
            ? t('helpAdmin.state.draft', { defaultValue: 'Draft' })
            : t('helpAdmin.missing', { defaultValue: 'missing' });
        return (
          <span
            key={code}
            className="inline-flex items-center"
            title={word}
            style={{ gap: '5px', fontSize: '11px', color: draft || published ? 'var(--apb-text)' : 'var(--apb-muted)' }}
          >
            <i
              aria-hidden="true"
              style={{
                width: '6px',
                height: '6px',
                borderRadius: '999px',
                color: 'var(--apb-text)',
                background: published ? 'var(--apb-state-ok)' : 'transparent',
                border: published ? 'none' : `1.5px solid ${draft ? 'var(--apb-text)' : 'var(--apb-border-field)'}`
              }}
            />
            {code.toUpperCase()}
            <span className="sr-only">{word}</span>
          </span>
        );
      })}
    </span>
  );
}

function CreateDialog({
  defaultCode,
  defaultName,
  onClose,
  onCreated
}: {
  defaultCode: string;
  defaultName: string;
  onClose: () => void;
  onCreated: (uuid: string) => void;
}) {
  const { t } = useTranslation();
  const api = useHelpApi();
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [error, setError] = useState<{ title?: string; slug?: string }>({});
  const [saving, setSaving] = useState(false);
  const effectiveSlug = slugTouched ? slug : slugify(title);

  const create = async () => {
    const next: typeof error = {};
    if (!title.trim()) next.title = t('helpAdmin.titleRequired', { defaultValue: 'A title is required' });
    if (!SLUG.test(effectiveSlug)) next.slug = t('helpAdmin.slugInvalid', { defaultValue: 'Lower-case letters, digits and hyphens' });
    setError(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      const page = await api.createHelpPage({
        uuid: '',
        slug: effectiveSlug,
        isDefault: false,
        assignments: [],
        contents: { [defaultCode]: { title: title.trim(), draftJson: null, draftHtml: '' } }
      });
      onCreated(page.uuid);
    } catch (e) {
      if (errorCode(e) === 'SLUG_TAKEN') setError({ slug: t('helpAdmin.slugTaken', { defaultValue: 'Another page already uses this address' }) });
      else toast.error(t('helpAdmin.saveFailed', { defaultValue: 'The help page could not be saved' }));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      width="28rem"
      title={t('helpAdmin.new', { defaultValue: 'New help page' })}
      footer={
        <>
          <Button onClick={onClose}>{t('common.cancel', { defaultValue: 'Cancel' })}</Button>
          <Button kind="primary" onClick={create} disabled={saving}>
            {t('helpAdmin.createAndEdit', { defaultValue: 'Create and write' })}
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-3"
        onSubmit={e => {
          e.preventDefault();
          create();
        }}
      >
        <Field label={`${t('helpAdmin.titleField', { defaultValue: 'Title' })} · ${defaultName}`} required error={error.title}>
          <Input autoFocus value={title} maxLength={160} onChange={(e: any) => setTitle(e.target.value)} />
        </Field>
        <Field label={t('helpAdmin.slug', { defaultValue: 'Address' })} error={error.slug} hint={`/help/${effectiveSlug || '…'}`}>
          <Input
            value={effectiveSlug}
            maxLength={80}
            onChange={(e: any) => {
              setSlugTouched(true);
              setSlug(e.target.value.toLowerCase());
            }}
          />
        </Field>
        <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1} />
      </form>
    </Dialog>
  );
}

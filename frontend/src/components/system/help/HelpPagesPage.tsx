import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { CxDialog, CxDialogSection, CxField, CxFieldGrid } from '../../ui/CxDialog';
import { CxBadge, CxIconButton, CxTableCard } from '../../ui/CxTable';
import { Loading, PageHeader } from '../../ui/Layout';
import { useConfirm } from '../../../context/ConfirmContext';
import { errorCode, useHelpApi, type HelpPageSummary, type HelpTargets } from '../../../help/api';
import { useContentLanguages } from '../../../help/useContentLanguages';
import { assignmentKey, slugify, SLUG, targetOptions } from './helpTargets';

/** Published, published with newer drafts, or never published - in one word. */
export function pageState(p: HelpPageSummary): { tone: 'ok' | 'warn' | 'idle'; state: 'draft' | 'changes' | 'published' } {
  const published = p.published ?? p.publishedRevision != null;
  const pending = Object.values(p.translationStatus || {}).some(s => s.unpublishedChanges);
  if (!published) return { tone: 'idle', state: 'draft' };
  if (pending) return { tone: 'warn', state: 'changes' };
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
  const [search, setSearch] = useState('');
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
      danger: true,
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

  const query = search.trim().toLowerCase();
  const rows = (pages || []).filter(p => !query || `${titleOf(p)} ${p.slug}`.toLowerCase().includes(query));

  return (
    <div>
      <PageHeader
        title={t('helpAdmin.title', { defaultValue: 'Help pages' })}
        description={t('helpAdmin.subtitle', { defaultValue: 'Documentation that opens beside an app, a page or a menu entry.' })}
        count={pages?.length}
        search={{ value: search, onChange: setSearch, placeholder: t('helpAdmin.search', { defaultValue: 'Search' }) }}
      >
        <button type="button" className="cx-btn cx-btn--primary" onClick={() => setCreating(true)}>
          <Plus size={14} aria-hidden="true" />
          {t('helpAdmin.new', { defaultValue: 'New help page' })}
        </button>
      </PageHeader>

      {pages === null ? (
        <Loading />
      ) : (
        <CxTableCard
          caption={t('helpAdmin.title', { defaultValue: 'Help pages' })}
          columns={[
            { label: t('helpAdmin.titleField', { defaultValue: 'Title' }) },
            { label: t('helpAdmin.assignedTo', { defaultValue: 'Assigned to' }) },
            { label: t('helpAdmin.languages', { defaultValue: 'Languages' }) },
            { label: t('helpAdmin.stateLabel', { defaultValue: 'State' }) },
            { label: t('common.actions', { defaultValue: 'Actions' }), align: 'right', hidden: true, width: '88px' }
          ]}
          empty={
            pages.length === 0
              ? t('helpAdmin.none', { defaultValue: 'No help pages yet' })
              : t('helpAdmin.noResults', { defaultValue: 'No results' })
          }
          hasRows={rows.length > 0}
        >
          {rows.map(p => {
            const state = pageState(p);
            const assigned = p.assignments.map(a => {
              const key = assignmentKey(a);
              const option = options.find(o => o.key === key);
              return { key, label: option?.label || t('helpAdmin.unknownTarget', { defaultValue: 'Unknown target' }), context: option?.context };
            });
            return (
              <tr key={p.uuid}>
                <td>
                  <Link to={`/system/help/${p.uuid}`}>
                    <span className="cx-table__name">{titleOf(p)}</span>
                  </Link>
                  <span className="cx-table__desc block">{p.slug}</span>
                </td>
                <td className="text-xs">
                  {p.isDefault && <div className="font-medium">{t('helpAdmin.general', { defaultValue: 'General help' })}</div>}
                  {assigned.slice(0, 2).map(o => (
                    <div key={o.key} className="truncate" style={{ maxWidth: '28ch' }}>
                      {o.label}
                      {o.context && <span className="cx-table__desc"> · {o.context}</span>}
                    </div>
                  ))}
                  {assigned.length > 2 && (
                    <div className="cx-table__desc">{t('helpAdmin.andMore', { defaultValue: '+{{count}} more', count: assigned.length - 2 })}</div>
                  )}
                  {!p.isDefault && !assigned.length && (
                    <span className="cx-table__desc">{t('helpAdmin.unassigned', { defaultValue: 'Not assigned' })}</span>
                  )}
                </td>
                <td>
                  <LanguageStates page={p} codes={(languages || []).map(l => l.code)} />
                </td>
                <td>
                  <CxBadge tone={state.tone}>
                    {state.state === 'draft'
                      ? t('helpAdmin.state.draft', { defaultValue: 'Draft' })
                      : state.state === 'changes'
                        ? t('helpAdmin.state.changes', { defaultValue: 'Unpublished changes' })
                        : t('helpAdmin.state.published', { defaultValue: 'Published' })}
                  </CxBadge>
                </td>
                <td className="text-right">
                  <div className="cx-table__actions">
                    <CxIconButton
                      label={t('common.edit', { defaultValue: 'Edit' })}
                      icon={<Pencil size={14} aria-hidden="true" />}
                      onClick={() => open(p)}
                    />
                    <CxIconButton
                      label={t('common.delete', { defaultValue: 'Delete' })}
                      icon={<Trash2 size={14} aria-hidden="true" />}
                      onClick={() => remove(p)}
                      danger
                    />
                  </div>
                </td>
              </tr>
            );
          })}
        </CxTableCard>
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

/** Show the publication state for each active language. */
function LanguageStates({ page, codes }: { page: HelpPageSummary; codes: string[] }) {
  const { t } = useTranslation();
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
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
          <CxBadge key={code} tone={published ? 'ok' : draft ? 'info' : 'idle'} title={word}>
            {code.toUpperCase()}
            <span className="sr-only"> {word}</span>
          </CxBadge>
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
  const id = useId();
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
    <CxDialog
      open
      onClose={onClose}
      size="sm"
      title={t('helpAdmin.new', { defaultValue: 'New help page' })}
      onSubmit={e => {
        e.preventDefault();
        if (!saving) create();
      }}
      footer={
        <>
          <button type="button" className="cx-btn" onClick={onClose}>
            {t('common.cancel', { defaultValue: 'Cancel' })}
          </button>
          <button type="submit" className="cx-btn cx-btn--primary" disabled={saving}>
            {t('helpAdmin.createAndEdit', { defaultValue: 'Create and write' })}
          </button>
        </>
      }
    >
      <CxDialogSection>
        <CxFieldGrid cols={1}>
          <CxField
            label={`${t('helpAdmin.titleField', { defaultValue: 'Title' })} · ${defaultName}`}
            htmlFor={`${id}-title`}
            required
            error={error.title && <span id={`${id}-title-detail`}>{error.title}</span>}
          >
            <input
              id={`${id}-title`}
              className="cx-dlg-input"
              autoFocus
              aria-required="true"
              aria-invalid={Boolean(error.title)}
              aria-describedby={error.title ? `${id}-title-detail` : undefined}
              value={title}
              maxLength={160}
              onChange={e => setTitle(e.target.value)}
            />
          </CxField>
          <CxField
            label={t('helpAdmin.slug', { defaultValue: 'Address' })}
            htmlFor={`${id}-slug`}
            error={error.slug && <span id={`${id}-slug-detail`}>{error.slug}</span>}
            help={<span id={`${id}-slug-detail`}>/help/{effectiveSlug || '…'}</span>}
          >
            <input
              id={`${id}-slug`}
              className="cx-dlg-input"
              aria-invalid={Boolean(error.slug)}
              aria-describedby={`${id}-slug-detail`}
              value={effectiveSlug}
              maxLength={80}
              onChange={e => {
                setSlugTouched(true);
                setSlug(e.target.value.toLowerCase());
              }}
            />
          </CxField>
        </CxFieldGrid>
      </CxDialogSection>
    </CxDialog>
  );
}

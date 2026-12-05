import React, { Suspense, useCallback, useEffect, useId, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import { ArrowLeft, Eye } from 'lucide-react';
import { Button, Dialog, Field, Input, LanguageTabs, Loading, Panel, Status } from '../../ui';
import { useConfirm } from '../../../context/ConfirmContext';
import { useAuth } from '../../../context/AuthContext';
import { useUnsavedChangesGuard } from '../../../hooks/useUnsavedChangesGuard';
import {
  errorCode,
  errorStatus,
  SOURCE_LANGUAGE,
  toHelpPageRequest,
  useHelpApi,
  type HelpPage,
  type HelpTargets,
  type TranslationJob,
  type TranslationStatus
} from '../../../help/api';
import { assetUrl } from '../../../help/HelpContent';
import { useContentLanguages } from '../../../help/useContentLanguages';
import HelpDocumentView from '../../../help/HelpDocumentView';
import { SLUG, targetOptions } from './helpTargets';
import type { EditorValue } from './editor/RichTextEditor';
import HelpTranslationPanel, { languageWord, tabMarker } from './HelpTranslationPanel';
import { Assignments } from './HelpPageAssignments';
import type { TFunc } from '../../../utils/translateFunction';

// TipTap and ProseMirror only for whoever writes help - not in the bundle every reader loads.
const RichTextEditor = React.lazy(() => import('./editor/RichTextEditor'));

const TITLE_MAX = 160;
/** An editor that holds nothing still says <p></p>. */
const isEmptyHtml = (html: string | undefined) =>
  !html ||
  (!html
    .replace(/<p>\s*<\/p>/g, '')
    .replace(/<[^>]+>/g, '')
    .trim() &&
    !/<(img|table|hr)\b/.test(html));

/** What a draft needs before it can be stored; keys are fields. */
export function validateHelpPage(page: HelpPage, defaultCode: string | undefined, t: TFunc) {
  const errors: Record<string, string> = {};
  if (!defaultCode || !page.contents[defaultCode]?.title?.trim())
    errors.title = t('helpAdmin.titleRequiredDefault', { defaultValue: 'A title in the default language is required' });
  if (Object.values(page.contents).some(c => (c.title || '').length > TITLE_MAX))
    errors.title = t('bannerAdmin.tooLong', { defaultValue: 'At most {{max}} characters', max: TITLE_MAX });
  if (!SLUG.test(page.slug)) errors.slug = t('helpAdmin.slugInvalid', { defaultValue: 'Lower-case letters, digits and hyphens' });
  return errors;
}

export default function HelpPageEditor() {
  const { uuid = '' } = useParams();
  const { t } = useTranslation();
  const api = useHelpApi();
  const confirm = useConfirm() as (o: any) => Promise<boolean>;
  const { getBackendUrl, getApiHeaders } = useAuth() as any;
  const { languages, defaultLanguage } = useContentLanguages();
  const idBase = useId();
  const titleInputId = useId();

  const [page, setPage] = useState<HelpPage | null>(null);
  const [saved, setSaved] = useState('');
  const [missing, setMissing] = useState(false);
  const [tab, setTab] = useState('');
  const [status, setStatus] = useState<TranslationStatus>({});
  const [targets, setTargets] = useState<HelpTargets>({ applications: [], pages: [], menuItems: [] });
  const [tried, setTried] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<'save' | 'publish' | null>(null);
  const [preview, setPreview] = useState(false);
  const [job, setJob] = useState<TranslationJob | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const snapshot = (p: HelpPage) => JSON.stringify(toHelpPageRequest(p));
  const accept = useCallback((p: HelpPage) => {
    setPage(p);
    setSaved(JSON.stringify(toHelpPageRequest(p)));
  }, []);
  const loadStatus = useCallback(
    () =>
      api
        .translationStatus(uuid)
        .then(setStatus)
        .catch(() => {}),
    [api, uuid]
  );

  useEffect(() => {
    api
      .getHelpPage(uuid)
      .then(accept)
      .catch(() => setMissing(true));
    loadStatus();
    api
      .targets()
      .then(setTargets)
      .catch(() => {});
  }, [api, uuid, accept, loadStatus]);
  useEffect(() => {
    if (!tab && defaultLanguage) setTab(defaultLanguage.code);
  }, [defaultLanguage, tab]);

  // A translation runs in the background (also the one publishing starts): follow it, then show the new state.
  const running = job?.state === 'queued' || job?.state === 'running';
  useEffect(() => {
    if (!running) return undefined;
    const timer = setInterval(() => {
      api
        .translationJob(uuid)
        .then(next => {
          if (!next || next.state === 'done' || next.state === 'failed') {
            setJob(next);
            loadStatus();
            setRefreshKey(k => k + 1);
            if (next?.state === 'failed' || (next?.failed ?? 0) > 0) {
              toast.error(t('helpAdmin.translations.someFailed', { defaultValue: 'Some texts could not be translated - translate again.' }));
            }
          } else setJob(next);
        })
        .catch(() => setJob(null));
    }, 1500);
    return () => clearInterval(timer);
  }, [running, api, uuid, loadStatus, t]);
  const followJob = useCallback(
    () =>
      api
        .translationJob(uuid)
        .then(setJob)
        .catch(() => {}),
    [api, uuid]
  );

  const dirty = Boolean(page && snapshot(page) !== saved);
  useUnsavedChangesGuard(dirty, () =>
    confirm({
      danger: false,
      title: t('helpAdmin.leaveTitle', { defaultValue: 'Discard changes?' }),
      message: t('helpAdmin.leaveMessage', { defaultValue: 'The changes since the last save will be lost.' }),
      confirmText: t('helpAdmin.leave', { defaultValue: 'Discard' })
    })
  );

  const options = useMemo(() => targetOptions(targets), [targets]);
  const defaultCode = defaultLanguage?.code;
  const errors = page ? { ...(tried ? validateHelpPage(page, defaultCode, t) : {}), ...serverErrors } : {};

  if (missing) {
    return (
      <div>
        <BackLink />
        <p style={{ color: 'var(--apb-muted)' }}>{t('helpAdmin.notFound', { defaultValue: 'This help page no longer exists.' })}</p>
      </div>
    );
  }
  if (!page || !languages) return <Loading />;

  // English is the one language that is written; the others are translated from it in the language management.
  const sourceCode = languages.some(l => l.code === SOURCE_LANGUAGE) ? SOURCE_LANGUAGE : defaultCode;
  const isSourceTab = tab === sourceCode;
  const content = page.contents[tab] || { title: '', draftJson: null, draftHtml: '' };
  const setContent = (code: string, patch: Partial<typeof content>) =>
    setPage(
      p =>
        p && {
          ...p,
          contents: { ...p.contents, [code]: { title: '', draftJson: null, draftHtml: '', ...p.contents[code], ...patch } }
        }
    );
  const set = (patch: Partial<HelpPage>) => {
    setServerErrors({});
    setPage(p => p && { ...p, ...patch });
  };

  const hasDraft = (code: string) => Boolean(page.contents[code]?.title?.trim()) || !isEmptyHtml(page.contents[code]?.draftHtml);
  const tabState = Object.fromEntries(languages.map(l => [l.code, l.code === sourceCode ? (!hasDraft(l.code) ? 'missing' : null) : tabMarker(status[l.code])]));

  /** Only English travels: the other languages are not written here, the server keeps what it has for them. */
  const outgoing = (): HelpPage => ({
    ...page,
    contents: Object.fromEntries(Object.entries(page.contents).filter(([code]) => code === sourceCode && hasDraft(code)))
  });

  const startTranslation = async (languagesToTranslate?: string[], force = false) => {
    try {
      setJob(await api.translateHelpPage(page.uuid, { languages: languagesToTranslate, force }));
    } catch (e) {
      const code = errorCode(e);
      toast.error(
        code === 'TRANSLATOR_UNAVAILABLE'
          ? t('helpAdmin.translations.noTranslator', { defaultValue: 'No machine translator is configured.' })
          : (e as any)?.response?.data?.error || t('helpAdmin.translations.failed', { defaultValue: 'The translation could not be started' })
      );
    }
  };

  const save = async (): Promise<boolean> => {
    setTried(true);
    const problems = validateHelpPage(page, defaultCode, t);
    if (Object.keys(problems).length) {
      if (problems.title && defaultCode) setTab(defaultCode);
      return false;
    }
    setBusy('save');
    try {
      const next = await api.updateHelpPage(outgoing());
      accept(next);
      setServerErrors({});
      loadStatus();
      return true;
    } catch (e) {
      const code = errorCode(e);
      if (code === 'SLUG_TAKEN') setServerErrors({ slug: t('helpAdmin.slugTaken', { defaultValue: 'Another page already uses this address' }) });
      else if (code === 'TARGET_TAKEN')
        setServerErrors({ assignments: t('helpAdmin.targetTaken', { defaultValue: 'One of these targets already has another help page' }) });
      else if (errorStatus(e) === 409)
        toast.error(t('helpAdmin.conflict', { defaultValue: 'Somebody saved this page in the meantime. Reload it before saving again.' }));
      else toast.error((e as any)?.response?.data?.error || t('helpAdmin.saveFailed', { defaultValue: 'The help page could not be saved' }));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const saveDraft = async () => {
    if (await save()) toast.success(t('helpAdmin.savedDraft', { defaultValue: 'Draft saved' }));
  };
  const publish = async () => {
    if (dirty && !(await save())) return;
    setBusy('publish');
    try {
      const next = await api.publishHelpPage(page.uuid);
      if (next) accept(next);
      loadStatus();
      // Publishing hands the English texts to the language management and starts their translation.
      followJob();
      setRefreshKey(k => k + 1);
      toast.success(t('helpAdmin.publishedToast', { defaultValue: 'Published - readers see it now' }));
    } catch (e) {
      toast.error((e as any)?.response?.data?.error || t('helpAdmin.publishFailed', { defaultValue: 'The help page could not be published' }));
    } finally {
      setBusy(null);
    }
  };

  const resolveImage = (src: string) =>
    fetch(assetUrl(getBackendUrl(), src), { headers: getApiHeaders(false) })
      .then(r => (r.ok ? r.blob() : null))
      .then(b => (b ? URL.createObjectURL(b) : null))
      .catch(() => null);

  const published = page.publishedRevision != null;
  const title = (defaultCode && page.contents[defaultCode]?.title) || page.slug;

  return (
    <div>
      <BackLink />
      <div className="flex flex-wrap items-start justify-between gap-4" style={{ marginBottom: 'var(--apb-space-section)' }}>
        <div className="min-w-0">
          <h1
            className="truncate"
            style={{ fontSize: 'var(--apb-text-page)', fontWeight: 600, color: 'var(--apb-heading)', letterSpacing: '-.012em', lineHeight: 1.25 }}
          >
            {title}
          </h1>
          <div className="flex items-center gap-3" style={{ marginTop: 'var(--apb-space-tight)' }}>
            <Status tone={published ? 'ok' : 'idle'}>
              {published ? t('helpAdmin.state.published', { defaultValue: 'Published' }) : t('helpAdmin.state.draft', { defaultValue: 'Draft' })}
            </Status>
            <span role="status" style={{ fontSize: '12px', color: 'var(--apb-muted)' }}>
              {dirty ? t('helpAdmin.unsaved', { defaultValue: 'Unsaved changes' }) : t('helpAdmin.allSaved', { defaultValue: 'All changes saved' })}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {isSourceTab && (
            <Button onClick={() => setPreview(true)}>
              <Eye size={16} className="mr-2" />
              {t('helpAdmin.preview', { defaultValue: 'Preview' })}
            </Button>
          )}
          <Button onClick={saveDraft} disabled={!dirty || busy !== null}>
            {t('helpAdmin.saveDraft', { defaultValue: 'Save draft' })}
          </Button>
          <Button kind="primary" onClick={publish} disabled={busy !== null}>
            {t('helpAdmin.publish', { defaultValue: 'Publish' })}
          </Button>
        </div>
      </div>

      {/* Side by side while the editor keeps a reading width, stacked when the help panel or a small screen takes the room. */}
      <div className="flex flex-wrap items-start gap-6">
        <Panel style={{ flex: '1 1 560px', minWidth: 0 }}>
          <div style={{ padding: '0 24px' }}>
            <LanguageTabs
              idBase={idBase}
              languages={languages}
              active={tab}
              onChange={setTab}
              state={tabState}
              labels={{
                tabs: t('helpAdmin.languages', { defaultValue: 'Languages' }),
                default: t('bannerAdmin.defaultLanguage', { defaultValue: 'default' }),
                missing: t('bannerAdmin.missing', { defaultValue: 'missing' }),
                stale: t('helpAdmin.stale', { defaultValue: 'outdated' })
              }}
            />
          </div>
          <div role="tabpanel" id={`${idBase}-panel`} aria-labelledby={`${idBase}-tab-${tab}`}>
            {!isSourceTab ? (
              <HelpTranslationPanel
                api={api}
                uuid={page.uuid}
                slug={page.slug}
                code={tab}
                name={languages.find(l => l.code === tab)?.name || tab.toUpperCase()}
                state={status[tab]}
                translating={running}
                englishUnpublished={Boolean(sourceCode && status[sourceCode]?.unpublishedChanges) || dirty}
                onTranslate={force => startTranslation([tab], force)}
                refreshKey={refreshKey}
              />
            ) : (
              <>
                <div style={{ padding: '16px 24px 4px' }}>
                  <label htmlFor={titleInputId} className="sr-only">
                    {t('helpAdmin.titleField', { defaultValue: 'Title' })}
                  </label>
                  <input
                    id={titleInputId}
                    value={content.title}
                    maxLength={TITLE_MAX}
                    onChange={e => setContent(tab, { title: e.target.value })}
                    placeholder={t('helpAdmin.titlePlaceholder', { defaultValue: 'Title' })}
                    aria-invalid={tab === defaultCode && errors.title ? true : undefined}
                    className="w-full bg-transparent focus:outline-none"
                    style={{
                      fontSize: 'var(--apb-text-group)',
                      fontWeight: 600,
                      color: 'var(--apb-heading)',
                      background: 'transparent',
                      border: 0,
                      padding: 0,
                      boxShadow: 'none'
                    }}
                  />
                  {tab === defaultCode && errors.title && (
                    <p role="alert" className="text-red-700 dark:text-red-300" style={{ fontSize: '11px' }}>
                      {errors.title}
                    </p>
                  )}
                </div>
                <Suspense fallback={<Loading inline />}>
                  <RichTextEditor
                    docKey={tab}
                    value={content.draftJson || content.draftHtml || null}
                    onChange={(v: EditorValue) => setContent(tab, { draftJson: v.json, draftHtml: v.html })}
                    onUploadImage={file => api.uploadAsset(page.uuid, file)}
                    resolveImage={resolveImage}
                    labelledBy={`${idBase}-tab-${tab}`}
                    placeholder={t('helpAdmin.bodyPlaceholder', { defaultValue: 'Write what somebody on this screen needs to know…' })}
                  />
                </Suspense>
              </>
            )}
          </div>
        </Panel>

        <div className="flex flex-col gap-4" style={{ flex: '1 1 300px', maxWidth: '360px' }}>
          <Panel style={{ padding: '16px' }}>
            <h2 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--apb-heading)', marginBottom: '12px' }}>
              {t('helpAdmin.properties', { defaultValue: 'Properties' })}
            </h2>
            <div className="flex flex-col gap-3">
              <Field label={t('helpAdmin.slug', { defaultValue: 'Address' })} error={errors.slug} hint={`/help/${page.slug || '…'}`}>
                <Input value={page.slug} maxLength={80} onChange={(e: any) => set({ slug: e.target.value.toLowerCase() })} />
              </Field>
              <label className="inline-flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-0.5" checked={page.isDefault} onChange={e => set({ isDefault: e.target.checked })} />
                <span>
                  {t('helpAdmin.general', { defaultValue: 'General help' })}
                  <span className="block" style={{ fontSize: '11px', color: 'var(--apb-muted)' }}>
                    {t('helpAdmin.generalHint', { defaultValue: 'Shown where nothing more specific is assigned.' })}
                  </span>
                </span>
              </label>
              <Assignments value={page.assignments} options={options} error={errors.assignments} onChange={assignments => set({ assignments })} />
            </div>
          </Panel>
          <Panel style={{ padding: '16px' }}>
            <h2 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--apb-heading)', marginBottom: '12px' }}>
              {t('helpAdmin.languages', { defaultValue: 'Languages' })}
            </h2>
            <ul className="flex flex-col gap-2">
              {languages.map(l => {
                const source = l.code === sourceCode;
                const s = source
                  ? ({ ...status[l.code], draft: Boolean(status[l.code]?.draft) || hasDraft(l.code) } as (typeof status)[string])
                  : status[l.code];
                const { tone, word } = languageWord(s, source, running && !source, t);
                return (
                  <li key={l.code} className="flex items-center justify-between gap-2">
                    <button type="button" className="btn-link" onClick={() => setTab(l.code)}>
                      {l.name}
                    </button>
                    <Status tone={tone}>{word}</Status>
                  </li>
                );
              })}
            </ul>
            {languages.length > 1 && (
              <div style={{ marginTop: '12px' }}>
                <Button size="sm" onClick={() => startTranslation()} disabled={running || !published}>
                  {running
                    ? t('helpAdmin.translations.translating', { defaultValue: 'Translating…' })
                    : t('helpAdmin.translations.translateAll', { defaultValue: 'Translate all from English' })}
                </Button>
                <p style={{ fontSize: '11px', color: 'var(--apb-muted)', marginTop: 'var(--apb-space-tight)' }}>
                  {t('helpAdmin.translations.sideHint', {
                    defaultValue: 'Written in English only. Publishing translates the other languages; texts corrected by hand are kept.'
                  })}
                </p>
              </div>
            )}
          </Panel>
        </div>
      </div>

      {preview && (
        <Dialog
          open
          onClose={() => setPreview(false)}
          width="30rem"
          title={t('helpAdmin.previewTitle', { defaultValue: 'Preview' })}
          description={languages.find(l => l.code === tab)?.name}
        >
          {/* The panel's width and the panel's component: what readers will get. */}
          <div style={{ maxWidth: '388px' }}>
            <HelpDocumentView title={content.title || title} html={content.draftHtml || ''} />
          </div>
        </Dialog>
      )}
    </div>
  );
}

function BackLink() {
  const { t } = useTranslation();
  return (
    <Link to="/system/help" className="btn-link" style={{ marginBottom: 'var(--apb-space-group)' }}>
      <ArrowLeft size={14} className="mr-1" />
      {t('helpAdmin.title', { defaultValue: 'Help pages' })}
    </Link>
  );
}

/** Assigned targets as a list, and a search over every app, page and menu entry to add one. */

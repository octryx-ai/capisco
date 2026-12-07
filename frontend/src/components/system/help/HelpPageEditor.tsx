import React, { Suspense, useCallback, useEffect, useId, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import { Eye } from 'lucide-react';
import { CxDialog, CxField, CxFieldGrid } from '../../ui/CxDialog';
import { CxBadge, CxCard, CxEmpty } from '../../ui/CxTable';
import { Loading, PageHeader } from '../../ui/Layout';
import { LanguageTabs } from '../../ui/Tabs';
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
import HelpTranslationPanel, { languageWord, tabMarker, translationDescription } from './HelpTranslationPanel';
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
  const navigate = useNavigate();
  const { t } = useTranslation();
  const api = useHelpApi();
  const confirm = useConfirm() as (o: any) => Promise<boolean>;
  const { getBackendUrl, getApiHeaders } = useAuth() as any;
  const { languages, defaultLanguage } = useContentLanguages();
  const idBase = useId();
  const titleInputId = `${idBase}-title`;
  const slugInputId = `${idBase}-slug`;
  const back = { label: t('helpAdmin.title', { defaultValue: 'Help pages' }), onClick: () => navigate('/system/help') };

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
        <PageHeader title={back.label} breadcrumb={[back]} />
        <CxEmpty>{t('helpAdmin.notFound', { defaultValue: 'This help page no longer exists.' })}</CxEmpty>
      </div>
    );
  }
  if (!page || !languages) return <Loading />;

  // English is the one language that is written; the others are translated from it in the language management.
  const sourceCode = languages.some(l => l.code === SOURCE_LANGUAGE) ? SOURCE_LANGUAGE : defaultCode;
  const isSourceTab = tab === sourceCode;
  const titleError = tab === defaultCode ? errors.title : undefined;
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

  const activeLanguage = languages.find(l => l.code === tab)?.name || tab.toUpperCase();
  const description = isSourceTab
    ? t('helpAdmin.translations.sideHint', {
        defaultValue: 'Written in English only. Publishing translates the other languages; texts corrected by hand are kept.'
      })
    : translationDescription(status[tab], activeLanguage, Boolean(sourceCode && status[sourceCode]?.unpublishedChanges) || dirty, t);

  return (
    <div>
      <PageHeader
        title={title}
        breadcrumb={[back]}
        description={description}
        meta={
          <span className="inline-flex items-center gap-2">
            <CxBadge tone={published ? 'ok' : 'idle'}>
              {published ? t('helpAdmin.state.published', { defaultValue: 'Published' }) : t('helpAdmin.state.draft', { defaultValue: 'Draft' })}
            </CxBadge>
            <span role="status">
              {dirty ? t('helpAdmin.unsaved', { defaultValue: 'Unsaved changes' }) : t('helpAdmin.allSaved', { defaultValue: 'All changes saved' })}
            </span>
          </span>
        }
      >
        {isSourceTab && (
          <button type="button" className="cx-btn" onClick={() => setPreview(true)}>
            <Eye size={14} aria-hidden="true" />
            {t('helpAdmin.preview', { defaultValue: 'Preview' })}
          </button>
        )}
        <button type="button" className="cx-btn" onClick={saveDraft} disabled={!dirty || busy !== null}>
          {t('helpAdmin.saveDraft', { defaultValue: 'Save draft' })}
        </button>
        <button type="button" className="cx-btn cx-btn--primary" onClick={publish} disabled={busy !== null}>
          {t('helpAdmin.publish', { defaultValue: 'Publish' })}
        </button>
      </PageHeader>

      <div className="flex flex-wrap items-start gap-4">
        <div className="min-w-0 flex-[1_1_560px]">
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
          <div role="tabpanel" id={`${idBase}-panel`} aria-labelledby={`${idBase}-tab-${tab}`}>
            {!isSourceTab ? (
              <HelpTranslationPanel
                api={api}
                uuid={page.uuid}
                slug={page.slug}
                code={tab}
                name={activeLanguage}
                state={status[tab]}
                translating={running}
                onTranslate={force => startTranslation([tab], force)}
                refreshKey={refreshKey}
              />
            ) : (
              <CxCard>
                <CxField
                  label={<span id={`${titleInputId}-label`}>{t('helpAdmin.titleField', { defaultValue: 'Title' })}</span>}
                  htmlFor={titleInputId}
                  required={tab === defaultCode}
                  error={titleError && <span id={`${titleInputId}-detail`}>{titleError}</span>}
                  className="mb-3"
                >
                  <input
                    id={titleInputId}
                    className="cx-dlg-input"
                    aria-labelledby={`${titleInputId}-label`}
                    value={content.title}
                    maxLength={TITLE_MAX}
                    onChange={e => setContent(tab, { title: e.target.value })}
                    placeholder={t('helpAdmin.titlePlaceholder', { defaultValue: 'Title' })}
                    aria-required={tab === defaultCode}
                    aria-invalid={Boolean(titleError)}
                    aria-describedby={titleError ? `${titleInputId}-detail` : undefined}
                  />
                </CxField>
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
              </CxCard>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-4" style={{ flex: '1 1 300px', maxWidth: '360px' }}>
          <CxCard title={t('helpAdmin.properties', { defaultValue: 'Properties' })}>
            <CxFieldGrid cols={1}>
              <CxField
                label={t('helpAdmin.slug', { defaultValue: 'Address' })}
                htmlFor={slugInputId}
                error={errors.slug && <span id={`${slugInputId}-detail`}>{errors.slug}</span>}
                help={<span id={`${slugInputId}-detail`}>/help/{page.slug || '…'}</span>}
              >
                <input
                  id={slugInputId}
                  className="cx-dlg-input"
                  aria-invalid={Boolean(errors.slug)}
                  aria-describedby={`${slugInputId}-detail`}
                  value={page.slug}
                  maxLength={80}
                  onChange={e => set({ slug: e.target.value.toLowerCase() })}
                />
              </CxField>
              <CxField help={t('helpAdmin.generalHint', { defaultValue: 'Shown where nothing more specific is assigned.' })}>
                <label className="cx-dlg-check">
                  <input type="checkbox" checked={page.isDefault} onChange={e => set({ isDefault: e.target.checked })} />
                  {t('helpAdmin.general', { defaultValue: 'General help' })}
                </label>
              </CxField>
              <Assignments value={page.assignments} options={options} error={errors.assignments} onChange={assignments => set({ assignments })} />
            </CxFieldGrid>
          </CxCard>
          <CxCard title={t('helpAdmin.languages', { defaultValue: 'Languages' })}>
            <ul className="flex flex-col gap-2">
              {languages.map(l => {
                const source = l.code === sourceCode;
                const s = source
                  ? ({ ...status[l.code], draft: Boolean(status[l.code]?.draft) || hasDraft(l.code) } as (typeof status)[string])
                  : status[l.code];
                const { tone, word } = languageWord(s, source, running && !source, t);
                return (
                  <li key={l.code} className="flex items-center justify-between gap-2">
                    <button type="button" className="cx-btn" onClick={() => setTab(l.code)}>
                      {l.name}
                    </button>
                    <CxBadge tone={tone}>{word}</CxBadge>
                  </li>
                );
              })}
            </ul>
            {languages.length > 1 && (
              <div style={{ marginTop: '12px' }}>
                <button type="button" className="cx-btn" onClick={() => startTranslation()} disabled={running || !published}>
                  {running
                    ? t('helpAdmin.translations.translating', { defaultValue: 'Translating…' })
                    : t('helpAdmin.translations.translateAll', { defaultValue: 'Translate all from English' })}
                </button>
              </div>
            )}
          </CxCard>
        </div>
      </div>

      {preview && (
        <CxDialog
          open
          onClose={() => setPreview(false)}
          size="sm"
          title={t('helpAdmin.previewTitle', { defaultValue: 'Preview' })}
          subtitle={languages.find(l => l.code === tab)?.name}
        >
          {/* The panel's width and the panel's component: what readers will get. */}
          <div style={{ maxWidth: '388px' }}>
            <HelpDocumentView title={content.title || title} html={content.draftHtml || ''} />
          </div>
        </CxDialog>
      )}
    </div>
  );
}

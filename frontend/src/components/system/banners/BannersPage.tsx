import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import { Info, Pencil, Plus, Trash2 } from 'lucide-react';
import { CxDialog, CxDialogSection, CxField, CxFieldGrid } from '../../ui/CxDialog';
import { CxBadge, CxIconButton, CxTableCard } from '../../ui/CxTable';
import { PageHeader } from '../../ui/Layout';
import { LanguageTabs } from '../../ui/Tabs';
import { utcInputToISO } from '../../ui/utcDateTime';
import { useConfirm } from '../../../context/ConfirmContext';
import { useAuth } from '../../../context/AuthContext';
import { cachedGet } from '../../../utils/apiCache';
import { useHelpApi, uiLanguage, errorStatus, type BannerView, type ContentLanguage } from '../../../help/api';
import { useContentLanguages } from '../../../help/useContentLanguages';
import { BannerRow } from '../../../help/BannerStrip';
import './BannersPage.css';
import { KINDS, KIND_TEXT, STATUS_TEXT, TITLE_MAX, MESSAGE_MAX, minuteInput, empty, bannerStatus, validateBanner, filled } from './bannerModel';

export default function BannersPage() {
  const { t, i18n } = useTranslation();
  const lang = uiLanguage(i18n.language);
  const api = useHelpApi();
  const confirm = useConfirm() as (o: any) => Promise<boolean>;
  const { getBackendUrl, getApiHeaders } = useAuth() as any;
  const { languages, defaultLanguage } = useContentLanguages();
  const [banners, setBanners] = useState<BannerView[] | null>(null);
  const [search, setSearch] = useState('');
  const [edited, setEdited] = useState<BannerView | null>(null);
  const [apps, setApps] = useState<{ id: number; name: string }[]>([]);
  const [roles, setRoles] = useState<string[]>([]);

  const load = useCallback(
    () =>
      api
        .listBanners()
        .then(setBanners)
        .catch(() => setBanners([])),
    [api]
  );
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    api
      .targets()
      .then(x => setApps(x.applications))
      .catch(() =>
        cachedGet(`${getBackendUrl()}/api/applications/mine`, getApiHeaders())
          .then((list: any) => setApps(Array.isArray(list) ? list : []))
          .catch(() => {})
      );
    cachedGet(`${getBackendUrl()}/api/roles`, getApiHeaders())
      .then((list: any) =>
        setRoles((Array.isArray(list) ? list : []).map((r: any) => String(r.roleName || r.name || '').replace(/^ROLE_/, '')).filter(Boolean))
      )
      .catch(() => {});
  }, [api, getBackendUrl, getApiHeaders]);

  const appName = (id: number | null) =>
    id == null
      ? t('bannerAdmin.allApps', { defaultValue: 'All apps' })
      : apps.find(a => a.id === id)?.name || t('bannerAdmin.unknownApp', { defaultValue: 'Unknown app' });
  const when = (iso: string | null) => (iso ? new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso)) : null);
  const titleOf = (b: BannerView) => (defaultLanguage && b.texts[defaultLanguage.code]?.title) || Object.values(b.texts)[0]?.title || '';

  const remove = async (b: BannerView) => {
    const ok = await confirm({
      title: t('bannerAdmin.deleteTitle', { defaultValue: 'Delete banner?' }),
      message: t('bannerAdmin.deleteMessage', { defaultValue: '"{{title}}" is removed for everybody.', title: titleOf(b) }),
      danger: true,
      confirmText: t('common.delete', { defaultValue: 'Delete' })
    });
    if (!ok || !b.uuid) return;
    try {
      await api.deleteBanner(b.uuid);
      toast.success(t('bannerAdmin.deleted', { defaultValue: 'Banner deleted' }));
      load();
    } catch {
      toast.error(t('bannerAdmin.deleteFailed', { defaultValue: 'The banner could not be deleted' }));
    }
  };

  const query = search.trim().toLowerCase();
  const rows = (banners || []).filter(b => !query || titleOf(b).toLowerCase().includes(query));

  const openNew = () => setEdited(empty());
  const openEdit = (b: BannerView) => setEdited({ ...b, texts: { ...b.texts } });

  return (
    <div>
      <PageHeader
        title={t('bannerAdmin.title', { defaultValue: 'Banners' })}
        description={t('bannerAdmin.subtitle', { defaultValue: 'Notices shown above the header to everybody, or to one app or role.' })}
        count={banners?.length}
        search={{ value: search, onChange: setSearch, placeholder: t('bannerAdmin.search', { defaultValue: 'Search' }) }}
      >
        <button type="button" className="cx-btn cx-btn--primary" onClick={openNew}>
          <Plus size={13} aria-hidden="true" />
          {t('bannerAdmin.new', { defaultValue: 'New banner' })}
        </button>
      </PageHeader>

      <CxTableCard
        caption={t('bannerAdmin.title', { defaultValue: 'Banners' })}
        columns={[
          { label: t('bannerAdmin.titleField', { defaultValue: 'Title' }), width: '30%' },
          { label: t('bannerAdmin.kindLabel', { defaultValue: 'Kind' }), width: '13%' },
          { label: t('bannerAdmin.period', { defaultValue: 'Period' }), width: '24%' },
          { label: t('bannerAdmin.audience', { defaultValue: 'Audience' }), width: '19%' },
          { label: t('bannerAdmin.statusLabel', { defaultValue: 'Status' }), width: '14%' },
          { label: t('common.actions', { defaultValue: 'Actions' }), align: 'right', hidden: true, width: '88px' }
        ]}
        empty={
          banners === null ? (
            <span role="status">{t('loading', { defaultValue: 'Loading...' })}</span>
          ) : banners.length === 0 ? (
            t('bannerAdmin.none', { defaultValue: 'No banners yet' })
          ) : (
            t('bannerAdmin.noResults', { defaultValue: 'No results' })
          )
        }
        hasRows={rows.length > 0}
      >
        {rows.map(b => {
          const Icon = KINDS.find(k => k.kind === b.kind)?.icon || Info;
          const status = bannerStatus(b);
          const missing = (languages || []).filter(l => !filled(b, l.code)).length;
          const from = when(b.startsAt) || t('bannerAdmin.now', { defaultValue: 'Now' });
          const until = when(b.endsAt) || t('bannerAdmin.open', { defaultValue: 'open' });
          const period = `${from} – ${until}`;
          const roles = b.roles?.length ? b.roles.join(', ') : t('bannerAdmin.allRoles', { defaultValue: 'all roles' });
          const audience = `${appName(b.applicationId)} · ${roles}`;
          const title = titleOf(b);
          return (
            <tr key={b.uuid}>
              <td>
                <button type="button" className="banner-admin-title" title={title} onClick={() => openEdit(b)}>
                  <span className="cx-table__name">{title}</span>
                </button>
                {missing > 0 && (
                  <span className="cx-table__desc block">
                    {t('bannerAdmin.missingLanguages', { defaultValue: '{{count}} language(s) missing', count: missing })}
                  </span>
                )}
              </td>
              <td>
                <span className="banner-admin-kind">
                  <Icon size={13} aria-hidden="true" />
                  {t(`bannerAdmin.kind.${b.kind}`, { defaultValue: KIND_TEXT[b.kind] || b.kind })}
                </span>
              </td>
              <td>
                <div className="banner-admin-cell" title={period}>
                  {period}
                </div>
              </td>
              <td>
                <div className="banner-admin-cell" title={audience}>
                  {audience}
                </div>
              </td>
              <td>
                <CxBadge tone={status === 'ACTIVE' ? 'ok' : status === 'SCHEDULED' ? 'warn' : 'idle'}>
                  {t(`bannerAdmin.status.${status}`, { defaultValue: STATUS_TEXT[status] || status })}
                </CxBadge>
              </td>
              <td className="text-right">
                <div className="cx-table__actions">
                  <CxIconButton
                    label={t('common.edit', { defaultValue: 'Edit' })}
                    icon={<Pencil size={13} aria-hidden="true" />}
                    onClick={() => openEdit(b)}
                  />
                  <CxIconButton
                    label={t('common.delete', { defaultValue: 'Delete' })}
                    icon={<Trash2 size={13} aria-hidden="true" />}
                    onClick={() => remove(b)}
                    danger
                  />
                </div>
              </td>
            </tr>
          );
        })}
      </CxTableCard>

      {edited && languages && (
        <BannerDialog
          banner={edited}
          languages={languages}
          apps={apps}
          roles={roles}
          onClose={() => setEdited(null)}
          onSaved={() => {
            setEdited(null);
            load();
          }}
        />
      )}
    </div>
  );
}

function BannerDialog({
  banner,
  languages,
  apps,
  roles,
  onClose,
  onSaved
}: {
  banner: BannerView;
  languages: ContentLanguage[];
  apps: { id: number; name: string }[];
  roles: string[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = uiLanguage(i18n.language);
  const api = useHelpApi();
  const idBase = useId();
  const defaultCode = languages.find(l => l.isDefault)?.code || languages[0]?.code;
  const [draft, setDraft] = useState<BannerView>(banner);
  const [tab, setTab] = useState<string>(defaultCode || '');
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dismissals, setDismissals] = useState(banner.dismissalCount || 0);

  const set = (patch: Partial<BannerView>) => setDraft(d => ({ ...d, ...patch }));
  const setText = (code: string, patch: Partial<{ title: string; message: string }>) =>
    setDraft(d => ({ ...d, texts: { ...d.texts, [code]: { title: '', message: '', ...d.texts[code], ...patch } } }));
  const errors = useMemo(() => validateBanner(draft, defaultCode, t), [draft, defaultCode, t]);
  const shownErrors = tried ? errors : {};
  const titleError = tab === defaultCode ? shownErrors.title : undefined;
  const maintenance = draft.kind === 'MAINTENANCE';
  const text = draft.texts[tab] || { title: '', message: '' };
  const previewText = filled(draft, tab) ? draft.texts[tab] : (defaultCode && draft.texts[defaultCode]) || text;
  const tabState = Object.fromEntries(languages.map(l => [l.code, filled(draft, l.code) ? null : 'missing']));

  const localHint = (iso: string | null) =>
    iso
      ? t('bannerAdmin.localTime', {
          defaultValue: 'Local: {{time}}',
          time: new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))
        })
      : undefined;

  const save = async () => {
    setTried(true);
    if (Object.keys(errors).length) {
      if (errors.title && defaultCode) setTab(defaultCode);
      return;
    }
    setSaving(true);
    // Only languages somebody wrote in travel; an empty tab is "not translated", not an empty text.
    const texts = Object.fromEntries(
      Object.entries(draft.texts)
        .filter(([, x]) => x.title?.trim())
        .map(([code, x]) => [code, { title: x.title.trim(), message: (x.message || '').trim() }])
    );
    try {
      await api.saveBanner({ ...draft, dismissible: maintenance ? false : draft.dismissible, linkUrl: draft.linkUrl?.trim() || null, texts });
      toast.success(t('bannerAdmin.saved', { defaultValue: 'Banner saved' }));
      onSaved();
    } catch (e: any) {
      const status = errorStatus(e);
      toast.error(
        status === 409
          ? t('bannerAdmin.conflict', { defaultValue: 'Somebody changed this banner in the meantime. Close and open it again.' })
          : e?.response?.data?.error || t('bannerAdmin.saveFailed', { defaultValue: 'The banner could not be saved' })
      );
    } finally {
      setSaving(false);
    }
  };

  const showAgain = async () => {
    if (!draft.uuid) return;
    try {
      await api.resetDismissals(draft.uuid);
      setDismissals(0);
      toast.success(t('bannerAdmin.shownAgain', { defaultValue: 'Shown again to everybody' }));
    } catch {
      toast.error(t('bannerAdmin.saveFailed', { defaultValue: 'The banner could not be saved' }));
    }
  };

  const toggleRole = (role: string) => set({ roles: draft.roles.includes(role) ? draft.roles.filter(r => r !== role) : [...draft.roles, role] });

  return (
    <CxDialog
      open
      onClose={onClose}
      size="md"
      title={draft.uuid ? t('bannerAdmin.edit', { defaultValue: 'Edit banner' }) : t('bannerAdmin.new', { defaultValue: 'New banner' })}
      footer={
        <>
          <button type="button" className="cx-btn" onClick={onClose}>
            {t('common.cancel', { defaultValue: 'Cancel' })}
          </button>
          <button type="button" className="cx-btn cx-btn--primary" onClick={save} disabled={saving}>
            {t('common.save', { defaultValue: 'Save' })}
          </button>
        </>
      }
    >
      {/* What users will see, as they will see it - in the tab being written. */}
      <div aria-label={t('bannerAdmin.preview', { defaultValue: 'Preview' })} role="group" className="banner-admin-preview">
        <BannerRow
          language={lang}
          onDismiss={() => {}}
          banner={{
            kind: draft.kind,
            dismissible: maintenance ? false : draft.dismissible,
            endsAt: draft.endsAt,
            linkUrl: draft.linkUrl,
            title: previewText?.title || t('bannerAdmin.previewTitle', { defaultValue: 'Title' }),
            message: previewText?.message || ''
          }}
        />
      </div>

      <CxDialogSection title={t('bannerAdmin.kindLabel', { defaultValue: 'Kind' })}>
        <div role="radiogroup" aria-label={t('bannerAdmin.kindLabel', { defaultValue: 'Kind' })} className="banner-admin-choices">
          {KINDS.map(({ kind, icon: Icon }) => (
            <button
              key={kind}
              type="button"
              role="radio"
              aria-checked={draft.kind === kind}
              className="cx-btn banner-admin-choice"
              onClick={() => set({ kind, dismissible: kind === 'MAINTENANCE' ? false : draft.kind === 'MAINTENANCE' ? true : draft.dismissible })}
            >
              <Icon size={13} aria-hidden="true" />
              {t(`bannerAdmin.kind.${kind}`, { defaultValue: KIND_TEXT[kind] })}
            </button>
          ))}
        </div>
      </CxDialogSection>

      <CxDialogSection>
        <div>
          <LanguageTabs
            idBase={idBase}
            languages={languages}
            active={tab}
            onChange={setTab}
            state={tabState}
            labels={{
              tabs: t('bannerAdmin.languages', { defaultValue: 'Languages' }),
              default: t('bannerAdmin.defaultLanguage', { defaultValue: 'default' }),
              missing: t('bannerAdmin.missing', { defaultValue: 'missing' }),
              stale: t('helpAdmin.stale', { defaultValue: 'outdated' })
            }}
          />
          <div role="tabpanel" id={`${idBase}-panel`} aria-labelledby={`${idBase}-tab-${tab}`} className="pt-3">
            <CxFieldGrid cols={1}>
              <CxField
                label={t('bannerAdmin.titleField', { defaultValue: 'Title' })}
                htmlFor={`${idBase}-title`}
                required={tab === defaultCode}
                error={titleError && <span id={`${idBase}-title-detail`}>{titleError}</span>}
                help={<span id={`${idBase}-title-detail`}>{text.title.length}/{TITLE_MAX}</span>}
              >
                <input
                  id={`${idBase}-title`}
                  className="cx-dlg-input"
                  aria-required={tab === defaultCode}
                  aria-invalid={Boolean(titleError)}
                  aria-describedby={`${idBase}-title-detail`}
                  value={text.title}
                  maxLength={TITLE_MAX}
                  onChange={e => setText(tab, { title: e.target.value })}
                />
              </CxField>
              <CxField
                label={t('bannerAdmin.message', { defaultValue: 'Message' })}
                htmlFor={`${idBase}-message`}
                error={shownErrors.message && <span id={`${idBase}-message-detail`}>{shownErrors.message}</span>}
                help={<span id={`${idBase}-message-detail`}>{(text.message || '').length}/{MESSAGE_MAX}</span>}
              >
                <textarea
                  id={`${idBase}-message`}
                  className="cx-dlg-input"
                  aria-invalid={Boolean(shownErrors.message)}
                  aria-describedby={`${idBase}-message-detail`}
                  rows={2}
                  maxLength={MESSAGE_MAX}
                  value={text.message || ''}
                  onChange={e => setText(tab, { message: e.target.value })}
                />
              </CxField>
            </CxFieldGrid>
          </div>
        </div>
      </CxDialogSection>

      <CxDialogSection>
        <CxFieldGrid>
          <CxField
            label={t('bannerAdmin.startsAt', { defaultValue: 'Start (UTC)' })}
            htmlFor={`${idBase}-starts`}
            help={
              <span id={`${idBase}-starts-detail`}>
                {localHint(draft.startsAt) || t('bannerAdmin.startsNow', { defaultValue: 'Empty: right away' })}
              </span>
            }
          >
            <input
              id={`${idBase}-starts`}
              className="cx-dlg-input"
              aria-describedby={`${idBase}-starts-detail`}
              {...minuteInput(draft.startsAt)}
              onChange={e => set({ startsAt: utcInputToISO(e.target.value) || null })}
            />
          </CxField>
          <CxField
            label={t('bannerAdmin.endsAt', { defaultValue: 'End (UTC)' })}
            htmlFor={`${idBase}-ends`}
            error={shownErrors.endsAt && <span id={`${idBase}-ends-detail`}>{shownErrors.endsAt}</span>}
            help={
              <span id={`${idBase}-ends-detail`}>
                {localHint(draft.endsAt) || t('bannerAdmin.endsOpen', { defaultValue: 'Empty: until switched off' })}
              </span>
            }
          >
            <input
              id={`${idBase}-ends`}
              className="cx-dlg-input"
              aria-describedby={`${idBase}-ends-detail`}
              aria-invalid={Boolean(shownErrors.endsAt)}
              {...minuteInput(draft.endsAt)}
              onChange={e => set({ endsAt: utcInputToISO(e.target.value) || null })}
            />
          </CxField>
          <CxField label={t('bannerAdmin.app', { defaultValue: 'App' })} htmlFor={`${idBase}-app`}>
            <select
              id={`${idBase}-app`}
              className="cx-dlg-input"
              value={draft.applicationId ?? ''}
              onChange={e => set({ applicationId: e.target.value ? Number(e.target.value) : null })}
            >
              <option value="">{t('bannerAdmin.allApps', { defaultValue: 'All apps' })}</option>
              {apps.map(a => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </CxField>
          <CxField
            label={t('bannerAdmin.link', { defaultValue: 'Link' })}
            htmlFor={`${idBase}-link`}
            error={shownErrors.linkUrl && <span id={`${idBase}-link-detail`}>{shownErrors.linkUrl}</span>}
          >
            <input
              id={`${idBase}-link`}
              className="cx-dlg-input"
              aria-invalid={Boolean(shownErrors.linkUrl)}
              aria-describedby={shownErrors.linkUrl ? `${idBase}-link-detail` : undefined}
              value={draft.linkUrl || ''}
              placeholder="https://… /help/…"
              onChange={e => set({ linkUrl: e.target.value })}
            />
          </CxField>
        </CxFieldGrid>

        {roles.length > 0 && (
          <fieldset className="banner-admin-roles">
            <legend className="banner-admin-legend">
              {t('bannerAdmin.roles', { defaultValue: 'Roles' })}
              <span className="banner-admin-legend__note">
                {' · '}
                {draft.roles.length ? draft.roles.length : t('bannerAdmin.allRoles', { defaultValue: 'all roles' })}
              </span>
            </legend>
            <div className="banner-admin-choices">
              {roles.map(role => (
                <button
                  key={role}
                  type="button"
                  aria-pressed={draft.roles.includes(role)}
                  onClick={() => toggleRole(role)}
                  className="cx-btn banner-admin-choice banner-admin-choice--sm"
                >
                  {role}
                </button>
              ))}
            </div>
          </fieldset>
        )}
      </CxDialogSection>

      <CxDialogSection>
        <label className="cx-dlg-check">
          <input type="checkbox" checked={draft.enabled} onChange={e => set({ enabled: e.target.checked })} />
          {t('bannerAdmin.enabled', { defaultValue: 'Switched on' })}
        </label>
        <label className="cx-dlg-check" style={{ color: maintenance ? 'var(--apb-muted)' : undefined }}>
          <input type="checkbox" checked={!maintenance && draft.dismissible} disabled={maintenance} onChange={e => set({ dismissible: e.target.checked })} />
          {maintenance
            ? t('bannerAdmin.maintenanceStays', { defaultValue: 'Maintenance cannot be closed' })
            : t('bannerAdmin.dismissible', { defaultValue: 'Users can close it' })}
        </label>
        {draft.uuid && dismissals > 0 && (
          <div className="flex items-center gap-2">
            <span className="cx-dlg-field__help">{t('bannerAdmin.dismissedBy', { defaultValue: 'Closed by {{count}} user(s).', count: dismissals })}</span>
            <button type="button" className="cx-btn" onClick={showAgain}>
              {t('bannerAdmin.showAgain', { defaultValue: 'Show again' })}
            </button>
          </div>
        )}
      </CxDialogSection>
    </CxDialog>
  );
}

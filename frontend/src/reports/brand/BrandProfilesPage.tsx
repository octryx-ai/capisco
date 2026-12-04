import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { BrandFont, BrandProfile } from '../model/types';
import { FALLBACK_FONTS, createBrand, deleteBrand, listBrands, listFonts, removeLogo, updateBrand, uploadLogo, type LogoSlot } from '../api/brandApi';
import { listVisibleTenants, type VisibleTenant } from '../api/reportsApi';
import LanguageService from '../../services/LanguageService';
import { ApiError } from '../api/http';
import {
  COLOR,
  COLOR_KEYS,
  DEFAULT_COLORS,
  canManageBrands,
  emptyBrand,
  parsePalette,
  validateBrand,
  validateLogoFile,
  type BrandProblems
} from './brandValidation';
import { BrandPreview } from './BrandPreview';
import '../workspace/workspace.css';
import { LogoField } from './BrandLogoField';

/**
 * Report designs (ADMIN): one standard design and at most one per tenant - logo (PNG/SVG) and a second logo,
 * colours, fonts, footer and confidentiality text per language, live preview. A design applies to its tenant and
 * every tenant below it.
 */
export const BrandProfilesPage: React.FC = () => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const auth = useAuth() as any;
  const admin = canManageBrands(auth?.user?.roles);
  const [brands, setBrands] = useState<BrandProfile[] | null>(null);
  const [fonts, setFonts] = useState<BrandFont[]>(FALLBACK_FONTS);
  const [tenants, setTenants] = useState<VisibleTenant[]>([]);
  const [draft, setDraft] = useState<BrandProfile | null>(null);
  const [problems, setProblems] = useState<BrandProblems>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const language = (i18n.resolvedLanguage || i18n.language || 'en').split('-')[0];
  // English plus every language registered in the i18n module (and any a stored design already carries).
  const [registered, setRegistered] = useState<string[]>([]);
  useEffect(() => {
    LanguageService.getActiveLanguages()
      .then((list: any[]) => setRegistered((list || []).map(l => String(l?.languageCode || '')).filter(Boolean)))
      .catch(() => setRegistered([]));
  }, []);
  const langs = useMemo(() => {
    const stored = draft ? [...Object.keys(draft.footerText || {}), ...Object.keys(draft.confidentialityText || {})] : [];
    return Array.from(new Set(['en', ...registered, language, ...stored].filter(Boolean)));
  }, [registered, language, draft]);

  const load = useCallback(async (select?: string) => {
    try {
      const list = await listBrands();
      setBrands(list);
      const pick = list.find(b => b.uuid === select) || (select === undefined ? list.find(b => b.isDefault) || list[0] : undefined);
      if (pick) setDraft(JSON.parse(JSON.stringify(pick)));
    } catch (e: any) {
      setBrands([]);
      setError(e?.message || String(e));
    }
  }, []);

  useEffect(() => {
    if (!admin) return;
    void load();
    listFonts()
      .then(list => {
        if (Array.isArray(list) && list.length) setFonts(list);
      })
      .catch(() => {
        /* shipped list */
      });
    listVisibleTenants()
      .then(setTenants)
      .catch(() => setTenants([]));
  }, [admin, load]);

  const tenantName = useMemo(() => new Map(tenants.map(tn => [String(tn.id), tn.name])), [tenants]);

  if (!admin) {
    return (
      <div className="rb" style={{ display: 'block', height: 'auto', background: 'transparent' }}>
        <div className="rb-page">
          <p className="rb-notice rb-notice--error" role="alert">
            {t('reports.brand.adminOnly', { defaultValue: 'Report designs are maintained by administrators.' })}
          </p>
        </div>
      </div>
    );
  }

  const set = (patch: Partial<BrandProfile>) => {
    if (draft) {
      setDraft({ ...draft, ...patch });
      setSaved(null);
    }
  };
  const setColor = (key: string, value: string) => draft && set({ colors: { ...draft.colors, [key]: value } });
  const setText = (field: 'footerText' | 'confidentialityText', lang: string, value: string) =>
    draft && set({ [field]: { ...(draft[field] || {}), [lang]: value } } as any);

  const problemText = (key: string) => (problems[key] ? t(`reports.brand.problem.${problems[key]}`, { defaultValue: problems[key] }) : null);

  const save = async () => {
    if (!draft) return;
    const found = validateBrand(draft);
    setProblems(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    setError(null);
    try {
      const result = draft.uuid ? await updateBrand(draft) : await createBrand(draft);
      setSaved(t('reports.brand.saved', { defaultValue: 'Saved.' }));
      await load(result.uuid);
    } catch (e: any) {
      const err = e as ApiError;
      if (err?.code === 'report.brand.stale')
        setError(t('reports.brand.stale', { defaultValue: 'Someone else changed this design. Reload it and apply your change again.' }));
      else if (err?.code === 'report.brand.tenantTaken') setError(t('reports.brand.tenantTaken', { defaultValue: 'This tenant already has a design.' }));
      else if (err?.code === 'report.brand.invalid' && Array.isArray(err.body?.problems))
        setError(err.body.problems.map((p: any) => p?.message || p?.field || JSON.stringify(p)).join(' · '));
      else setError(err?.message || String(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!draft?.uuid || draft.isDefault) return;
    setBusy(true);
    try {
      await deleteBrand(draft.uuid);
      setDraft(null);
      await load();
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setBusy(false);
    }
  };

  const onLogo = async (slot: LogoSlot, file: File | undefined) => {
    if (!draft || !file) return;
    const problem = validateLogoFile(file);
    if (problem) {
      setProblems({ ...problems, [slot]: problem });
      return;
    }
    if (!draft.uuid) {
      setError(t('reports.brand.saveFirst', { defaultValue: 'Save the design first, then add its logo.' }));
      return;
    }
    setBusy(true);
    try {
      const result = await uploadLogo(draft.uuid, slot, file);
      setDraft({ ...draft, logo: result.logo, logo2: result.logo2, revision: result.revision });
      setProblems(({ [slot]: _, ...rest }) => rest);
    } catch (e: any) {
      const err = e as ApiError;
      setError(
        err?.code === 'report.brand.logoInvalid'
          ? t('reports.brand.problem.logoInvalid', { defaultValue: 'The server refused this image (PNG or SVG, max. 1 MB, max. 4000 x 4000 px).' })
          : err?.message || String(e)
      );
    } finally {
      setBusy(false);
    }
  };

  const dropLogo = async (slot: LogoSlot) => {
    if (!draft?.uuid) return;
    setBusy(true);
    try {
      const result = await removeLogo(draft.uuid, slot);
      setDraft({ ...draft, logo: result.logo, logo2: result.logo2, revision: result.revision });
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rb rb--list">
      <div className="rb-page">
        <div className="rb-list-header">
          <div className="rb-list-header__copy">
            <div className="rb-list-header__title">
              <button
                type="button"
                className="rb-btn rb-btn--icon"
                onClick={() => navigate('/reports')}
                aria-label={t('reports.builder.back', { defaultValue: 'All reports' })}
              >
                <ArrowLeft size={13} />
              </button>
              <h1>{t('reports.brand.title', { defaultValue: 'Report designs' })}</h1>
              {brands !== null && <span className="rb-count">{brands.length}</span>}
            </div>
            <p>
              {t('reports.brand.description', {
                defaultValue:
                  'Define once, use in every report: a standard design and, if wanted, one per tenant. A report for a tenant takes its design automatically - the design applies to the tenant and its sub-tenants.'
              })}
            </p>
          </div>
          <div className="rb-list-header__actions">
            <button
              type="button"
              className="rb-btn rb-btn--primary"
              onClick={() => {
                setDraft(emptyBrand());
                setProblems({});
                setSaved(null);
              }}
            >
              <Plus size={13} /> {t('reports.brand.new', { defaultValue: 'New design' })}
            </button>
          </div>
        </div>
        {error && (
          <p className="rb-notice rb-notice--error" role="alert">
            {error}
          </p>
        )}
        {brands === null ? (
          <div className="rb-table-card">
            <p className="rb-empty-state rb-status" role="status">
              {t('reports.brand.loading', { defaultValue: 'Loading designs...' })}
            </p>
          </div>
        ) : (
          <div className="rb-table-card">
            <table className="rb-table">
              <thead>
                <tr>
                  <th scope="col">{t('reports.brand.name', { defaultValue: 'Design' })}</th>
                  <th scope="col">{t('reports.brand.appliesTo', { defaultValue: 'Applies to' })}</th>
                  <th scope="col">{t('reports.brand.font', { defaultValue: 'Font' })}</th>
                  <th scope="col">{t('reports.brand.logo', { defaultValue: 'Logo' })}</th>
                </tr>
              </thead>
              <tbody>
                {brands.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="rb-cell-muted" style={{ textAlign: 'center', padding: '20px 14px' }}>
                      {t('reports.brand.new', { defaultValue: 'New design' })}
                    </td>
                  </tr>
                ) : (
                  brands.map(b => (
                    <tr key={b.uuid} aria-selected={draft?.uuid === b.uuid}>
                      <td>
                        <button
                          type="button"
                          className="rb-btn"
                          onClick={() => {
                            setDraft(JSON.parse(JSON.stringify(b)));
                            setProblems({});
                            setSaved(null);
                          }}
                        >
                          {b.name}
                        </button>
                        {b.isDefault && (
                          <span className="rb-pill" style={{ marginLeft: 8 }}>
                            {t('reports.brand.default', { defaultValue: 'Standard' })}
                          </span>
                        )}
                      </td>
                      <td>
                        {b.tenantId == null
                          ? t('reports.brand.allTenants', { defaultValue: 'All tenants without their own design' })
                          : t('reports.brand.tenantAndBelow', {
                              defaultValue: '{{name}} and sub-tenants',
                              name: b.tenantName || tenantName.get(String(b.tenantId)) || b.tenantId
                            })}
                      </td>
                      <td className="rb-cell-muted">{fonts.find(f => f.key === b.font)?.label || b.font || '–'}</td>
                      <td className="rb-cell-muted">
                        {b.logo ? '✓' : '–'}
                        {b.logo2 ? ' + 2' : ''}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {draft && (
          <div className="rb-brand">
            <div>
              <h2 style={{ margin: 0, fontSize: 16 }}>
                {t('reports.brand.editTitle', {
                  defaultValue: 'Report design · {{name}}',
                  name: draft.name || t('reports.brand.new', { defaultValue: 'New design' })
                })}
              </h2>
              <label className="rb-field">
                <span>{t('reports.brand.name', { defaultValue: 'Design' })}</span>
                <input type="text" value={draft.name} maxLength={80} aria-invalid={!!problems.name} onChange={e => set({ name: e.target.value })} />
                {problemText('name') && <span className="rb-err">{problemText('name')}</span>}
              </label>
              <label className="rb-field">
                <span>{t('reports.brand.appliesTo', { defaultValue: 'Applies to' })}</span>
                <select
                  value={draft.tenantId == null ? '' : String(draft.tenantId)}
                  disabled={!!draft.uuid}
                  onChange={e => set({ tenantId: e.target.value === '' ? null : Number(e.target.value) })}
                >
                  <option value="">{t('reports.brand.standardOption', { defaultValue: 'Standard (all tenants without their own design)' })}</option>
                  {tenants.map(tn => (
                    <option key={tn.id} value={tn.id}>
                      {t('reports.brand.tenantAndBelow', { defaultValue: '{{name}} and sub-tenants', name: tn.name })}
                    </option>
                  ))}
                </select>
                {draft.uuid && (
                  <span className="rb-hint">{t('reports.brand.tenantFixed', { defaultValue: 'The tenant is fixed once the design exists.' })}</span>
                )}
              </label>

              {(['logo', 'logo2'] as LogoSlot[]).map(slot => (
                <LogoField
                  key={slot}
                  slot={slot}
                  brand={draft}
                  busy={busy}
                  problem={problemText(slot)}
                  onFile={file => void onLogo(slot, file)}
                  onRemove={() => void dropLogo(slot)}
                />
              ))}

              <span className="rb-lbl">{t('reports.brand.colors', { defaultValue: 'Colours' })}</span>
              <div className="rb-swatches">
                {COLOR_KEYS.map(key => (
                  <label key={key} className="rb-swatch">
                    <input
                      type="color"
                      value={COLOR.test(draft.colors?.[key] || '') ? draft.colors[key] : (DEFAULT_COLORS as any)[key]}
                      onChange={e => setColor(key, e.target.value)}
                      aria-label={t(`reports.brand.color.${key}`, { defaultValue: key })}
                    />
                    <span>{t(`reports.brand.color.${key}`, { defaultValue: key })}</span>
                  </label>
                ))}
              </div>
              <label className="rb-field">
                <span>{t('reports.brand.palette', { defaultValue: 'Chart colours (up to 12, #rrggbb, comma separated)' })}</span>
                <input
                  type="text"
                  value={(draft.colors?.chartPalette || []).join(', ')}
                  aria-invalid={!!problems['colors.chartPalette']}
                  onChange={e => set({ colors: { ...draft.colors, chartPalette: parsePalette(e.target.value) } })}
                />
                {problemText('colors.chartPalette') && <span className="rb-err">{problemText('colors.chartPalette')}</span>}
              </label>

              <div className="rb-margins" style={{ gridTemplateColumns: '1fr 1fr' }}>
                <label>
                  {t('reports.brand.font', { defaultValue: 'Font' })}
                  <select value={draft.font || 'system-sans'} onChange={e => set({ font: e.target.value })}>
                    {fonts.map(f => (
                      <option key={f.key} value={f.key}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t('reports.brand.headingFont', { defaultValue: 'Headings' })}
                  <select value={draft.headingFont || draft.font || 'system-sans'} onChange={e => set({ headingFont: e.target.value })}>
                    {fonts.map(f => (
                      <option key={f.key} value={f.key}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {(['footerText', 'confidentialityText'] as const).map(field => (
                <fieldset key={field} style={{ border: 0, padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <legend className="rb-lbl" style={{ padding: 0 }}>
                    {field === 'footerText'
                      ? t('reports.brand.footerText', { defaultValue: 'Footer text' })
                      : t('reports.brand.confidentialityText', { defaultValue: 'Confidentiality line' })}
                  </legend>
                  {langs.map(lang => (
                    <label key={lang} className="rb-row">
                      <span style={{ width: 28, fontFamily: 'IBM Plex Mono, monospace' }}>{lang.toUpperCase()}</span>
                      <input
                        type="text"
                        style={{ flex: 1 }}
                        maxLength={300}
                        value={draft[field]?.[lang] || ''}
                        onChange={e => setText(field, lang, e.target.value)}
                      />
                    </label>
                  ))}
                </fieldset>
              ))}

              <div className="rb-row" style={{ justifyContent: 'flex-start' }}>
                <button type="button" className="rb-btn rb-btn--primary" onClick={() => void save()} disabled={busy}>
                  {t('reports.toolbar.save', { defaultValue: 'Save' })}
                </button>
                {draft.uuid && !draft.isDefault && (
                  <button type="button" className="rb-btn rb-btn--danger" onClick={() => void remove()} disabled={busy}>
                    <Trash2 size={13} /> {t('reports.brand.delete', { defaultValue: 'Delete design' })}
                  </button>
                )}
                {saved && (
                  <span className="rb-ok" role="status">
                    {saved}
                  </span>
                )}
              </div>
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: 16 }}>{t('reports.brand.preview', { defaultValue: 'Preview' })}</h2>
              <BrandPreview brand={draft} fonts={fonts} language={language} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default BrandProfilesPage;

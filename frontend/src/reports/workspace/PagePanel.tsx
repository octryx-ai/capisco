import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { BrandProfile, Margins, ReportSettings } from '../model/types';
import { PAPER_FORMATS } from '../model/paper';
import { CHART_WIDGET_TYPES } from '../blocks/registry';
import { listBrands } from '../api/brandApi';
import { ParameterEditor } from './ParameterEditor';
import type { ReportCheck } from '../api/reportsApi';

interface Props {
  report: ReportSettings;
  onChange: (next: ReportSettings) => void;
  isAdmin: boolean;
  brand: BrandProfile | null;
  check: ReportCheck | null;
  onOpenCheck: () => void;
}

const MARGIN_KEYS: (keyof Margins)[] = ['top', 'right', 'bottom', 'left'];

/** "Page": paper, margins, design, first page, contents, breaks, parameters, check summary. */
export const PagePanel: React.FC<Props> = ({ report, onChange, isAdmin, brand, check, onOpenCheck }) => {
  const { t } = useTranslation();
  const [brands, setBrands] = useState<BrandProfile[] | null>(null);
  useEffect(() => {
    if (!isAdmin) return;
    listBrands()
      .then(setBrands)
      .catch(() => setBrands([]));
  }, [isAdmin]);

  const set = (patch: Partial<ReportSettings>) => onChange({ ...report, ...patch });
  const chartsNeverSplit = report.breaks.avoidSplit.includes('chart');
  const setChartsNeverSplit = (on: boolean) => {
    const others = report.breaks.avoidSplit.filter(type => type !== 'chart' && (!CHART_WIDGET_TYPES.includes(type) || ['stat', 'bignumber'].includes(type)));
    set({ breaks: { ...report.breaks, avoidSplit: on ? ['chart', ...others] : others } });
  };

  return (
    <div className="rb-field" style={{ gap: 8 }}>
      <span className="rb-lbl">{t('reports.page.format', { defaultValue: 'Format' })}</span>
      <label className="rb-row">
        <span>{t('reports.page.paper', { defaultValue: 'Paper' })}</span>
        <select value={report.paper.size} onChange={e => set({ paper: { ...report.paper, size: e.target.value as any } })}>
          {PAPER_FORMATS.map(f => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
      </label>
      <label className="rb-row">
        <span>{t('reports.page.orientation', { defaultValue: 'Orientation' })}</span>
        <select value={report.paper.orientation} onChange={e => set({ paper: { ...report.paper, orientation: e.target.value as any } })}>
          <option value="portrait">{t('reports.page.portrait', { defaultValue: 'Portrait' })}</option>
          <option value="landscape">{t('reports.page.landscape', { defaultValue: 'Landscape' })}</option>
        </select>
      </label>
      <fieldset className="rb-margins" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="rb-hint" style={{ gridColumn: '1 / -1', padding: 0 }}>
          {t('reports.page.margins', { defaultValue: 'Margins (mm) - header and footer sit inside the top and bottom margin' })}
        </legend>
        {MARGIN_KEYS.map(key => (
          <label key={key}>
            {t(`reports.page.margin.${key}`, { defaultValue: key })}
            <input
              type="number"
              min={0}
              max={50}
              value={report.paper.margins[key]}
              onChange={e =>
                set({ paper: { ...report.paper, margins: { ...report.paper.margins, [key]: Math.min(50, Math.max(0, Number(e.target.value) || 0)) } } })
              }
            />
          </label>
        ))}
      </fieldset>

      <span className="rb-lbl">{t('reports.page.design', { defaultValue: 'Design' })}</span>
      <label className="rb-field">
        <span>{t('reports.page.title', { defaultValue: 'Report title' })}</span>
        <input type="text" value={report.title || ''} onChange={e => set({ title: e.target.value })} />
      </label>
      <label className="rb-row">
        <span>{t('reports.page.brand', { defaultValue: 'Report design' })}</span>
        <select value={report.brand.profile} onChange={e => set({ brand: { ...report.brand, profile: e.target.value } })}>
          <option value="auto">{t('reports.page.brandAuto', { defaultValue: 'Automatic (of the tenant)' })}</option>
          {(brands || []).map(b => (
            <option key={b.uuid} value={b.uuid}>
              {b.name}
            </option>
          ))}
          {report.brand.profile !== 'auto' && !(brands || []).some(b => b.uuid === report.brand.profile) && (
            <option value={report.brand.profile}>{report.brand.profile}</option>
          )}
        </select>
      </label>
      <span className="rb-hint">
        {brand
          ? t('reports.page.brandNow', { defaultValue: 'Shown now: {{name}}', name: brand.name })
          : t('reports.page.brandNone', { defaultValue: 'No report design reachable - Capisco standard colours.' })}
      </span>
      <label className="rb-row">
        <span>{t('reports.page.firstPage', { defaultValue: 'First page' })}</span>
        <select value={report.firstPage} onChange={e => set({ firstPage: e.target.value as any })}>
          <option value="normal">{t('reports.page.firstNormal', { defaultValue: 'Normal page' })}</option>
          <option value="cover">{t('reports.page.firstCover', { defaultValue: 'Title page' })}</option>
        </select>
      </label>
      {report.firstPage === 'cover' && (
        <span className="rb-hint">{t('reports.page.coverHint', { defaultValue: 'The title page shows the first section, without header and footer.' })}</span>
      )}

      <span className="rb-lbl">{t('reports.page.toc', { defaultValue: 'Table of contents' })}</span>
      <label className="rb-check">
        <input type="checkbox" checked={report.toc.enabled} onChange={e => set({ toc: { ...report.toc, enabled: e.target.checked } })} />
        {t('reports.page.tocEnabled', { defaultValue: 'Contents at the start (or where the contents block is)' })}
      </label>
      <label className="rb-row">
        <span>{t('reports.page.tocDepth', { defaultValue: 'Heading levels' })}</span>
        <select value={report.toc.depth} onChange={e => set({ toc: { ...report.toc, depth: Number(e.target.value) } })}>
          {[1, 2, 3].map(n => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>

      <span className="rb-lbl">{t('reports.page.breaks', { defaultValue: 'Page breaks' })}</span>
      <label className="rb-check">
        <input
          type="checkbox"
          checked={report.breaks.repeatTableHeader}
          onChange={e => set({ breaks: { ...report.breaks, repeatTableHeader: e.target.checked } })}
        />
        {t('reports.page.repeatHeader', { defaultValue: 'Repeat table header' })}
      </label>
      <label className="rb-check">
        <input type="checkbox" checked={chartsNeverSplit} onChange={e => setChartsNeverSplit(e.target.checked)} />
        {t('reports.page.chartsNeverSplit', { defaultValue: 'Never split charts' })}
      </label>
      <label className="rb-check">
        <input
          type="checkbox"
          checked={report.breaks.headingKeepWithNext}
          onChange={e => set({ breaks: { ...report.breaks, headingKeepWithNext: e.target.checked } })}
        />
        {t('reports.page.keepWithNext', { defaultValue: 'Keep headings with what follows' })}
      </label>
      <div className="rb-margins" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <label>
          {t('reports.page.orphans', { defaultValue: 'Min. lines at page end' })}
          <input
            type="number"
            min={1}
            max={5}
            value={report.breaks.orphans}
            onChange={e => set({ breaks: { ...report.breaks, orphans: Math.min(5, Math.max(1, Number(e.target.value) || 1)) } })}
          />
        </label>
        <label>
          {t('reports.page.widows', { defaultValue: 'Min. lines at page start' })}
          <input
            type="number"
            min={1}
            max={5}
            value={report.breaks.widows}
            onChange={e => set({ breaks: { ...report.breaks, widows: Math.min(5, Math.max(1, Number(e.target.value) || 1)) } })}
          />
        </label>
      </div>

      <span className="rb-lbl">{t('reports.page.parameters', { defaultValue: 'Parameters' })}</span>
      <ParameterEditor parameters={report.parameters} onChange={parameters => set({ parameters })} />

      <span className="rb-lbl">{t('reports.page.check', { defaultValue: 'Check' })}</span>
      {check ? (
        <dl className="rb-kv">
          <dt>{t('reports.check.personalData', { defaultValue: 'Personal data' })}</dt>
          <dd className={check.personalData === 'none' ? 'rb-ok' : check.personalData === 'present' ? 'rb-bad' : 'rb-warn'}>
            {t(`reports.check.personal.${check.personalData}`, { defaultValue: check.personalData })}
          </dd>
          <dt>{t('reports.check.tenantScope', { defaultValue: 'Tenant scope' })}</dt>
          <dd className={check.tenantScoped ? 'rb-ok' : 'rb-bad'}>{t(`reports.check.scope.${check.tenantScope}`, { defaultValue: check.tenantScope })}</dd>
        </dl>
      ) : (
        <span className="rb-hint">{t('reports.page.checkNotRun', { defaultValue: 'Not checked yet.' })}</span>
      )}
      <button type="button" className="rb-btn" onClick={onOpenCheck}>
        {t('reports.toolbar.check', { defaultValue: 'Check report' })}
      </button>
    </div>
  );
};

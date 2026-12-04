import React from 'react';
import { useTranslation } from 'react-i18next';
import type { BrandFont, BrandProfile } from '../model/types';
import { effectiveColors } from './brandValidation';
import { fontFamily } from '../api/brandApi';
import { localized } from '../pagination/counters';
import { useAssetUrl } from './AssetImage';

/** A miniature report page in the design: header with logo, title, KPIs, a bar strip, footer with page x of y. */
export const BrandPreview: React.FC<{ brand: BrandProfile; fonts?: BrandFont[]; language: string; logoPreview?: string | null }> = ({
  brand,
  fonts,
  language,
  logoPreview
}) => {
  const { t } = useTranslation();
  const c = effectiveColors(brand);
  const font = fontFamily(brand.font || 'ibm-plex-sans', fonts);
  const heading = fontFamily(brand.headingFont || brand.font || 'ibm-plex-serif', fonts);
  const stored = useAssetUrl(brand.logo);
  const logo = logoPreview || stored;
  const palette = c.chartPalette.length ? c.chartPalette : [c.primary, c.accent, '#6b7c93', '#2e8b57'];
  const bars = [62, 48, 75, 40, 88, 57, 70];
  return (
    <div className="rb-mini" style={{ fontFamily: font, color: c.text }} aria-label={t('reports.brand.preview', { defaultValue: 'Preview' })} role="img">
      <div className="rb-mini__head" style={{ borderBottom: `2px solid ${c.primary}` }}>
        {logo ? (
          <img src={logo} alt="" style={{ height: 22, maxWidth: 130, objectFit: 'contain' }} />
        ) : (
          <b style={{ color: c.primary }}>{brand.name || 'Logo'}</b>
        )}
        <span style={{ color: c.text, opacity: 0.72 }}>{t('reports.brand.previewSub', { defaultValue: 'Monthly report · October 2026' })}</span>
      </div>
      <b style={{ fontFamily: heading, fontSize: 16, color: c.heading }}>{t('reports.brand.previewTitle', { defaultValue: 'Sales overview October 2026' })}</b>
      <div className="rb-mini__kpis">
        {[
          ['1.84 M', t('reports.brand.previewKpi1', { defaultValue: 'Orders' })],
          ['412', t('reports.brand.previewKpi2', { defaultValue: 'Returns' })],
          ['318,400', t('reports.brand.previewKpi3', { defaultValue: 'Revenue' })]
        ].map(([v, l]) => (
          <div key={l} style={{ borderColor: c.border, background: c.surface }}>
            <span>{l}</span>
            <b style={{ color: c.heading }}>{v}</b>
          </div>
        ))}
      </div>
      <svg viewBox="0 0 280 60" width="100%" height="60" aria-hidden="true">
        {bars.map((h, i) => (
          <rect key={i} x={8 + i * 38} y={60 - h * 0.6} width={24} height={h * 0.6} rx={2} fill={palette[i % palette.length]} />
        ))}
      </svg>
      <span>{t('reports.brand.previewText', { defaultValue: 'Figures, charts and tables take the colours of the design.' })}</span>
      <div className="rb-mini__foot" style={{ borderTopColor: c.border }}>
        <span>
          {localized(brand.footerText, language) ||
            localized(brand.confidentialityText, language) ||
            t('report.block.confidentialityDefault', { defaultValue: 'Confidential' })}
        </span>
        <span>{t('report.block.pageOfPages', { defaultValue: 'Page {{page}} of {{pages}}', page: 1, pages: 4 })}</span>
      </div>
    </div>
  );
};

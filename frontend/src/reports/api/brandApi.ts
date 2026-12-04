import type { BrandFont, BrandProfile } from '../model/types';
import { requestJson, uploadFile } from './http';

/** Report designs. Maintenance ADMIN only; `effective` and the fonts for every user. */

const BASE = '/api/reports/brands';

export const listBrands = () => requestJson<BrandProfile[]>('GET', BASE);
export const getBrand = (uuid: string) => requestJson<BrandProfile>('GET', `${BASE}/${encodeURIComponent(uuid)}`);

/** Body: the fields without uuid, logo*, revision, isDefault, tenantName. */
export const brandBody = (brand: BrandProfile, withRevision: boolean) => ({
  name: brand.name,
  tenantId: brand.tenantId ?? null,
  colors: brand.colors,
  font: brand.font,
  headingFont: brand.headingFont,
  footerText: brand.footerText || {},
  confidentialityText: brand.confidentialityText || {},
  ...(withRevision ? { revision: brand.revision } : {})
});

export const createBrand = (brand: BrandProfile) => requestJson<BrandProfile>('POST', BASE, brandBody(brand, false));

export const updateBrand = (brand: BrandProfile) => {
  const body = brandBody(brand, true);
  // tenantId is fixed after creation
  delete (body as any).tenantId;
  return requestJson<BrandProfile>('PUT', `${BASE}/${encodeURIComponent(String(brand.uuid))}`, body);
};

export const deleteBrand = (uuid: string) => requestJson<void>('DELETE', `${BASE}/${encodeURIComponent(uuid)}`);

export type LogoSlot = 'logo' | 'logo2';

export const uploadLogo = (uuid: string, slot: LogoSlot, file: File) => uploadFile<BrandProfile>(`${BASE}/${encodeURIComponent(uuid)}/logo?slot=${slot}`, file);

export const removeLogo = (uuid: string, slot: LogoSlot) => requestJson<BrandProfile>('DELETE', `${BASE}/${encodeURIComponent(uuid)}/logo?slot=${slot}`);

/** The design a report for this tenant takes (no tenant: own tenant, else standard). */
export const effectiveBrand = (tenantId?: number | string | null) =>
  requestJson<BrandProfile>(
    'GET',
    `${BASE}/effective${tenantId !== undefined && tenantId !== null && tenantId !== '' ? `?tenantId=${encodeURIComponent(String(tenantId))}` : ''}`
  );

export const listFonts = () => requestJson<BrandFont[]>('GET', `${BASE}/fonts`);

/** The fonts the frontend ships (the renderer has no internet); the server's list decides which are offered. */
export const FALLBACK_FONTS: BrandFont[] = [
  { key: 'system-sans', label: 'System Sans', cssFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
  { key: 'ibm-plex-sans', label: 'IBM Plex Sans', cssFamily: '"IBM Plex Sans", system-ui, sans-serif' },
  { key: 'ibm-plex-serif', label: 'IBM Plex Serif', cssFamily: '"IBM Plex Serif", Georgia, serif' },
  { key: 'ibm-plex-mono', label: 'IBM Plex Mono', cssFamily: '"IBM Plex Mono", ui-monospace, Menlo, monospace' }
];

export const fontFamily = (key: string | undefined, fonts: BrandFont[] = FALLBACK_FONTS): string =>
  (fonts.find(f => f.key === key) || FALLBACK_FONTS.find(f => f.key === key) || FALLBACK_FONTS[0]).cssFamily;

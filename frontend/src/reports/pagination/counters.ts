import type { BrandProfile, HeaderFooterBlock, ReportParameter } from '../model/types';
import { parameterFor } from '../params/reportParams';
import { dateLocale } from '../../utils/intlLocale';
import { browserTimeZone } from '../../utils/timeZones';
import type { TFunc } from '../../utils/translateFunction';

/**
 * What a header / footer block shows on one page:
 * page x of y, title, period, tenant, created at, confidentiality, legal text, logos.
 */

export interface PageValues {
  /** 1-based, counting a cover page. */
  page: number;
  pages: number;
}

export interface RunningContext {
  title: string;
  language: string;
  parameters: Record<string, any>;
  definitions: ReportParameter[];
  brand?: BrandProfile | null;
  /** ISO instant. */
  generatedAt: string;
  /** i18n: the report.block.* texts. */
  t: TFunc;
}

export type BlockContent = { kind: 'text'; text: string } | { kind: 'logo'; asset: BrandProfile['logo']; height: number; alt: string };

/** A localized design text: the report's language, else English, else the first one. */
export const localized = (texts: Record<string, string> | undefined | null, language: string): string => {
  if (!texts || typeof texts !== 'object') return '';
  const lang = (language || 'en').split('-')[0];
  return texts[lang] || texts.en || Object.values(texts)[0] || '';
};

/** "01.11.2026, 06:00" in the given zone, default the browser's (format dateTime), or "01.11.2026" (date). */
export const zonedDate = (iso: string, language: string, format: 'date' | 'dateTime' = 'dateTime', timeZone: string = browserTimeZone()): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const locale = dateLocale(language);
  return new Intl.DateTimeFormat(locale, {
    timeZone,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    ...(format === 'dateTime' ? { hour: '2-digit', minute: '2-digit', hour12: false } : {})
  }).format(date);
};

export const blockContent = (block: HeaderFooterBlock, ctx: RunningContext, page: PageValues): BlockContent => {
  const { t } = ctx;
  switch (block.type) {
    case 'logo':
    case 'logo2': {
      const asset = block.type === 'logo' ? ctx.brand?.logo : ctx.brand?.logo2;
      const height = Number(block.height);
      return { kind: 'logo', asset: asset || null, height: Number.isFinite(height) && height > 0 ? Math.min(40, height) : 8, alt: ctx.brand?.name || '' };
    }
    case 'title':
      return { kind: 'text', text: ctx.title };
    case 'text':
      return { kind: 'text', text: typeof block.text === 'string' ? block.text : '' };
    case 'period': {
      const param = parameterFor(ctx.definitions, 'period', block.parameter);
      return { kind: 'text', text: param ? String(ctx.parameters?.[param.name]?.label ?? '') : '' };
    }
    case 'tenant': {
      const param = parameterFor(ctx.definitions, 'tenant', block.parameter);
      return { kind: 'text', text: param ? String(ctx.parameters?.[param.name]?.name ?? '') : '' };
    }
    case 'pageNumber':
      return {
        kind: 'text',
        text:
          block.format === 'page'
            ? t('report.block.page', { defaultValue: 'Page {{page}}', page: page.page })
            : t('report.block.pageOfPages', { defaultValue: 'Page {{page}} of {{pages}}', page: page.page, pages: page.pages })
      };
    case 'generatedAt':
      return {
        kind: 'text',
        text: t('report.block.generatedAt', {
          defaultValue: 'Created {{date}}',
          date: zonedDate(ctx.generatedAt, ctx.language, block.format === 'date' ? 'date' : 'dateTime')
        })
      };
    case 'confidentiality':
      return {
        kind: 'text',
        text:
          (typeof block.text === 'string' && block.text) ||
          localized(ctx.brand?.confidentialityText, ctx.language) ||
          t('report.block.confidentialityDefault', { defaultValue: 'Confidential' })
      };
    case 'legal':
      return { kind: 'text', text: localized(ctx.brand?.footerText, ctx.language) };
    default:
      return { kind: 'text', text: '' };
  }
};

/** Total page count: body pages plus a cover. */
export const totalPages = (bodyPages: number, cover: boolean): number => Math.max(1, bodyPages) + (cover ? 1 : 0);

/** Is the header / footer drawn on this page? Page 1 of a cover report never; else showOnFirstPage decides page 1. */
export const bandOnPage = (pageNumber: number, cover: boolean, showOnFirstPage: boolean): boolean => {
  if (pageNumber !== 1) return true;
  if (cover) return false;
  return showOnFirstPage;
};

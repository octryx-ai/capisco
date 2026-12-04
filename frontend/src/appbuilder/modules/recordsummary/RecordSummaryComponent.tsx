import { usePagePresentation } from '../../utils/usePagePresentation';
import { inheritFormat } from '../../utils/formatProfiles';
import { Link } from 'react-router-dom';
import { internalPageLink } from '../../utils/pageLink';
import { followInWindow } from '../../utils/pageWindow';
import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { useRecordSource } from '../../hooks/useRecordSource';
import { RecordFrame } from '../RecordFrame';
import { formatValue } from '../contentviewtable/contentViewTablePresentation';
import { loadMappingItems, subscribeMappingLists, findMappingItem } from '../../services/mappingListCache';
import { resolveAll, resolveI18n } from '../../utils/textResolve';
import { externalHref } from '../../utils/externalHref';
import { needsTenants, useTenants } from '../../utils/tenants';
import { fieldLabel } from '../../utils/fieldLabels';
import { useContentTranslation } from '../../utils/contentTranslation';
import { RecordIcon } from '../RecordIcon';
import { Copy, Check } from 'lucide-react';
import { SourceNotice } from '../../components/common/SourceNotice';
import { ReferenceValue, ReferenceOptions } from '../../components/common/ReferenceValue';
import { recordDate } from '../recordtimeline/recordDate';
import { currencyAmountText, type CurrencyPrecision } from '../../utils/currencyAmount';
import { formatGridDatePattern, localeDatePattern } from '../../utils/dateFormat';
import { dateLocale } from '../../../utils/intlLocale';
import { rowLinkLabel } from '../../utils/linkLabel';
interface Field extends ReferenceOptions, CurrencyPrecision {
  field: string;
  formatProfileId?: string;
  display?: 'text' | 'badge';
  badgeTone?: 'neutral' | 'blue' | 'teal' | 'amber';
  icon?: string;
  secondaryField?: string;
  secondary?: { field: string; mappingListId?: string };
  width?: number;
  copyable?: boolean;
  /** One line, cut with an ellipsis; the full value as tooltip (long ids such as a UUID). */
  truncate?: boolean;
  /** External link of the value, e.g. 'tel:${value}' (a phone number dials in the viewer's phone app), 'mailto:${value}' or
   *  'https://…${value}'; only tel:, mailto:, http: and https: are allowed (utils/externalHref). */
  hrefTemplate?: string;
  hideLabel?: boolean;
  label: string;
  /** Generated content (e.g. an AI-generated text): shown machine-translated into the viewer's language. */
  translate?: boolean;
  type?: 'text' | 'number' | 'timestamp';
  mappingListId?: string;
  template?: string;
  emphasis?: boolean;
  /** Span full grid width (e.g. executive headline above metric strip). */
  fullWidth?: boolean;
  /** Optional explicit grid column span in grid variant. */
  span?: number;
  /** Render as prominent narrative lead text (15px medium, full readable width). */
  lead?: boolean;
  /** Semantic accent tone for the rendered value. */
  valueTone?: 'danger' | 'warn' | 'ok' | 'accent';
  /** Optional per-field text size override ('sm' | 'md' | 'lg' | 'custom'). */
  valueSize?: 'sm' | 'md' | 'lg' | 'custom';
  /** Explicit font size in px when valueSize === 'custom'. */
  fontSizePx?: number | string;
  scaleMax?: number;
  decimals?: number;
  numberLocale?: string;
  timeZone?: string;
  suffixField?: string;
  suffixMappingListId?: string;
  suffixCode?: boolean;
  suffixReferenceLabel?: 'text' | 'display';
  link?: {
    pageId: number;
    requiredParams?: string[];
    params: Record<string, string>;
    label?: string;
    labelField?: string;
  };
}
const sample = { id: 'DEMO-01', amount: 120, progress_pct: 72, status: 'Open' };

export { externalHref };
export function RecordSummaryComponent({ component, editMode }: ComponentRenderProps) {
  const { t, i18n } = useTranslation();
  const [copied, setCopied] = useState<string | null>(null);
  const [copyError, setCopyError] = useState(false);
  const [secondary, setSecondary] = useState<Record<string, string>>({});
  const data = useRecordSource(component, editMode, sample);
  const p = component.properties || {};
  const presentation = usePagePresentation();
  const [values, setValues] = useState<Record<string, string>>({});
  const [formatError, setFormatError] = useState<string | null>(null);
  const config = useMemo(() => {
    try {
      const fields = typeof p.fields === 'string' ? JSON.parse(p.fields) : p.fields || [];
      if (!Array.isArray(fields) || fields.length > 24 || fields.some(f => !f || typeof f.field !== 'string')) throw new Error();
      const missing = fields.find(f => f.formatProfileId && !presentation.formatProfiles?.[f.formatProfileId]);
      if (missing) throw new Error();
      return { fields: fields.map(f => inheritFormat(f, presentation.formatProfiles || {}, true)) as Field[], error: null };
    } catch {
      return { fields: [], error: t('workbench.summaryInvalid', { defaultValue: 'Enter a JSON list of fields and labels.' }) };
    }
  }, [p.fields, t, presentation.formatProfiles]);
  const [mappingRevision, setMappingRevision] = useState(0);
  const referencesEnabled = config.fields.some(f => !!f.referencePresentation || !!f.suffixReferenceLabel);
  useEffect(() => (referencesEnabled ? subscribeMappingLists(() => setMappingRevision(n => n + 1)) : undefined), [referencesEnabled]);
  // A template like ${tenant.tenant_id} shows the tenant's name: load the register and redraw once it is there
  const tenantsLoaded = useTenants(config.fields.some(f => needsTenants(f.template)));
  useEffect(() => {
    let current = true;
    setValues({});
    setSecondary({});
    setCopied(null);
    setCopyError(false);
    setFormatError(null);
    if (!data.row)
      return () => {
        current = false;
      };
    const row = data.row;
    Promise.all(
      config.fields.map(async f => {
        const value = row[f.field];
        if (value === null || value === undefined) return [f.field, '—'] as const;
        let text = f.template
          ? resolveAll(f.template, row)
          : await formatValue(
              String(value),
              {
                id: f.field,
                name: f.field,
                valueType: f.type || 'text',
                mappingListId: f.mappingListId,
                formatting: { number: { decimals: f.decimals ?? 0, locale: f.numberLocale } }
              },
              row
            );
        if (f.type === 'number' && f.numberPrecision === 'currency' && !f.template && !f.mappingListId) {
          text = currencyAmountText(value, f, row, i18n?.resolvedLanguage || i18n?.language || 'en');
        }
        if (f.type === 'timestamp' && !f.template) {
          text =
            typeof f.timeZone === 'string'
              ? formatGridDatePattern(
                  value,
                  localeDatePattern('timestamp', dateLocale(i18n?.resolvedLanguage || i18n?.language)),
                  typeof p.timeZone === 'string' ? p.timeZone : f.timeZone
                )
              : recordDate(value, i18n?.resolvedLanguage || i18n?.language || 'en', p.timeZone);
        }
        if (f.suffixField && row[f.suffixField] !== null && row[f.suffixField] !== undefined) {
          let suffix = await formatValue(
            String(row[f.suffixField]),
            { id: f.suffixField, name: f.suffixField, valueType: 'text', mappingListId: f.suffixMappingListId },
            row
          );
          if (f.suffixReferenceLabel && f.suffixMappingListId) {
            const entry = findMappingItem(await loadMappingItems(f.suffixMappingListId), row[f.suffixField]);
            suffix =
              f.suffixReferenceLabel === 'text'
                ? entry?.textValue || entry?.displayValue || String(row[f.suffixField])
                : entry?.displayValue || String(row[f.suffixField]);
          } else if (f.suffixCode && f.suffixMappingListId) {
            const refs = await loadMappingItems(f.suffixMappingListId);
            const key = String(row[f.suffixField]);
            const match = refs.find(r => r.isActive !== false && [r.sourceValue, ...(r.sourceValues || [])].includes(key));
            suffix = match?.sourceValues?.find(a => /^[A-Z]{3}$/.test(a)) || suffix;
          }
          text += ' ' + suffix;
        }
        const secondaryField = f.secondary?.field || f.secondaryField;
        const secondaryValue = secondaryField ? row[secondaryField] : null;
        const detail =
          secondaryValue === null || secondaryValue === undefined
            ? ''
            : await formatValue(
                String(secondaryValue),
                { id: secondaryField!, name: secondaryField!, valueType: 'text', mappingListId: f.secondary?.mappingListId },
                row
              );
        return [f.field, text, detail] as const;
      })
    )
      .then(entries => {
        if (current) {
          setValues(Object.fromEntries(entries.map(([field, value]) => [field, value])));
          setSecondary(Object.fromEntries(entries.map(([field, , detail]) => [field, detail || ''])));
        }
      })
      .catch(() => {
        if (current) setFormatError(t('workbench.formatFailed', { defaultValue: 'The field reference could not be loaded.' }));
      });
    return () => {
      current = false;
    };
  }, [config.fields, data.row, i18n?.resolvedLanguage, i18n?.language, p.timeZone, t, mappingRevision, tenantsLoaded]);
  const maxColumns = Math.floor(Number(p.maxColumns));
  const gridColumns =
    maxColumns >= 1 && maxColumns <= 6 && (!p.variant || p.variant === 'grid')
      ? `repeat(auto-fit,minmax(min(100%,max(var(--apb-summary-field-min,120px),calc((100% - ${(maxColumns - 1) * (p.density === 'compact' ? 16 : 24)}px)/${maxColumns}))),1fr))`
      : undefined;
  const widgetCustomPx = p.valueSize === 'custom' && Number(p.fontSizePx) > 0 ? Math.max(10, Math.min(72, Math.round(Number(p.fontSizePx)))) : null;
  const summaryStyle = {
    ...(Number(p.minFieldWidth) > 0 ? { '--apb-summary-field-min': `${Math.max(100, Math.min(400, Number(p.minFieldWidth)))}px` } : {}),
    ...(widgetCustomPx ? { '--apb-summary-font-size': `${widgetCustomPx}px` } : {}),
    ...(gridColumns ? { gridTemplateColumns: gridColumns } : {})
  } as React.CSSProperties;
  // Fields marked "translate" and, with translateContent, the notice: generated texts in the viewer's language.
  const translatedFields = config.fields.filter(f => f.translate);
  const notice = p.sourceNotice ? resolveI18n(p.sourceNotice, t) : '';
  const translateNotice = p.translateContent === true || p.translateContent === 'true';
  const translated = useContentTranslation(
    [...translatedFields.map(f => values[f.field] || null), notice],
    translatedFields.length > 0 || (translateNotice && !!notice)
  );
  const shownValue = (field: string): string | undefined => {
    const i = translatedFields.findIndex(f => f.field === field);
    return i >= 0 ? translated[i] || undefined : undefined;
  };
  const shownNotice = translateNotice ? translated[translatedFields.length] || notice : notice;
  const copy = async (field: string) => {
    try {
      await navigator.clipboard.writeText(values[field] || '');
      setCopied(field);
      setCopyError(false);
    } catch {
      setCopyError(true);
    }
  };
  const sizeClass =
    p.valueSize === 'sm' || p.valueSize === 'md' || p.valueSize === 'lg'
      ? ` apb-summary-size-${p.valueSize}`
      : widgetCustomPx
        ? ' apb-summary-size-custom'
        : '';
  return (
    <RecordFrame
      title={component.content}
      compact={p.density === 'compact'}
      loading={data.loading}
      error={data.error || config.error || formatError}
      empty={!data.row}
      emptyText={data.emptyText}
      sample={data.sample}
    >
      <dl
        style={summaryStyle}
        className={`apb-summary
          apb-summary-${p.variant === 'steps' ? 'steps' : p.variant === 'rows' ? 'rows' : p.variant === 'strip' ? 'strip' : 'grid'}${sizeClass}`}
      >
        {config.fields.map(f => {
          const raw = data.row?.[f.field];
          if (p.hideEmpty === true && (raw === null || raw === undefined || String(raw).trim() === '')) return null;
          const numeric = raw !== null && raw !== undefined && String(raw).trim() !== '' ? Number(raw) : NaN;
          const scale = Number(f.scaleMax);
          const href = raw !== null && raw !== undefined ? internalPageLink(f.link, data.row) : null;
          const external = !href ? externalHref(f.hrefTemplate, raw) : null;
          const text = shownValue(f.field) || values[f.field] || '—';
          const tone = ['blue', 'teal', 'amber'].includes(f.badgeTone || '') ? f.badgeTone : 'neutral';
          const valueTone = ['danger', 'warn', 'ok', 'accent'].includes(f.valueTone || '') ? ` is-tone-${f.valueTone}` : '';
          const fieldCustomPx = f.valueSize === 'custom' && Number(f.fontSizePx) > 0 ? Math.max(10, Math.min(72, Math.round(Number(f.fontSizePx)))) : null;
          const layoutStyle: React.CSSProperties | undefined =
            p.variant === 'strip' && Number(f.width) > 0
              ? { flexGrow: Math.min(12, Number(f.width)), flexBasis: 0 }
              : f.fullWidth
                ? { gridColumn: '1 / -1' }
                : Number(f.span) > 1
                  ? { gridColumn: `span ${Math.min(6, Math.floor(Number(f.span)))}` }
                  : undefined;
          const itemStyle = fieldCustomPx ? ({ ...(layoutStyle || {}), '--apb-field-font-size': `${fieldCustomPx}px` } as React.CSSProperties) : layoutStyle;
          const itemClasses = [
            f.emphasis ? 'is-emphasis' : '',
            f.valueSize === 'sm' || f.valueSize === 'md' || f.valueSize === 'lg' ? `is-size-${f.valueSize}` : fieldCustomPx ? 'is-size-custom' : '',
            f.type === 'number' ? 'is-number' : '',
            f.fullWidth ? 'is-full-span' : '',
            f.lead ? 'is-lead' : '',
            valueTone.trim()
          ]
            .filter(Boolean)
            .join(' ');
          return (
            <div key={f.field} style={itemStyle} className={itemClasses}>
              <dt className={f.hideLabel ? 'sr-only' : undefined}>{f.label ? resolveI18n(f.label, t) : fieldLabel(f.field, t)}</dt>
              <dd>
                <span className="apb-summary-main">
                  {!f.referencePresentation && <RecordIcon name={f.icon} />}
                  {href ? (
                    <Link
                      className="apb-summary-link"
                      title={rowLinkLabel(f.link || {}, data.row, text, t)}
                      to={href}
                      onClick={e => {
                        followInWindow(f.link, href, rowLinkLabel(f.link || {}, data.row, text, t), e);
                      }}
                    >
                      {rowLinkLabel(f.link || {}, data.row, text, t)}
                    </Link>
                  ) : external ? (
                    <a
                      className="apb-summary-link"
                      href={external}
                      title={text}
                      {...(/^https?:/i.test(external) ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                    >
                      {text}
                    </a>
                  ) : f.referencePresentation && f.mappingListId ? (
                    <ReferenceValue value={raw} mappingListId={f.mappingListId} options={f} />
                  ) : (
                    <span
                      className={`${f.display === 'badge' && raw !== null && raw !== undefined ? `apb-value-badge apb-value-badge-${tone}` : ''}${f.truncate ? ' apb-summary-truncate' : ''}`}
                      title={f.truncate ? text : undefined}
                    >
                      {text}
                    </span>
                  )}
                  {f.copyable && raw !== null && raw !== undefined && values[f.field] && (
                    <button
                      type="button"
                      className="apb-copy-value"
                      aria-label={`${t('workbench.copyValue', { defaultValue: 'Copy' })} ${f.label ? resolveI18n(f.label, t) : fieldLabel(f.field, t)}`}
                      onClick={() => void copy(f.field)}
                    >
                      {copied === f.field ? <Check size={14} /> : <Copy size={14} />}
                    </button>
                  )}
                </span>
                {secondary[f.field] && <small className="apb-summary-secondary">{secondary[f.field]}</small>}
                {!f.referencePresentation && Number.isFinite(numeric) && scale > 0 && (
                  <span className="apb-summary-scale" aria-label={`${numeric} / ${scale}`}>
                    <span style={{ width: `${Math.max(0, Math.min(100, (numeric / scale) * 100))}%` }} />
                  </span>
                )}
              </dd>
            </div>
          );
        })}
      </dl>
      {p.sourceNotice && <SourceNotice presentation={p.sourceNoticePresentation}>{shownNotice}</SourceNotice>}
      {copied && (
        <span className="sr-only" role="status">
          {t('workbench.valueCopied', { defaultValue: 'Value copied' })}
        </span>
      )}
      {copyError && <span role="alert">{t('workbench.copyFailed', { defaultValue: 'The value could not be copied.' })}</span>}
    </RecordFrame>
  );
}

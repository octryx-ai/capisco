import { useMemo } from 'react';
import { usePagePresentation } from '../../utils/usePagePresentation';
import { inheritFormat } from '../../utils/formatProfiles';
import { subscribeMappingLists } from '../../services/mappingListCache';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatValue } from '../contentviewtable/contentViewTablePresentation';
import { loadMappingItems } from '../../services/mappingListCache';
import { resolveI18n } from '../../utils/textResolve';
import { useContentTranslation } from '../../utils/contentTranslation';
import type { TFunc } from '../../../utils/translateFunction';

export async function formatTimelineText(row: Record<string, any>, fields: any[], t: TFunc) {
  return (
    await Promise.all(
      fields.slice(0, 8).map(async field => {
        const raw = row[field.field];
        if (raw === undefined || raw === null || (field.previousField && Object.is(raw, row[field.previousField]))) return '';
        // translate: generated text the component already shows in the viewer's language - like literal, no formatting
        if (field.literal === true || field.translate === true) return field.label ? `${resolveI18n(field.label, t)}: ${String(raw)}` : String(raw);
        let value = await formatValue(
          String(raw),
          {
            ...field,
            id: field.field,
            name: field.field,
            valueType: field.type || 'text',
            formatting: { number: { decimals: field.decimals ?? 0, locale: field.numberLocale } }
          },
          row
        );
        if (field.suffixField && row[field.suffixField] != null) {
          let suffix = await formatValue(
            String(row[field.suffixField]),
            { id: field.suffixField, name: field.suffixField, valueType: 'text', mappingListId: field.suffixMappingListId },
            row
          );
          if (field.suffixCode && field.suffixMappingListId) {
            const entries = await loadMappingItems(field.suffixMappingListId),
              key = String(row[field.suffixField]);
            const match = entries.find(entry => entry.isActive !== false && [entry.sourceValue, ...(entry.sourceValues || [])].includes(key));
            suffix = match?.sourceValues?.find(alias => /^[A-Z]{3}$/.test(alias)) || suffix;
          }
          value += ' ' + suffix;
        }
        return field.label ? `${resolveI18n(field.label, t)}: ${value}` : value;
      })
    )
  )
    .filter(Boolean)
    .join(' · ');
}

export function FormattedTimelineText({ row, fields }: { row: Record<string, any>; fields: any[] }) {
  const { t } = useTranslation(),
    [text, setText] = useState(''),
    [error, setError] = useState(false);
  const presentation = usePagePresentation();
  const resolved = useMemo(() => fields.map(f => inheritFormat(f, presentation.formatProfiles || {}, true)), [fields, presentation.formatProfiles]);
  // Fields with "translate" (generated content, e.g. an AI-generated question): machine-translated into the viewer's language
  // (utils/contentTranslation) - the original until the translation arrives or when it fails.
  const translatedFields = useMemo(() => resolved.filter(f => f.translate === true), [resolved]);
  const translated = useContentTranslation(
    translatedFields.map(f => (row[f.field] == null ? null : String(row[f.field]))),
    translatedFields.length > 0
  );
  const signature = translated.map(v => v ?? '').join('\u0001');
  const shown = useMemo(
    () => (translatedFields.length ? { ...row, ...Object.fromEntries(translatedFields.map((f, i) => [f.field, translated[i] ?? row[f.field]])) } : row),
    [row, translatedFields, signature]
  );
  const [revision, setRevision] = useState(0);
  useEffect(
    () => (resolved.some(f => f.mappingListId || f.suffixMappingListId) ? subscribeMappingLists(() => setRevision(v => v + 1)) : undefined),
    [resolved]
  );
  useEffect(() => {
    let active = true;
    setError(false);
    setText('');
    formatTimelineText(shown, resolved, t)
      .then(value => {
        if (active) setText(value);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [shown, resolved, t, revision]);
  return error ? <span role="alert">{t('workbench.formatFailed')}</span> : <span>{text}</span>;
}

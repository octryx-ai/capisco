import React from 'react';
import { useTranslation } from 'react-i18next';
import { ShieldCheck, Trash2, Plus } from 'lucide-react';
import { useAppBuilderStore } from '../appbuilder/store';
import { PropField, PropSection } from '../appbuilder/components/props';
import { MASK_TYPES } from './privacyApi';

/**
 * The page's own word on personal data, stored in the layout as privacy.fields and published with it:
 * <ul>
 *   <li>mark a result column the sources do not classify (a free-text note, a provider column) - or give a column
 *       computed from personal data a friendlier mask than "fully masked";</li>
 *   <li>declare a computed column non-personal (a count, a hash). A direct reference to a masked source column
 *       cannot be unmasked here - that is decided in the data management.</li>
 * </ul>
 */
export type PrivacyField = { column: string; mask: string; reason?: string };

export const privacyFieldsOf = (document: Record<string, unknown>): PrivacyField[] => {
  const privacy = (document?.privacy ?? {}) as { fields?: unknown };
  return Array.isArray(privacy.fields) ? (privacy.fields as PrivacyField[]) : [];
};

export const PagePrivacySection: React.FC = () => {
  const { t } = useTranslation();
  const document = useAppBuilderStore(state => state.layoutDocument);
  const setDocument = useAppBuilderStore(state => state.setLayoutDocument);
  const fields = privacyFieldsOf(document);

  const write = (next: PrivacyField[]) => {
    const rest = { ...(document || {}) } as Record<string, unknown>;
    if (next.length === 0) delete rest.privacy;
    else rest.privacy = { ...((document?.privacy as object) || {}), fields: next };
    setDocument(rest);
  };
  const change = (i: number, patch: Partial<PrivacyField>) =>
    write(fields.map((f, j) => (j === i ? { ...f, ...patch } : f)));

  const summary = fields.length
    ? fields.map(f => `${f.column}: ${f.mask === 'NONE' ? t('privacy.page.notPersonal', { defaultValue: 'not personal' }) : f.mask}`).join(', ')
    : t('props.panel.none', { defaultValue: 'None' });

  return (
    <PropSection id="settings.privacy" icon={<ShieldCheck />} title={t('privacy.page.title', { defaultValue: 'Personal data' })} summary={summary}>
      <p className="apb-prop-hint" data-testid="page-privacy-hint">
        {t('privacy.page.hint', {
          defaultValue: 'Source columns are classified in the data management; their masking follows them into this page. '
            + 'Here: mark result columns without a classification (free text, provider columns), or declare a column computed '
            + 'from personal data as not personal (a count, a hash). The page check lists every declaration.'
        })}
      </p>
      {fields.map((f, i) => (
        <div key={i} className="apb-prop-row" data-testid="page-privacy-field" style={{ display: 'flex', gap: 6, alignItems: 'flex-end' }}>
          <PropField label={t('privacy.page.column', { defaultValue: 'Result column' })}>
            <input type="text" value={f.column} onChange={e => change(i, { column: e.target.value.trim() })} />
          </PropField>
          <PropField label={t('privacy.page.mask', { defaultValue: 'Masking' })}>
            <select value={f.mask} onChange={e => change(i, { mask: e.target.value })}>
              <option value="NONE">{t('privacy.page.notPersonal', { defaultValue: 'not personal' })}</option>
              {MASK_TYPES.map(m => <option key={m} value={m}>{t(`privacy.maskType.${m}`, { defaultValue: m })}</option>)}
            </select>
          </PropField>
          <PropField label={t('privacy.page.reason', { defaultValue: 'Reason' })}>
            <input type="text" value={f.reason || ''} onChange={e => change(i, { reason: e.target.value })} />
          </PropField>
          <button type="button" className="btn-icon" title={t('common.delete', { defaultValue: 'Delete' })}
            onClick={() => write(fields.filter((_, j) => j !== i))}><Trash2 size={14} /></button>
        </div>
      ))}
      <button type="button" className="btn-secondary btn-sm gap-1" data-testid="page-privacy-add"
        onClick={() => write([...fields, { column: '', mask: 'FULL', reason: '' }])}>
        <Plus size={13} /> {t('privacy.page.add', { defaultValue: 'Declare a column' })}
      </button>
    </PropSection>
  );
};

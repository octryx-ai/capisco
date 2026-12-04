import { Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PropField } from '../../components/props/PropField';
import { PropRow } from '../../components/props/PropRow';

/**
 * One authorized link: target page and the parameters filled from the
 * selected row (field, optionally as a calendar day with an offset). Writes
 * { pageId, params: { name: { field, transform, offsetDays } | "field" } } as
 * before; a plain-text parameter becomes an object once it is edited.
 */
export function LinkDefinitionEditor({ value, onChange }: { value: any; onChange: (value: any) => void }) {
  value = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const params = value.params && typeof value.params === 'object' && !Array.isArray(value.params) ? value.params : {};
  value = { ...value, params };
  const { t } = useTranslation();
  const entries = Object.entries(value.params || {});
  return (
    <div className="apb-list-editor" data-prop-field>
      <PropField label={t('contextLinks.editor.targetPage')}>
        <input type="number" value={String(value.pageId || '')} onChange={e => onChange({ ...value, pageId: Number(e.target.value) })} />
      </PropField>
      {entries.map(([name, raw], index) => {
        const spec: any =
          typeof raw === 'string'
            ? { field: raw, transform: 'identity' }
            : raw && typeof raw === 'object' && !Array.isArray(raw)
              ? raw
              : { field: '', transform: 'identity' };
        const update = (v: any) => onChange({ ...value, params: { ...value.params, [name]: v } });
        const rename = (v: string) =>
          onChange({ ...value, params: Object.fromEntries(Object.entries(value.params).map(([key, item]) => [key === name ? v : key, item])) });
        const remove = () => {
          const next = { ...value.params };
          delete next[name];
          onChange({ ...value, params: next });
        };
        return (
          <div key={index} className="apb-list-row" data-open="true">
            <div className="apb-list-row__head">
              <span className="apb-list-row__title">
                <span>{name || t('contextLinks.editor.parameter')}</span>
              </span>
              <button
                type="button"
                className="apb-props-iconbutton"
                aria-label={t('contextLinks.editor.remove')}
                title={t('contextLinks.editor.remove')}
                onClick={remove}
              >
                <Trash2 size={14} />
              </button>
            </div>
            <div className="apb-list-row__body">
              <PropRow>
                <PropField label={t('contextLinks.editor.parameter')}>
                  <input type="text" value={name} onChange={e => rename(e.target.value)} />
                </PropField>
                <PropField label={t('contextLinks.editor.sourceField')}>
                  <input type="text" value={spec.field || ''} onChange={e => update({ ...spec, field: e.target.value })} />
                </PropField>
              </PropRow>
              <PropRow>
                <PropField label={t('contextLinks.editor.transform')}>
                  <select value={spec.transform || 'identity'} onChange={e => update({ ...spec, transform: e.target.value })}>
                    <option value="identity">{t('contextLinks.editor.identity')}</option>
                    <option value="date">{t('contextLinks.editor.date')}</option>
                  </select>
                </PropField>
                {spec.transform === 'date' && (
                  <PropField label={t('contextLinks.editor.offsetDays')}>
                    <input type="number" value={String(spec.offsetDays || 0)} onChange={e => update({ ...spec, offsetDays: Number(e.target.value) })} />
                  </PropField>
                )}
              </PropRow>
            </div>
          </div>
        );
      })}
      <div className="apb-list-editor__actions">
        <button
          type="button"
          className="apb-prop-button"
          onClick={() => onChange({ ...value, params: { ...value.params, [`param${entries.length + 1}`]: '' } })}
        >
          <Plus size={14} aria-hidden="true" /> {t('contextLinks.editor.addParameter')}
        </button>
      </div>
      <p className="apb-prop-field__hint">{t('contextLinks.editor.linksRequired')}</p>
    </div>
  );
}

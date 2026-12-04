import { useTranslation } from 'react-i18next';
import { DetailTableStyle, DETAIL_STYLE_KEYS } from '../../utils/formatProfiles';
import './referenceValue.css';
export function DetailStyleEditor({ value, onChange }: { value: DetailTableStyle; onChange: (value: DetailTableStyle) => void }) {
  const { t } = useTranslation();
  return (
    <details className="apb-profile-editor">
      <summary>{t('profiles.detailStyle', { defaultValue: 'Shared detail-table style' })}</summary>
      <p>
        {t('profiles.detailScope', {
          defaultValue: 'Only linked detail tables inherit these settings. Field sources, column groups and local overrides stay in the widget.'
        })}
      </p>
      {DETAIL_STYLE_KEYS.map(key => (
        <label key={key}>
          {t(`profiles.detail.${key}`, { defaultValue: key })}
          {key === 'showHeader' ? (
            <input type="checkbox" checked={value[key] === true} onChange={e => onChange({ ...value, [key]: e.target.checked })} />
          ) : (
            <input
              type={key === 'labelColumnPercent' ? 'number' : 'text'}
              value={String(value[key] ?? '')}
              onChange={e => {
                const next = { ...value };
                if (e.target.value === '') delete next[key];
                else next[key] = key === 'labelColumnPercent' ? Number(e.target.value) : e.target.value;
                onChange(next);
              }}
            />
          )}
        </label>
      ))}
    </details>
  );
}

import './referenceValue.css';
import { resolveI18n } from '../../utils/textResolve';
import { useTranslation } from 'react-i18next';
import { usePagePresentation } from '../../utils/usePagePresentation';
export function FormatProfilePicker({
  value,
  onChange,
  overrides = [],
  onReset
}: {
  value: string;
  onChange: (id: string) => void;
  overrides?: string[];
  onReset?: () => void;
}) {
  const { t } = useTranslation();
  const profiles = usePagePresentation().formatProfiles || {};
  return (
    <div className="apb-format-picker">
      <label>
        {t('profiles.binding', { defaultValue: 'Shared field format' })}
        <select value={value} onChange={e => onChange(e.target.value)}>
          <option value="">{t('profiles.local', { defaultValue: 'Local field configuration' })}</option>
          {Object.entries(profiles).map(([id, p]) => (
            <option key={id} value={id}>
              {resolveI18n(p.label || id, t)} · {id}
            </option>
          ))}
          {value && !profiles[value] && <option value={value}>{value}</option>}
        </select>
      </label>
      {value && !profiles[value] && (
        <small role="alert">{t('profiles.missing', { defaultValue: 'The shared format is unavailable in this page theme.' })}</small>
      )}
      {value && profiles[value] && (
        <small>
          {t('profiles.inherited', { defaultValue: 'Inherited from shared format' })}: {value}
          {overrides.length > 0 ? ` · ${t('profiles.overrides', { defaultValue: 'Local overrides' })}: ${overrides.join(', ')}` : ''}
        </small>
      )}
      {value && overrides.length > 0 && onReset && (
        <button type="button" onClick={onReset}>
          {t('profiles.reset', { defaultValue: 'Reset field overrides' })}
        </button>
      )}
    </div>
  );
}

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, EyeOff, Lock } from 'lucide-react';
import { setMasking, useMaskingState } from './maskingState';

/**
 * Header switch "Mask personal data", beside theme and language. While masking is on the switch reads
 * as a badge, so nobody takes a masked value for missing data; with a mandatory policy it is locked.
 */
const PiiMaskingToggle: React.FC<{ enabled?: boolean }> = ({ enabled = true }) => {
  const { t } = useTranslation();
  const state = useMaskingState(enabled);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!enabled) return null;

  const label = state.active
    ? t('privacy.masking.on', { defaultValue: 'Personal data masked' })
    : t('privacy.masking.off', { defaultValue: 'Mask personal data' });
  const title = state.mandatory
    ? t('privacy.masking.mandatoryHint', { defaultValue: 'Masking of personal data is mandatory for your account.' })
    : state.active
      ? t('privacy.masking.switchOff', { defaultValue: 'Show personal data unmasked (this is logged)' })
      : t('privacy.masking.switchOn', { defaultValue: 'Mask personal data on every page' });

  const toggle = async () => {
    if (state.mandatory || busy) return;
    setBusy(true);
    setError('');
    try {
      await setMasking(!state.active);
    } catch {
      setError(t('privacy.masking.failed', { defaultValue: 'The setting could not be changed.' }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <span className="inline-flex items-center">
      <button
        type="button"
        role="switch"
        aria-checked={state.active}
        aria-disabled={state.mandatory || busy}
        data-testid="pii-masking-toggle"
        onClick={toggle}
        title={title}
        className={
          state.active
            ? 'inline-flex items-center gap-1 rounded-full border border-amber-400 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-900 dark:border-amber-600 dark:bg-amber-900/40 dark:text-amber-100'
            : 'p-1.5 rounded hover:bg-gray-100 dark:hover:bg-gray-700'
        }
      >
        {state.active ? <EyeOff size={16} /> : <Eye size={18} className="text-gray-600 dark:text-gray-200" />}
        {state.active && <span>{label}</span>}
        {state.mandatory && <Lock size={12} aria-label={t('privacy.masking.locked', { defaultValue: 'locked' })} />}
        {!state.active && <span className="sr-only">{label}</span>}
      </button>
      {error && (
        <span role="alert" className="sr-only">
          {error}
        </span>
      )}
    </span>
  );
};

export default PiiMaskingToggle;

import React from 'react';
import { useTranslation } from 'react-i18next';
import { EyeOff } from 'lucide-react';
import { useMaskingState } from './maskingState';

/**
 * A quiet line above the page content while personal data is masked: "+1 *** ** 00 #k3fa" is a
 * masked number, not a broken one. Rows with the same tag (#k3fa) belong to the same value.
 */
const PiiMaskingNotice: React.FC<{ enabled?: boolean }> = ({ enabled = true }) => {
  const { t } = useTranslation();
  const state = useMaskingState(enabled);
  if (!enabled || !state.active) return null;
  return (
    <div
      role="status"
      data-testid="pii-masking-notice"
      className="mb-3 flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-900 dark:border-amber-800
        dark:bg-amber-900/20 dark:text-amber-100"
    >
      <EyeOff size={14} className="flex-shrink-0" />
      <span>
        {state.mandatory
          ? t('privacy.notice.mandatory', { defaultValue: 'Personal data is masked for your account. Equal tags (#…) mean equal values.' })
          : t('privacy.notice.active', {
              defaultValue: 'Personal data is masked. Equal tags (#…) mean equal values; links and copying show only the masked form.'
            })}
      </span>
    </div>
  );
};

export default PiiMaskingNotice;

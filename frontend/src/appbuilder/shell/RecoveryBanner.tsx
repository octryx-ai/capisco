import React from 'react';
import { useTranslation } from 'react-i18next';
import type { RecoveryCandidate } from './autosaveBackup';

/** Offers the local auto-saved draft found after a crash or a closed tab. */
export const RecoveryBanner: React.FC<{
  candidate: RecoveryCandidate;
  onRestore: () => void;
  onDismiss: () => void;
}> = ({ candidate, onRestore, onDismiss }) => {
  const { t } = useTranslation();
  return (
    <div className="ab-recovery-banner" role="status">
      <span>
        {t('editor.recoveryBanner', {
          defaultValue: 'An unsaved local draft from {{time}} was found.',
          time: new Date(candidate.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        })}
      </span>
      <div style={{ display: 'inline-flex', gap: 6 }}>
        <button type="button" className="ab-btn ab-btn-primary" style={{ height: 22, fontSize: '11px' }} onClick={onRestore}>
          {t('editor.restoreDraft', { defaultValue: 'Restore draft' })}
        </button>
        <button type="button" className="ab-btn" style={{ height: 22, fontSize: '11px' }} onClick={onDismiss}>
          {t('common.dismiss', { defaultValue: 'Dismiss' })}
        </button>
      </div>
    </div>
  );
};

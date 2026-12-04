import React from 'react';
import { Loader2 } from 'lucide-react';

export default function DatasetFormActions({
  onClose,
  isLoading,
  translate,
  step,
  handlePrevStep,
  handleContinue,
  isFormValid,
  handleSave,
  handleCompleteSubmission
}) {
  return (
    <>
      <button type="button" onClick={() => onClose(false)} disabled={isLoading} className="cx-btn">
        {translate('componentProps.dataset.form.button.cancel', 'Cancel')}
      </button>

      {step > 1 && (
        <button type="button" onClick={handlePrevStep} disabled={isLoading} className="cx-btn">
          {translate('componentProps.dataset.form.button.back', 'Back')}
        </button>
      )}

      {step < 5 && (
        <button type="button" onClick={handleContinue} disabled={isLoading || !isFormValid} className="cx-btn">
          {translate('componentProps.dataset.form.button.continue', 'Continue')}
        </button>
      )}

      {step < 5 ? (
        <button type="button" onClick={handleSave} disabled={isLoading || !isFormValid} className="cx-btn cx-btn--primary">
          {isLoading ? (
            <>
              <Loader2 size={13} className="cx-dlg-spin" aria-hidden="true" />
              {translate('componentProps.dataset.form.saving', 'Saving...')}
            </>
          ) : (
            translate('componentProps.dataset.form.button.save', 'Save')
          )}
        </button>
      ) : (
        <button type="button" onClick={handleCompleteSubmission} disabled={isLoading} className="cx-btn cx-btn--primary">
          {isLoading ? (
            <>
              <Loader2 size={13} className="cx-dlg-spin" aria-hidden="true" />
              {translate('componentProps.dataset.form.completing', 'Completing...')}
            </>
          ) : (
            translate('componentProps.dataset.form.button.complete', 'Complete')
          )}
        </button>
      )}
    </>
  );
}

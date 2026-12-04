import React from 'react';
import { ChevronRight } from 'lucide-react';

export default function DatasetStepNavigation({ translate, step, canNavigateToStep, handleStepNavigation, stepTitle }) {
  return (
    <nav className="dataset-wizard-steps" aria-label={translate('datasetEditor.steps', 'Steps')}>
      {[1, 2, 3, 4, 5].map((stepNumber) => {
        const isCurrentStep = stepNumber === step;
        const isCompletedStep = stepNumber < step;
        const canNavigate = canNavigateToStep(stepNumber);
        return (
          <React.Fragment key={stepNumber}>
            <button
              type="button"
              className={`dataset-wizard-step${isCompletedStep ? ' dataset-wizard-step--done' : ''}`}
              aria-current={isCurrentStep ? 'step' : undefined}
              aria-disabled={!canNavigate || undefined}
              onClick={() => handleStepNavigation(stepNumber)}
              title={
                !canNavigate
                  ? translate('componentProps.dataset.form.step.disabled', 'Complete previous steps first')
                  : translate('componentProps.dataset.form.step.clickable', 'Click to navigate to this step')
              }
            >
              <span className="dataset-wizard-step__num">{stepNumber}</span>
              {stepTitle(stepNumber)}
            </button>
            {stepNumber < 5 && <ChevronRight size={14} className="dataset-wizard-steps__sep" aria-hidden="true" />}
          </React.Fragment>
        );
      })}
    </nav>
  );
}

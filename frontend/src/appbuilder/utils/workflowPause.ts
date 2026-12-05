import type { TFunc } from '../../utils/translateFunction';

/** What a run answer says about a pause: approval, timer or event. */
export interface PausedRun {
  status?: string;
  pauseReason?: string;
  scheduledTime?: string;
}

/** The sentence for a run that stopped at an approval, a timer or an event; null when the run did not pause. */
export const pausedRunText = (result: PausedRun | null | undefined, t: TFunc): string | null => {
  if (result?.status !== 'paused') return null;
  if (result.pauseReason === 'approval') {
    return t('widget.button.waitingApproval', { defaultValue: 'The workflow is waiting for an approval.' });
  }
  if (result.scheduledTime) {
    return t('widget.button.scheduled', {
      defaultValue: 'The workflow is scheduled and continues on its own ({{time}}).',
      time: result.scheduledTime
    });
  }
  return t('widget.button.paused', { defaultValue: 'The workflow is paused and continues on its own.' });
};

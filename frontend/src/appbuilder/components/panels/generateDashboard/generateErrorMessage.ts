import type { TFunc } from '../../../../utils/translateFunction';

/** Maps a generator error code to a user-facing message; unknown codes fall back to the server detail. */
export const generateErrorMessage = (code: string | null, detail: string | null, t: TFunc): string => {
  if (!code) return '';
  switch (code) {
    case 'generate.invalidPrompt':
      return t('generate.invalidPrompt', {
        defaultValue: 'Please enter a description between 1 and 1000 characters.',
      });
    case 'generate.denied':
      return t('generate.denied', {
        defaultValue: 'You do not have permission to generate layouts on this page.',
      });
    case 'generate.unavailable':
      return t('generate.unavailable', {
        defaultValue: 'The dashboard generator service is currently unavailable.',
      });
    case 'generate.stale':
      return t('generate.stale', {
        defaultValue: 'The page draft changed since this proposal was created. Propose again to refresh.',
      });
    default:
      return detail || t('generate.requestFailed', { defaultValue: 'Could not create a proposal.' });
  }
};

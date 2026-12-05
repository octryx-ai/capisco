import type { PrivacyHint } from '../../../privacy/privacyApi';
import type { TFunc } from '../../../utils/translateFunction';

/** A personal-data hint in the reader's language - the server's English sentence when no translation exists. */
export const privacyHintText = (t: TFunc, h: PrivacyHint): string => {
  const options = { defaultValue: h.message, ...h.values };
  switch (h.rule) {
    case 'personalData.suggest': return t('pageCheck.privacy.suggest', options);
    case 'personalData.computed': return t('pageCheck.privacy.computed', options);
    case 'personalData.declared': return t('pageCheck.privacy.declared', options);
    case 'personalData.declarationIgnored': return t('pageCheck.privacy.declarationIgnored', options);
    default: return h.message;
  }
};

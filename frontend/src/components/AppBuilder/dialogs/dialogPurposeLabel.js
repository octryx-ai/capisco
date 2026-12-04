/** The two purposes in the words the user reads; the stored values stay REQUEST/RESPONSE. */
export const dialogPurposeLabel = (t, purpose) => (purpose === 'RESPONSE'
  ? t('dialogLibrary.purposeResult', { defaultValue: 'Result view' })
  : t('dialogLibrary.purposeInput', { defaultValue: 'Input form' }));

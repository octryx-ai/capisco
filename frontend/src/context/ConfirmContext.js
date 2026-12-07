import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, X } from 'lucide-react';
import { DialogShell, CxButton } from '../components/ui';

/**
 * Confirmations as an own dialog instead of window.confirm, which cannot be translated or styled and is sometimes
 * suppressed in embedded views. The hook returns a promise, so call sites stay one line: `if (!(await confirm({
 * message: '...' }))) return;`.
 */
const ConfirmContext = createContext(null);

export const useConfirm = () => {
  const ctx = useContext(ConfirmContext);
  if (!ctx) {
    throw new Error('useConfirm must be used inside ConfirmProvider');
  }
  return ctx;
};

export const ConfirmProvider = ({ children }) => {
  const { t } = useTranslation();
  const [question, setQuestion] = useState(null);
  const response = useRef(null);

  const confirm = useCallback((options) => {
    const o = typeof options === 'string' ? { message: options } : (options || {});
    setQuestion(o);
    return new Promise((resolve) => { response.current = resolve; });
  }, []);

  const close = (result) => {
    setQuestion(null);
    if (response.current) {
      response.current(result);
      response.current = null;
    }
  };

  // Deleting is the most common case, hence the default - but not the
  // only one: "danger: false" gives the same dialog in a neutral colour, for
  // instance for "discard unsaved changes?".
  const dangerous = question?.danger !== false;

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {question && (
        <DialogShell onClose={() => close(false)} width="28rem" role="alertdialog" labelledBy="confirm-title">
          <div className="p-6">
            <div className="flex justify-between items-start mb-3">
              <h2 id="confirm-title" className={`text-base font-semibold flex items-center gap-2 ${
                dangerous ? 'text-red-700' : 'text-gray-900'}`}>
                {dangerous && <AlertTriangle size={16} />}
                {question.title || (dangerous
                  ? t('common.confirmDeleteTitle', { defaultValue: 'Confirm deletion' })
                  : t('common.confirmTitle', { defaultValue: 'Please confirm' }))}
              </h2>
              <button onClick={() => close(false)} className="btn-icon"
                      aria-label={t('common.close', { defaultValue: 'Close' })}>
                <X size={18} />
              </button>
            </div>

            <p className="text-gray-700 mb-6 whitespace-pre-line">{question.message}</p>

            <div className="flex justify-end gap-2">
              <CxButton type="button" onClick={() => close(false)}>
                {question.cancelText || t('common.cancel', { defaultValue: 'Cancel' })}
              </CxButton>
              <CxButton type="button" kind={dangerous ? 'danger' : 'primary'} onClick={() => close(true)} autoFocus>
                {question.confirmText || (dangerous
                  ? t('common.delete', { defaultValue: 'Delete' })
                  : t('common.ok', { defaultValue: 'OK' }))}
              </CxButton>
            </div>
          </div>
        </DialogShell>
      )}
    </ConfirmContext.Provider>
  );
};

export default ConfirmContext;

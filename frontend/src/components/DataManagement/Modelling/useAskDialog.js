import React, { useCallback, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { DialogShell } from '../../ui';

/**
 * Asks for a line of text in an in-page dialog instead of a native prompt. The dialog can show what is
 * about to be destroyed and demand the object's name typed exactly before confirming.
 */
export default function useAskDialog() {
  const [question, setQuestion] = useState(null);
  const [typed, setTyped] = useState('');

  const ask = useCallback((options) => new Promise(resolve => {
    setTyped(options.initial || '');
    setQuestion({ ...options, resolve });
  }), []);

  const close = (value) => {
    if (question) question.resolve(value);
    setQuestion(null);
    setTyped('');
  };

  const blocked = question?.mustEqual !== undefined && typed !== question.mustEqual;

  const dialog = question ? (
    <DialogShell onClose={() => close(null)} width="32rem" role="alertdialog" labelledBy="schema-question">
      <div>
        <div className={`px-6 py-4 border-b border-gray-200 dark:border-gray-700 ${
          question.danger ? 'bg-red-50 dark:bg-red-900/20 rounded-t-lg' : ''}`}>
          <h2 id="schema-question" className={`font-semibold flex items-center gap-2 ${
            question.danger ? 'text-red-800 dark:text-red-200'
              : 'text-gray-900 dark:text-gray-100'}`}>
            {question.danger && <AlertTriangle className="w-5 h-5" />}
            {question.title}
          </h2>
        </div>
        <div className="px-6 py-4 space-y-3">
          {question.message && (
            <p className="text-sm text-gray-700 dark:text-gray-300 whitespace-pre-line">
              {question.message}
            </p>
          )}
          {question.detail && (
            <pre className="text-xs bg-gray-50 dark:bg-gray-900/60 border border-gray-200
              dark:border-gray-700 rounded-md p-3 whitespace-pre-wrap break-all
              max-h-48 overflow-y-auto text-gray-700 dark:text-gray-300">
              {question.detail}
            </pre>
          )}
          <input autoFocus value={typed} onChange={e => setTyped(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !blocked) close(typed); }}
            placeholder={question.placeholder || ''}
            className={`w-full px-3 py-2 text-sm ${
              question.mustEqual !== undefined
                ? `font-mono ${blocked ? '!border-red-400' : '!border-green-500'}` : ''}`} />
          {question.mustEqual !== undefined && (
            <p className="text-xs text-gray-600 dark:text-gray-400">
              Type <span className="font-mono font-semibold">{question.mustEqual}</span> exactly.
            </p>
          )}
        </div>
        <div className="px-6 py-4 border-t border-gray-200 dark:border-gray-700
          flex justify-end gap-2">
          <button onClick={() => close(null)} className="btn-outline">Cancel</button>
          <button onClick={() => close(typed)} disabled={blocked}
            className={question.danger ? 'btn-danger' : 'btn-primary'}>
            {question.confirmText || 'OK'}
          </button>
        </div>
      </div>
    </DialogShell>
  ) : null;

  return { ask, dialog };
}

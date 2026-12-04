import React from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import type { JsonDiffLine } from './jsonLineDiff';

/** Shows the line diff between the saved layout JSON and the editor's layout. */
export const JsonDiffDialog: React.FC<{ lines: JsonDiffLine[]; onClose: () => void }> = ({ lines, onClose }) => {
  const { t } = useTranslation();
  return (
    <div className="ab-modal-backdrop" role="dialog" aria-modal="true">
      <div className="ab-modal ab-modal-lg">
        <div className="ab-modal-head">
          <h3>{t('editor.jsonChanges', { defaultValue: 'JSON changes' })}</h3>
          <button
            type="button"
            className="ab-btn ab-btn-icon"
            onClick={onClose}
            aria-label={t('editor.close', { defaultValue: 'Close' })}
          >
            <X size={14} />
          </button>
        </div>

        <div className="ab-modal-body" style={{ padding: 0 }}>
          {lines.length > 0 ? (
            lines.map((line, index) => (
              <div key={index} className="ab-diff-line" data-type={line.type}>
                <div style={{ width: 44, textAlign: 'right', paddingRight: 8, color: 'var(--apb-muted)', flexShrink: 0, userSelect: 'none' }}>
                  {line.lineNumber || ''}
                </div>
                <div style={{ width: 20, textAlign: 'center', fontWeight: 700, flexShrink: 0, userSelect: 'none' }}>
                  {line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' '}
                </div>
                <div style={{ flex: 1, paddingLeft: 6, paddingRight: 12, whiteSpace: 'pre-wrap' }}>
                  {line.content}
                </div>
              </div>
            ))
          ) : (
            <div style={{ textAlign: 'center', color: 'var(--apb-muted)', padding: 24 }}>
              {t('editor.noChangesDetected', { defaultValue: 'No changes detected' })}
            </div>
          )}
        </div>

        <div className="ab-modal-foot" style={{ justifyContent: 'flex-end' }}>
          <button type="button" onClick={onClose} className="ab-btn">
            {t('editor.close', { defaultValue: 'Close' })}
          </button>
        </div>
      </div>
    </div>
  );
};

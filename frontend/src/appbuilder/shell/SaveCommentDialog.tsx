import React from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';

/** Asks for the required save comment before a draft is stored, optionally followed by a publish. */
export const SaveCommentDialog: React.FC<{
  publishAfterSave: boolean;
  author: string;
  comment: string;
  setComment: (comment: string) => void;
  saving: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  onShowDiff: () => void;
}> = ({ publishAfterSave, author, comment, setComment, saving, onCancel, onConfirm, onShowDiff }) => {
  const { t } = useTranslation();
  return (
    <div className="ab-modal-backdrop" role="dialog" aria-modal="true">
      <div className="ab-modal">
        <div className="ab-modal-head">
          <h3>{publishAfterSave ? t('pageBar.saveAndPublish', { defaultValue: 'Save and publish' }) : t('common.save', { defaultValue: 'Save draft' })}</h3>
          <button
            type="button"
            className="ab-btn ab-btn-icon"
            onClick={onCancel}
            aria-label={t('common.close', { defaultValue: 'Close' })}
          >
            <X size={14} />
          </button>
        </div>
        <div className="ab-modal-body">
          <div className="ab-field">
            <label className="ab-field-label">{t('editor.author', { defaultValue: 'Author' })}</label>
            <input value={author} disabled className="ab-input" />
          </div>
          <div className="ab-field" style={{ marginBottom: 0 }}>
            <label className="ab-field-label">{t('editor.commentRequired', { defaultValue: 'Comment (required)' })}</label>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={t('editor.commentPlaceholder', { defaultValue: 'What changed?' })}
              className="ab-textarea"
              autoFocus
            />
          </div>
        </div>
        <div className="ab-modal-foot">
          <button type="button" onClick={onShowDiff} className="ab-btn ab-btn-warn">
            {t('editor.showJsonDiff', { defaultValue: 'Show JSON diff' })}
          </button>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="ab-btn"
              onClick={onCancel}
            >
              {t('common.cancel', { defaultValue: 'Cancel' })}
            </button>
            <button
              type="button"
              className="ab-btn ab-btn-primary"
              onClick={onConfirm}
              disabled={saving || !comment.trim()}
            >
              {t('common.save', { defaultValue: 'Save' })}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

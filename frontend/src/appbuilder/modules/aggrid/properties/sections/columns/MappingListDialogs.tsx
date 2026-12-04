import React from 'react';
import { useTranslation } from 'react-i18next';
import type { useMappingLists } from './useMappingLists';

/** "Save as a list", the overwrite question and the result toast of useMappingLists. */
export const MappingListDialogs: React.FC<{ state: ReturnType<typeof useMappingLists> }> = ({ state }) => {
  const { t } = useTranslation();
  const { saving, overwrite, notification } = state;
  return (
    <>
      {saving && (
        <div className="apb-grid-dialog-backdrop">
          <div className="apb-grid-dialog" role="dialog" aria-modal="true" aria-labelledby="apb-grid-save-list-title">
            <h3 id="apb-grid-save-list-title">{t('props.renderer.saveAsList', { defaultValue: 'Save as a list' })}</h3>
            <p>{t('props.renderer.newListName', { defaultValue: 'Enter a name for the new mapping list:' })}</p>
            <input
              type="text"
              autoFocus
              value={saving.name}
              onChange={e => state.setSavingName(e.target.value)}
              aria-label={t('props.renderer.listNamePlaceholder', { defaultValue: 'Name of the list...' })}
              placeholder={t('props.renderer.listNamePlaceholder', { defaultValue: 'Name of the list...' })}
            />
            <div className="apb-grid-dialog__actions">
              <button type="button" className="apb-grid-btn apb-prop-button" onClick={state.cancelSaving}>
                {t('props.common.cancel', { defaultValue: 'Cancel' })}
              </button>
              <button
                type="button"
                className="apb-grid-btn apb-prop-button apb-prop-button--primary"
                disabled={!saving.name.trim()}
                onClick={() => state.save()}
              >
                {t('props.common.save', { defaultValue: 'Save' })}
              </button>
            </div>
          </div>
        </div>
      )}
      {overwrite && (
        <div className="apb-grid-dialog-backdrop apb-grid-dialog-backdrop--top">
          <div className="apb-grid-dialog" role="alertdialog" aria-modal="true" aria-labelledby="apb-grid-overwrite-title">
            <h3 id="apb-grid-overwrite-title">{t('props.renderer.listExists', { defaultValue: 'The list already exists' })}</h3>
            <p>
              {t('props.renderer.overwritePrompt', {
                defaultValue: 'A list named "{{name}}" already exists. Do you want to overwrite the existing list?',
                name: overwrite.name
              })}
            </p>
            <div className="apb-grid-dialog__actions">
              <button type="button" className="apb-grid-btn apb-prop-button" onClick={state.cancelOverwrite}>
                {t('props.common.cancel', { defaultValue: 'Cancel' })}
              </button>
              <button type="button" className="apb-grid-btn apb-prop-button apb-prop-button--danger" onClick={() => state.save(true)}>
                {t('props.renderer.yesOverwrite', { defaultValue: 'Yes, overwrite' })}
              </button>
            </div>
          </div>
        </div>
      )}
      {notification && (
        <div role="status" className={`apb-grid-toast apb-grid-toast--${notification.type}`}>
          {notification.message}
        </div>
      )}
    </>
  );
};

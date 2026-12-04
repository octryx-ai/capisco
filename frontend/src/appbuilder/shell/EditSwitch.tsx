import React from 'react';
import { useTranslation } from 'react-i18next';

/** "View first": the page opens as readers see it; who may edit gets this one switch. */
export const EditSwitch: React.FC<{ editing: boolean; onToggle: () => void }> = ({ editing, onToggle }) => {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={editing}
      className="ab-edit-switch"
      onClick={onToggle}
      title={!editing
        ? t('pageBar.switchOnHint', { defaultValue: 'Change the page' })
        : t('pageBar.switchOffHint', { defaultValue: 'Back to the page as readers see it' })}
    >
      <span className="ab-edit-switch__track" aria-hidden="true"><span className="ab-edit-switch__thumb" /></span>
      <span>{t('pageBar.edit', { defaultValue: 'Edit' })}</span>
    </button>
  );
};

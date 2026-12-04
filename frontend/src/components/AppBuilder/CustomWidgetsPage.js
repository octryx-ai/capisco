import React from 'react';
import { useTranslation } from 'react-i18next';
import { CustomWidgetManager } from '../../appbuilder/components/panels/CustomWidgetManager';

// Management page for customer-defined widgets, a page of its own in the App Builder area.
const CustomWidgetsPage = () => {
  const { t } = useTranslation();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900 dark:text-gray-100">{t('widgets.title', { defaultValue: 'Custom widgets' })}</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
          {t('widgets.subtitle', {
            defaultValue: 'Build your own components (HTML/CSS/JS with the widget bridge API); they appear in the editor palette under "Custom Widgets".'
          })}
        </p>
      </div>
      <CustomWidgetManager inline />
    </div>
  );
};

export default CustomWidgetsPage;

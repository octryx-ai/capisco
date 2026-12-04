import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useOutletContext } from 'react-router-dom';
import { getAvailableLanguages } from '../../utils/languageRegistry';
import { browserTimeZone, timeZoneList } from '../../utils/timeZones';
import { 
  Globe, 
  Languages, 
  Clock, 
  Save, 
  Check 
} from 'lucide-react';

const UserSettings = () => {
  const { t, i18n } = useTranslation();
  // Get setActiveMenu from context provided by Layout's Outlet
  const { setActiveMenu } = useOutletContext(); 

  // Set active menu for sidebar when component mounts
  useEffect(() => {
    setActiveMenu('settings');
  }, [setActiveMenu]);

  // The languages offered are the ones registered in the i18n module; English is always there.
  const browserTimezone = browserTimeZone();
  const initialLanguage = String(i18n?.resolvedLanguage || i18n?.language || 'en').split('-')[0];
  const [currentLanguage, setCurrentLanguage] = useState(initialLanguage);
  const [currentTimezone, setCurrentTimezone] = useState(browserTimezone);

  // Local state for form inputs
  const [language, setLanguage] = useState(currentLanguage);
  const [timezone, setTimezone] = useState(currentTimezone);
  const [isSaved, setIsSaved] = useState(false);
  const [languages, setLanguages] = useState([{ value: 'en', label: 'English' }]);

  useEffect(() => {
    let active = true;
    getAvailableLanguages()
      .then(list => {
        if (active && Array.isArray(list) && list.length) {
          setLanguages(list.map(lang => ({ value: lang.code, label: lang.name || lang.code })));
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const timezones = timeZoneList(browserTimezone).map(zone => ({ value: zone, label: zone }));

  const handleSave = () => {
    // In a real app, you'd send this data to your backend API
    setCurrentLanguage(language);
    setCurrentTimezone(timezone);
    if (i18n && language !== initialLanguage) i18n.changeLanguage(language);
    setIsSaved(true);
    
    setTimeout(() => {
      setIsSaved(false);
    }, 3000); // Hide confirmation message after 3 seconds
  };

  return (
    <div className="w-full">
      <div className="mb-6 border-b border-gray-200 pb-4">
        <h1 className="text-2xl font-semibold text-gray-800">
          {t('app.settings.title', { defaultValue: 'User settings' })}
        </h1>
        <p className="text-gray-600 text-sm mt-1">{t('app.settings.subtitle', { defaultValue: "Adjust your language and time zone" })}</p>
      </div>

      <div className="bg-white border border-gray-200 rounded-md overflow-hidden mb-6">
        <div className="p-5 border-b border-gray-200 bg-gray-50">
          <h2 className="text-base font-semibold text-gray-800 flex items-center">
            <Globe className="mr-2 text-blue-700" size={18} />
            {t('app.settings.localisation', { defaultValue: 'Localisation' })}
          </h2>
          <p className="text-sm text-gray-600 mt-1">{t('app.settings.hint', { defaultValue: "Set your preferred language and time zone" })}</p>
        </div>

        <div className="p-5 space-y-6">
          {/* Language */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              {t('app.settings.language', { defaultValue: 'Language' })}
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Languages size={16} className="text-gray-500 dark:text-gray-400" />
              </div>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="input w-full pl-9 pr-3"
              >
                {languages.map((lang) => (
                  <option key={lang.value} value={lang.value}>
                    {lang.label}
                  </option>
                ))}
              </select>
            </div>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {t('app.settings.languageHint', { defaultValue: "This language is used throughout the application" })}
            </p>
          </div>

          {/* Time zone */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              {t('app.settings.timezone', { defaultValue: 'Time zone' })}
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Clock size={16} className="text-gray-500 dark:text-gray-400" />
              </div>
              <select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="input w-full pl-9 pr-3"
              >
                {timezones.map((tz) => (
                  <option key={tz.value} value={tz.value}>
                    {tz.label}
                  </option>
                ))}
              </select>
            </div>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {t('app.settings.timezoneHint', { defaultValue: "All times are shown in this time zone" })}
            </p>
          </div>

          {/* Save button */}
          <div className="pt-4 flex items-center justify-between border-t border-gray-200 mt-4">
            <div>
              {isSaved && (
                <div className="flex items-center text-green-700">
                  <Check size={14} className="mr-1" />
                  <span className="text-sm font-medium">{t('app.settings.saved', { defaultValue: "Changes saved" })}</span>
                </div>
              )}
            </div>
            <button
              onClick={handleSave}
              className="btn-primary"
            >
              <Save size={16} className="mr-2" />
              {t('app.settings.save', { defaultValue: "Save the settings" })}
            </button>
          </div>
        </div>
      </div>

      {/* Display Current Settings */}
      <div className="bg-white border border-gray-200 rounded-md overflow-hidden">
        <div className="p-5 border-b border-gray-200 bg-gray-50">
          <h2 className="text-base font-semibold text-gray-800 mb-0">{t('app.settings.current', { defaultValue: "Current settings" })}</h2>
        </div>
        
        <div className="p-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-gray-50 p-4 rounded border border-gray-200">
              <div className="text-sm text-gray-600">
                {t('app.settings.currentLanguage', { defaultValue: 'Current language' })}
              </div>
              <div className="text-base font-medium text-gray-800 mt-1 flex items-center">
                <Languages size={16} className="text-blue-700 mr-2" />
                {(languages.find(lang => lang.value === currentLanguage) || {}).label || currentLanguage}
              </div>
            </div>
            
            <div className="bg-gray-50 p-4 rounded border border-gray-200">
              <div className="text-sm text-gray-600">
                {t('app.settings.currentTimezone', { defaultValue: 'Current time zone' })}
              </div>
              <div className="text-base font-medium text-gray-800 mt-1 flex items-center">
                <Clock size={16} className="text-blue-700 mr-2" />
                {currentTimezone} {/* Display the actual timezone value */}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default UserSettings;

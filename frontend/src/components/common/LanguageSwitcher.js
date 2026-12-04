import React, { useEffect, useState, useContext } from 'react';
import { useTranslation } from 'react-i18next';
import { loadLanguageTranslations } from '../../i18n';
import LanguageService from '../../services/LanguageService';
import { Globe } from 'lucide-react';

// Create a context to notify components about language changes
export const LanguageContext = React.createContext({
  refreshLanguage: () => {},
  currentLanguage: 'en'
});

/**
 * Language switcher component that allows users to change the application language
 * Uses only registered languages from the backend
 */
// Browsers report regional codes ("fr-CA", "en-US"); the registered languages are base codes. Without this the select
// matched no option and showed the first one (English) while the page ran in French - and choosing English did nothing.
export const baseLanguage = (code) => String(code || 'en').split('-')[0].toLowerCase();

const LanguageSwitcher = ({ className }) => {
  // Both namespaces: the seed keeps this label under "translation", and binding
  // only "common" left the English default standing in every language.
  const { t, i18n } = useTranslation(['translation', 'common']);
  const [selectedLanguage, setSelectedLanguage] = useState(baseLanguage(i18n.language));
  const [languages, setLanguages] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshCounter, setRefreshCounter] = useState(0);
  
  // Get registered active languages from the backend
  useEffect(() => {
    const fetchLanguages = async () => {
      setIsLoading(true);
      try {
        // Use getActiveLanguages to only get enabled languages
        const activeLanguages = await LanguageService.getActiveLanguages();
        
        if (activeLanguages && activeLanguages.length > 0) {
          // Transform the data to the format expected by the component
          const mappedLanguages = activeLanguages.map(lang => ({
            code: lang.languageCode,
            name: lang.languageName
          }));
          
          setLanguages(mappedLanguages);
        } else {
          // If no languages are returned, set at least English as fallback
          setLanguages([{ code: 'en', name: 'English' }]);
        }
      } catch (error) {
        console.error('Error fetching registered languages:', error);
        // Fallback to English only if there's an error
        setLanguages([{ code: 'en', name: 'English' }]);
      } finally {
        setIsLoading(false);
      }
    };
    
    fetchLanguages();
  }, []);

  // Set initial language from localStorage or browser preference
  useEffect(() => {
    setSelectedLanguage(baseLanguage(i18n.language));
  }, [i18n.language]);

  // Change language handler with dynamic loading
  const handleChangeLanguage = async (e) => {
    const langCode = e.target.value;
    if (langCode === i18n.language) return; // Do nothing if the selected language is the current language
    
    setIsLoading(true);
    
    try {
      console.log(`Changing language to: ${langCode}`);
      
      // First load all translations for the new language from the database
      await loadLanguageTranslations(langCode);
      
      // Then change the i18next language
      await i18n.changeLanguage(langCode);
      
      // Save the selected language preference
      localStorage.setItem('i18nextLng', langCode);
      
      console.log(`Language changed successfully to: ${langCode}`);
      
      // Force refresh all components that depend on translations
      setRefreshCounter(prev => prev + 1);
      
      // Reload dynamic translations (this creates a controlled reset of translations)
      window.dispatchEvent(new CustomEvent('language-changed', { 
        detail: { language: langCode } 
      }));
    } catch (error) {
      console.error('Error changing language:', error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <LanguageContext.Provider 
      value={{ 
        refreshLanguage: () => setRefreshCounter(prev => prev + 1), 
        currentLanguage: selectedLanguage
      }}
    >
      <div className={`${className || 'language-switcher'} relative inline-flex items-center text-gray-700 dark:text-gray-200`}>
        {isLoading ? (
          <div className="py-1 px-2 text-sm">
            <span className="animate-pulse">...</span>
          </div>
        ) : (
          <>
            <Globe size={14} className="text-gray-600 dark:text-gray-200 mr-1" />
            <select
              value={selectedLanguage}
              onChange={handleChangeLanguage}
              className="input input-sm bg-transparent dark:bg-transparent border-0 appearance-none cursor-pointer"
              aria-label={t('app.language.select', { defaultValue: 'Select language' })}
            >
              {languages
                .filter(lang => lang && lang.code)
                .map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.name || lang.code.toUpperCase()}
                  </option>
                ))
              }
            </select>
          </>
        )}
      </div>
    </LanguageContext.Provider>
  );
};

// Export a hook for components to use to listen for language changes
export const useLanguageRefresh = () => {
  return useContext(LanguageContext);
};

export default LanguageSwitcher;

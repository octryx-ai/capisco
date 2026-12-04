import i18n from '../i18n';
import TranslationService from '../services/TranslationService';
import LanguageService from '../services/LanguageService';
import { loadLanguageTranslations } from '../i18n';

/**
 * Dynamically add a new language to the application
 * @param {string} langCode - Language code (e.g., 'sv', 'ar', 'zh')
 * @param {Object} translations - Object containing translations for different namespaces
 * @param {Function} callback - Optional callback function after language is added
 * @returns {Promise} - Promise that resolves when language is added
 */
export const addLanguage = async (langCode, translations, callback) => {
  try {
    // First create the language in the backend
    await LanguageService.createLanguage({
      code: langCode,
      languageName: getLanguageNameByCode(langCode) || langCode,
      active: true
    });
    
    // Check if language resources are already loaded
    if (!i18n.hasResourceBundle(langCode, 'translation')) {
      // Add each namespace's translations
      Object.keys(translations).forEach(namespace => {
        i18n.addResourceBundle(langCode, namespace, translations[namespace], true, true);
      });
      
      // Save translations to backend
      for (const namespace of Object.keys(translations)) {
        await TranslationService.saveTranslations(langCode, namespace, translations[namespace]);
      }
      
      console.log(`Language ${langCode} added successfully`);
    }
    
    // Execute callback if provided
    if (callback && typeof callback === 'function') {
      callback(langCode);
    }
    
    return Promise.resolve(true);
  } catch (error) {
    console.error(`Error adding language ${langCode}:`, error);
    return Promise.reject(error);
  }
};

/**
 * Get all available languages in the application
 * @returns {Promise<Array>} - Promise resolving to array of language objects with code and name
 */
export const getAvailableLanguages = async () => {
  // English is the source language and always there; every other language is
  // registered in the i18n module, nothing else is assumed to exist.
  const defaultLanguages = [{ code: 'en', name: 'English' }];

  try {
    // Get languages from backend using the LanguageService with proper JWT auth
    const languages = await LanguageService.getAllLanguages();

    // Map backend languages to the expected format (backend uses languageCode, we need code)
    const backendLanguages = languages.map(lang => ({
      code: lang.languageCode,
      name: lang.languageName || getLanguageNameByCode(lang.languageCode) || lang.languageCode
    }));

    const languageMap = new Map(defaultLanguages.map(lang => [lang.code, lang]));
    backendLanguages.forEach(lang => {
      if (lang.code && !languageMap.has(lang.code)) {
        languageMap.set(lang.code, lang);
      }
    });

    return Array.from(languageMap.values());
  } catch (error) {
    console.error('Error fetching available languages:', error);
    return defaultLanguages;
  }
};

/**
 * Get native name of language by code
 * @param {string} langCode - Language code
 * @returns {string} - Native name of language
 */
export const getLanguageNameByCode = (langCode) => {
  const langNames = {
    en: 'English',
    de: 'Deutsch',
    fr: 'Français',
    it: 'Italiano',
    es: 'Español',
    pt: 'Português',
    nl: 'Nederlands',
    sv: 'Svenska',
    no: 'Norsk',
    da: 'Dansk',
    fi: 'Suomi',
    pl: 'Polski',
    ru: 'Русский',
    ja: '日本語',
    zh: '中文',
    ar: 'العربية',
    he: 'עברית',
    ko: '한국어',
    tr: 'Türkçe'
  };
  
  return langNames[langCode];
};

/**
 * Check if language is RTL (Right-to-Left)
 * @param {string} langCode - Language code
 * @returns {boolean} - True if language is RTL
 */
export const isRTL = (langCode) => {
  const rtlLanguages = ['ar', 'he', 'fa', 'ur'];
  return rtlLanguages.includes(langCode);
};

/**
 * Helper function to create a new language bundle
 * @param {string} langCode - Language code
 * @returns {Object} - Template for new language translations
 */
export const createLanguageTemplate = () => {
  return {
    translation: {
      app: {},
      navigation: {},
      auth: {},
      actions: {},
      messages: {}
    },
    common: {
      buttons: {},
      labels: {},
      pagination: {},
      validation: {},
      languages: {}
    }
  };
};

/**
 * Dynamically translate a text using the i18n system with fallback to English
 * @param {string} key - Translation key
 * @param {string} namespace - Translation namespace (default: 'translation')
 * @param {Object} options - Translation options (interpolation, etc.)
 * @returns {string} - Translated text or fallback text
 */
export const translateWithFallback = (key, namespace = 'translation', options = {}) => {
  const currentLang = i18n.language;
  let translated = i18n.t(key, { ns: namespace, ...options });
  
  // If the translation is the same as the key, it means no translation was found
  // Try fallback to English
  if (translated === key && currentLang !== 'en') {
    translated = i18n.t(key, { lng: 'en', ns: namespace, ...options });
  }
  
  return translated;
};

/**
 * Change the application language and ensure all translations are loaded
 * @param {string} langCode - Language code to switch to
 * @returns {Promise<boolean>} - Success status
 */
export const changeLanguage = async (langCode) => {
  try {
    // Load translations for this language if needed
    await loadLanguageTranslations(langCode);
    
    // Change language
    await i18n.changeLanguage(langCode);
    
    // Set the document direction for RTL languages
    document.documentElement.dir = isRTL(langCode) ? 'rtl' : 'ltr';
    
    return true;
  } catch (error) {
    console.error(`Error changing language to ${langCode}:`, error);
    return false;
  }
};
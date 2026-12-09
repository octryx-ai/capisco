import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import TranslationService from './services/TranslationService';

// Initialize i18n instance
i18n
  // Remove the Backend module since we're loading from API
  // .use(Backend)
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      // Start with empty resources, will be loaded dynamically from backend
    },
    fallbackLng: 'en', // English is the fallback language
    // A text saved empty in the language management stays empty instead of falling back to English (i18next < 27).
    returnEmptyString: true,
    // Browsers often report "en-US"/"fr-CA" - our database bundles are plain language codes (en/fr).
    // languageOnly normalises to the base code, otherwise /api/translations/en-US is loaded (empty).
    load: 'languageOnly',
    // Which languages exist is decided in the language management (database), not here: any registered language can
    // be chosen. The switcher only offers the active ones.
    supportedLngs: false,
    debug: process.env.NODE_ENV !== 'production',
    
    // Don't define specific namespaces here - they will be registered dynamically
    defaultNS: 'translation',
    
    interpolation: {
      escapeValue: false // React already safes from XSS
    },
    
    detection: {
      order: ['querystring', 'cookie', 'localStorage', 'navigator', 'htmlTag'],
      lookupQuerystring: 'lng',
      lookupCookie: 'i18next',
      lookupLocalStorage: 'i18nextLng',
      caches: ['localStorage', 'cookie']
    },
    
    // Missing key handling: a key without a default would show raw (e.g. a page text published after this tab loaded
    // its translations) - fetch the bundle again, see refreshForMissingKey. Nothing is sent anywhere (no backend).
    saveMissing: true,
    missingKeyHandler: (lngs, ns, key, fallbackValue) => {
      if (fallbackValue === undefined || fallbackValue === key) refreshForMissingKey(key);
    },
    // Re-render translated components when a bundle is (re)added, so freshly loaded texts replace raw keys at once.
    react: { bindI18nStore: 'added' },
    
    // Disable loading from backend files
    backend: {
      loadPath: '/dummy-path', // This prevents actual file loading attempts
      allowMultiLoading: false
    }
  });

// Console access for debugging: window.i18next
if (typeof window !== 'undefined') { window.i18next = i18n; }

// No texts without a sign-in: the server answers /api/translations only to a
// signed-in caller.
// Bundles are loaded for the session AuthProvider has confirmed, never for a
// bearer merely found in storage; before that the login page shows its
// built-in English texts (translate(key, default)).
let translationSessionToken = null;
let translationGeneration = 0;
const languageRequests = new Map();

// A key the loaded bundle does not know: texts published after this tab loaded its translations (a new page section)
// would otherwise stay raw until a reload. Fetch the current language again - at most once a minute, and never again
// for keys that were still missing after a fresh fetch (really untranslated keys must not cause polling).
const MISSING_REFRESH_MS = 60 * 1000;
const missingAfterRefresh = new Set();
let pendingMissing = new Set();
let lastMissingRefresh = 0;
let missingTimer = null;
export const refreshForMissingKey = (key) => {
  // Signed out there is nothing to fetch - and a login-page key must not be marked missing for the session after it.
  if (!translationSessionToken) return;
  if (!key || !String(key).includes('.') || missingAfterRefresh.has(key)) return;
  pendingMissing.add(key);
  if (missingTimer) return;
  const wait = Math.max(0, lastMissingRefresh + MISSING_REFRESH_MS - Date.now());
  missingTimer = setTimeout(async () => {
    const asked = pendingMissing;
    pendingMissing = new Set();
    missingTimer = null;
    lastMissingRefresh = Date.now();
    const lng = (i18n.resolvedLanguage || i18n.language || 'en').split('-')[0];
    try {
      await loadLanguageTranslations(lng);
    } finally {
      asked.forEach(k => { if (!i18n.exists(k)) missingAfterRefresh.add(k); });
    }
  }, wait || 300);
};

export const clearTranslationSession = () => {
  translationGeneration += 1;
  translationSessionToken = null;
  TranslationService.confirmedSessionToken = null;
  languageRequests.clear();
  // Core is also copied into "translation": clear every loaded bundle, not
  // just core, so an account switch cannot retain private keys or namespaces.
  for (const [language, namespaces] of Object.entries(i18n.store?.data || {})) {
    for (const namespace of Object.keys(namespaces)) i18n.removeResourceBundle(language, namespace);
  }
  TranslationService.namespaceCache = null;
  TranslationService.namespaceDetails = null;
  TranslationService.namespaceCacheTimestamp = 0;
};

export const confirmTranslationSession = async (token) => {
  clearTranslationSession();
  translationSessionToken = token;
  TranslationService.confirmedSessionToken = token;
  const generation = translationGeneration;
  // A language change during the request must also be ready before the app
  // opens. Language selection and the server's namespace ACL stay unchanged.
  let language;
  do {
    language = i18n.language || 'en';
    const loaded = await loadLanguageTranslations(language);
    if (generation !== translationGeneration) return false;
    if (!loaded) throw new Error('Translations could not be loaded.');
  } while (language !== (i18n.language || 'en'));
  return true;
};

// Helper function to load translations for a specific language
export const loadLanguageTranslations = async (langCode) => {
  // Use the base code: browsers return "en-US"/"fr-CA", the database bundles are en/fr
  langCode = (langCode || 'en').split('-')[0].toLowerCase();
  const generation = translationGeneration;
  const token = translationSessionToken;
  // Without a confirmed session the server would answer 401: do not ask.
  if (!token) return false;
  const pending = languageRequests.get(langCode);
  if (pending?.generation === generation) return pending.promise;
  const request = { generation, promise: null };
  languageRequests.set(langCode, request);
  const current = () => generation === translationGeneration && languageRequests.get(langCode) === request;
  request.promise = (async () => {
  try {
    console.log(`------------------------------`);
    console.log(`Loading translations for language: ${langCode}`);
    const translations = await TranslationService.fetchTranslations(langCode, { token });
    if (!current()) return false;
    
    if (!translations) {
      console.error(`No translations received for language: ${langCode}`);
      return false;
    }
    
    // Process translations based on the response format
    let processedTranslations = {};
    
    // Log the raw response for debugging
    console.log(`Raw translations data format:`, typeof translations, 
                Array.isArray(translations) ? 'array' : 'not array');
    
    // Handle array format
    if (Array.isArray(translations)) {
      translations.forEach(entry => {
        const namespace = entry.namespace || 'translation';
        const mappedNamespace = mapNamespace(namespace);
        
        if (!processedTranslations[mappedNamespace]) {
          processedTranslations[mappedNamespace] = {};
        }
        
        processedTranslations[mappedNamespace][entry.key] = entry.text;
        
        // Debug specific keys we're interested in
        if (entry.key === 'actions.search') {
          console.log(`Found actions.search translation: "${entry.text}" in namespace: ${namespace} -> ${mappedNamespace}`);
        }
      });
    }
    // Handle object format
    else if (typeof translations === 'object') {
      // Process namespaced structure where translations is an object with namespace keys
      // Each namespace contains a map of translation keys to values
      Object.keys(translations).forEach(namespace => {
        const mappedNamespace = mapNamespace(namespace);
        
        if (!processedTranslations[mappedNamespace]) {
          processedTranslations[mappedNamespace] = {};
        }
        
        // Check if the namespace value is an object containing translation key-value pairs
        if (translations[namespace] && typeof translations[namespace] === 'object') {
          Object.keys(translations[namespace]).forEach(key => {
            const value = translations[namespace][key];
            processedTranslations[mappedNamespace][key] = value;
            
            // Debug specific keys we're interested in
            if (key === 'actions.search' || key === 'navigation.dashboard') {
              console.log(`Found ${key} translation: "${value}" in namespace: ${namespace} -> ${mappedNamespace}`);
            }
          });
        }
      });
      
      // If no processed translations found with the above method, try the old implementation
      if (Object.keys(processedTranslations).length === 0 || 
          !Object.values(processedTranslations).some(ns => Object.keys(ns).length > 0)) {
        const possibleDataFields = ['data', 'translations', 'items', 'content'];
        
        // Check if data is nested under a property
        for (const field of possibleDataFields) {
          if (translations[field] && Array.isArray(translations[field])) {
            translations[field].forEach(entry => {
              const namespace = entry.namespace || 'translation';
              const mappedNamespace = mapNamespace(namespace);
              
              if (!processedTranslations[mappedNamespace]) {
                processedTranslations[mappedNamespace] = {};
              }
              
              processedTranslations[mappedNamespace][entry.key] = entry.text;
              
              // Debug specific keys
              if (entry.key === 'actions.search') {
                console.log(`Found actions.search translation: "${entry.text}" in namespace: ${namespace} -> ${mappedNamespace}`);
              }
            });
            break; // Found data, no need to check other fields
          }
        }
        
        // If no nested data found, try direct object properties
        if (Object.keys(processedTranslations).length === 0 || 
            !Object.values(processedTranslations).some(ns => Object.keys(ns).length > 0)) {
          // Try to process directly if it's a flat object
          Object.keys(translations).forEach(key => {
            const value = translations[key];
            if (typeof value === 'string') {
              if (!processedTranslations.translation) {
                processedTranslations.translation = {};
              }
              processedTranslations.translation[key] = value;
            } else if (value && typeof value === 'object') {
              const namespace = value.namespace || 'translation';
              const mappedNamespace = mapNamespace(namespace);
              
              if (!processedTranslations[mappedNamespace]) {
                processedTranslations[mappedNamespace] = {};
              }
              
              if (value.key && value.text) {
                processedTranslations[mappedNamespace][value.key] = value.text;
              }
            }
          });
        }
      }
    }
    
    if (!current()) return false;
    if (!Object.keys(processedTranslations.core || {}).length) {
      // A language without texts yet (a fresh installation seeds English only, a browser asks for German) shows
      // English instead of failing the sign-in.
      if (langCode === 'en') return false;
      console.warn(`No texts for language "${langCode}", English is shown`);
      const english = await loadLanguageTranslations('en');
      return current() && english;
    }
    // English is the source of every text and the fallback: a key a language does not have yet shows in English,
    // not as a raw key. So English is always loaded next to the chosen language.
    if (langCode !== 'en') {
      const english = await loadLanguageTranslations('en');
      if (!current()) return false;
      if (!english) console.warn('English fallback texts could not be loaded');
    }
    // Log the processed translations for debugging
    console.log(`Processed translations:`, Object.keys(processedTranslations).join(', '));
    
    // Ensure we have the default namespaces
    const ensureNamespaces = ['translation', 'common', 'core'];
    for (const ns of ensureNamespaces) {
      if (!processedTranslations[ns]) {
        processedTranslations[ns] = {};
      }
    }
    
    // Collect all namespace names to ensure they're registered with i18next
    const allNamespaces = [...new Set([...ensureNamespaces, ...Object.keys(processedTranslations)])];
    
    // Make sure all namespaces are registered with i18n
    allNamespaces.forEach(ns => {
      // Check if this namespace is already registered
      if (!i18n.options.ns.includes(ns)) {
        // Register new namespace with i18n
        i18n.options.ns.push(ns);
        console.log(`Registered new namespace: ${ns}`);
      }
    });
    
    // Clear existing translations for this language before adding new ones
    allNamespaces.forEach(ns => {
      i18n.removeResourceBundle(langCode, ns);
    });
    
    // Add processed translations to i18next
    Object.keys(processedTranslations).forEach(namespace => {
      if (Object.keys(processedTranslations[namespace]).length > 0) {
        i18n.addResourceBundle(langCode, namespace, processedTranslations[namespace], true, true);
        console.log(`Added ${Object.keys(processedTranslations[namespace]).length} translations to namespace "${namespace}" for language "${langCode}"`);
        
        // Additional step: Add core translations to translation namespace for backward compatibility
        if (namespace === 'core') {
          i18n.addResourceBundle(langCode, 'translation', processedTranslations[namespace], true, true);
          console.log(`Duplicated core translations to the translation namespace for backward compatibility`);
        }
      }
    });
    
    // Force refresh all active components that use i18next
    i18n.reloadResources(langCode).then(() => {
      console.log(`Reloaded resources for language: ${langCode}`);
      console.log(`------------------------------`);
    });
    
    return true;
  } catch (error) {
    console.error(`Error loading translations for language ${langCode}:`, error);
    return false;
  }
  })().finally(() => {
    if (languageRequests.get(langCode) === request) languageRequests.delete(langCode);
  });
  return request.promise;
};

// Helper function to map backend namespaces to i18next namespaces
function mapNamespace(backendNamespace) {
  // If no namespace provided, return default
  if (!backendNamespace) return 'translation';
  
  // Get the cached mappings from TranslationService
  const mappings = TranslationService.namespaceCache;
  
  // Convert to lowercase for case-insensitive matching
  const lowercaseNamespace = backendNamespace.toLowerCase();
  
  // If we have cached mappings, use them
  if (mappings && Object.keys(mappings).length > 0) {
    // First check if we have a direct mapping
    if (mappings[lowercaseNamespace]) {
      return mappings[lowercaseNamespace];
    }
    
    // Then check if the namespace contains "core"
    if (lowercaseNamespace.includes('core')) {
      console.log(`Mapping namespace "${backendNamespace}" to "core" namespace`);
      return 'core';
    }
  } else {
    // Fallback to basic mapping if cache isn't available yet
    const basicMapping = {
      'core system': 'core',
      'core': 'core',
      'common': 'common',
      'common ui elements': 'common',
      'general translations': 'translation',
      'translation': 'translation'
    };
    
    if (basicMapping[lowercaseNamespace]) {
      return basicMapping[lowercaseNamespace];
    }
    
    if (lowercaseNamespace.includes('core')) {
      return 'core';
    }
  }
  
  // Return the original namespace name for dynamic namespaces
  // This allows any namespace from the backend to work without hardcoding
  return backendNamespace;
}

// Helper function to test if a specific translation exists
function testSpecificTranslation(lang, key, namespace) {
  const exists = i18n.exists(key, { lng: lang, ns: namespace });
  const value = exists ? i18n.t(key, { lng: lang, ns: namespace }) : 'not found';
  console.log(`Testing "${key}" in ${namespace} (${lang}): ${exists ? 'exists' : 'missing'}, value: "${value}"`);
}

// A language switch reloads the bundles of the confirmed session; signed out it does nothing (no public bootstrap read).
i18n.on('languageChanged', (newLang) => { void loadLanguageTranslations(newLang); });

export default i18n;

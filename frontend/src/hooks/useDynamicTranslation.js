import { useCallback, useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Fills placeholders i18next left standing: the older single-brace {name} spelling next to i18next's {{name}}. Only
 * names the caller passed are replaced, so help texts showing "{fieldName}" keep their braces.
 */
const fillPlaceholders = (text, values) => {
  if (typeof text !== 'string') return text;
  return Object.keys(values).reduce((out, name) => out
    .replace(new RegExp(`\\{\\{${name}\\}\\}`, 'g'), values[name])
    .replace(new RegExp(`\\{${name}\\}`, 'g'), values[name]), text);
};

/**
 * Custom hook for handling dynamic translations with fallbacks
 * Now that translations are loaded into i18next, this hook mostly serves as a wrapper
 * that provides consistent translation behavior across the application
 */
const useDynamicTranslation = () => {
  const { t, i18n } = useTranslation(['translation', 'common', 'core']);
  const [currentLanguage, setCurrentLanguage] = useState(i18n.language);
  
  // Track language changes
  useEffect(() => {
    if (i18n.language !== currentLanguage) {
      setCurrentLanguage(i18n.language);
    }
  }, [i18n.language, currentLanguage]);

  /**
   * Translates a key across all namespaces with fallback
   * @param {string} key - The translation key 
   * @param {string} fallback - The fallback text to display if no translation exists
   * @param {Object|string} options - Optional interpolation parameters or namespace string
   * @param {string} namespace - Optional specific namespace when options contains interpolation params
   * @returns {string} The translated text or fallback
   */
  const translate = useCallback((key, fallback, options, namespace) => {
    if (!key) return fallback || '';
    
    // Handle the different parameter combinations
    let interpolation = {};
    let ns = null;
    
    // Determine if options is a namespace (string) or interpolation params (object)
    if (typeof options === 'string') {
      ns = options; // options is a namespace string
    } else if (options && typeof options === 'object') {
      interpolation = options; // options is an interpolation object
      
      if (typeof namespace === 'string') {
        ns = namespace; // if 4th param is provided, use it as namespace
      }
    }
    
    // Special debug for certain keys
    const isDebugKey = key === 'actions.search' || key.startsWith('navigation.');
    if (isDebugKey) {
      console.log(`[useDynamicTranslation] Looking for "${key}" translation in language: ${i18n.language}`);
    }
    
    // 1. If a specific namespace is provided, check it first
    if (ns && i18n.exists(key, { ns })) {
      const translation = fillPlaceholders(i18n.t(key, { ns, ...interpolation }), interpolation);
      if (isDebugKey) {
        console.log(`[useDynamicTranslation] Found "${key}" in specified namespace "${ns}": "${translation}"`);
      }
      return translation;
    }
    
    // 2. Check if the key has a namespace prefix (e.g. "navigation.dashboard")
    const parts = key.split('.');
    if (parts.length > 1) {
      const possibleNamespace = parts[0];
      // Ensure we have an array of namespaces to check against
      const nsOptions = Array.isArray(i18n.options.ns) ? i18n.options.ns : [i18n.options.ns].filter(Boolean);
      
      // Check if this namespace exists in i18n options
      if (nsOptions.includes(possibleNamespace)) {
        // Try the key directly in that namespace
        const nsKey = key.substring(key.indexOf('.') + 1); // Get everything after first dot
        if (i18n.exists(nsKey, { ns: possibleNamespace })) {
          const translation = fillPlaceholders(
            i18n.t(nsKey, { ns: possibleNamespace, ...interpolation }), interpolation);
          if (isDebugKey) {
            console.log(`[useDynamicTranslation] Found "${nsKey}" in namespace "${possibleNamespace}" from key prefix: "${translation}"`);
          }
          return translation;
        }
      }
    }
    
    // 3. Try each namespace in order until we find a translation
    // Ensure namespaces is always a valid array
    let namespaces = ['translation', 'common', 'core']; // Default fallback namespaces
    
    if (i18n.options && i18n.options.ns) {
      if (Array.isArray(i18n.options.ns)) {
        namespaces = i18n.options.ns;
      } else if (typeof i18n.options.ns === 'string') {
        namespaces = [i18n.options.ns];
      }
    }
    
    // Safeguard against invalid namespaces
    if (!Array.isArray(namespaces)) {
      console.error('[useDynamicTranslation] Invalid namespaces configuration:', namespaces);
      namespaces = ['translation', 'common', 'core'];
    }
    
    // Now safely iterate through the array of namespaces
    for (const namespace of namespaces) {
      if (i18n.exists(key, { ns: namespace })) {
        const translation = fillPlaceholders(i18n.t(key, { ns: namespace, ...interpolation }), interpolation);
        if (isDebugKey) {
          console.log(`[useDynamicTranslation] Found "${key}" in namespace "${namespace}": "${translation}"`);
        }
        return translation;
      }
    }
    
    // Return fallback with interpolation if no translation found
    if (isDebugKey) {
      console.warn(`[useDynamicTranslation] "${key}" not found in any namespace, using fallback: "${fallback}"`);
    }
    
    // Apply interpolation to the fallback text if no translation was found
    if (Object.keys(interpolation).length > 0 && typeof fallback === 'string') {
      return fillPlaceholders(fallback, interpolation);
    }

    return fallback || key;
  }, [i18n]);

  return {
    translate,
    currentLanguage,
    i18n // Export i18n instance for direct access if needed
  };
};

export default useDynamicTranslation;
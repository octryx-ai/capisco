import axios from 'axios';
import { takeEarly } from './earlyResponses';
import { devLog, errorLog } from '../utils/logger'; 

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:8081';

// Helper to get auth headers
const getAuthHeaders = () => {
  const token = localStorage.getItem('auth_token');
  
  // Check if token exists and log debug info
  if (!token) {
    devLog('Warning: No authentication token available when accessing translations');
    // Return headers without Authorization to avoid sending 'Bearer null'
    return {
      headers: {
        'Content-Type': 'application/json'
      }
    };
  }
  
  return {
    headers: {
      'Authorization': token, // Token already includes 'Bearer ' prefix
      'Content-Type': 'application/json'
    }
  };
};

/**
 * Service for fetching and managing translations from the backend
 */
class TranslationService {
  constructor() {
    // Set only by the verified translation-session lifecycle, never storage bootstrap.
    this.confirmedSessionToken = null;
    // Initialize namespace cache
    this.namespaceCache = null;
    this.namespaceDetails = null; // Will store additional info like isPublic status
    this.namespaceCacheTimestamp = 0;
    this.CACHE_LIFETIME = 5 * 60 * 1000; // 5 minutes cache lifetime
  }

  /**
   * Check if current user is authenticated
   * @returns {boolean} - Whether the user has an auth token
   */
  isAuthenticated() {
    return !!localStorage.getItem('auth_token');
  }

  /**
   * Check if namespace requires authentication
   * @param {string} namespace - The namespace to check
   * @returns {boolean} - Whether the namespace requires authentication
   */
  isProtectedNamespace(namespace) {
    // Use the namespace cache if available
    if (this.namespaceCache && this.namespaceDetails) {
      const normalizedNamespace = namespace.toLowerCase();
      
      // Look up the namespace in our cached details
      const namespaceInfo = this.namespaceDetails[normalizedNamespace];
      if (namespaceInfo) {
        // If we have details about this namespace, check if it's public
        return !namespaceInfo.isPublic;
      }
    }
    
    // Fallback: Core system namespaces that always require authentication
    const alwaysProtectedNamespaces = ['core', 'navigation', 'admin'];
    return alwaysProtectedNamespaces.includes(namespace);
  }

  /**
   * Fetch all translations for a specific language
   * @param {string} langCode - Language code (e.g., 'en', 'de')
   * @returns {Promise<Object>} - Promise resolving to translations organized by namespace
   */
  async fetchTranslations(langCode, { token = this.confirmedSessionToken } = {}) {
    try {
      const isAuthenticated = !!token;
      
      // Always pass the authentication status to include private namespaces for logged-in users
      const url = `${API_URL}/api/translations/${langCode}?authenticated=${isAuthenticated}`;
      
      // Log for debugging
      devLog(`Fetching translations for ${langCode} with auth=${isAuthenticated}`, url);
      
      // Signed in: index.html may already have asked for exactly these texts (earlyResponses.js).
      const early = isAuthenticated ? takeEarly('GET', url) : null;
      const answer = early ? await early : null;
      const response = answer ? { data: JSON.parse(answer.body) }
        : await axios.get(url, { headers: token ? { Authorization: token } : {} });
      
      // Check if the core namespace is included in the response
      if (isAuthenticated && response.data) {
        const hasCore = Object.keys(response.data).includes('core');
        devLog(`Translations loaded, core namespace ${hasCore ? 'included' : 'missing'}`, 
               { namespaces: Object.keys(response.data) });
      }
      
      return response.data;
    } catch (error) {
      errorLog(`Error fetching translations for ${langCode}:`, error);
      throw error;
    }
  }

  /**
   * Fetch translations for a specific namespace
   * @param {string} langCode - Language code (e.g., 'en', 'de')
   * @param {string} namespace - Namespace (e.g., 'translation', 'common')
   * @returns {Promise<Object>} - Promise resolving to translations for the namespace
   */
  async fetchNamespaceTranslations(langCode, namespace) {
    try {
      const isAuthenticated = !!localStorage.getItem('auth_token');
      
      // When authenticated, always pass authenticated=true for all namespaces
      let url = `${API_URL}/api/translations/${langCode}/${namespace}`;
      if (isAuthenticated) {
        url += '?authenticated=true';
      }
      
      devLog(`Fetching translations for namespace ${namespace} with auth=${isAuthenticated}, url=${url}`);
      
      const response = await axios.get(url, getAuthHeaders());
      return response.data;
    } catch (error) {
      // More specific error handling
      if (error.response) {
        if (error.response.status === 403) {
          errorLog(`Access denied for ${namespace} namespace. You may need higher permissions.`);
          return { 
            __authError: `Access denied for "${namespace}" namespace translations. You may need admin privileges.` 
          };
        } else if (error.response.status === 401) {
          errorLog(`Authentication expired for ${namespace} namespace. Please log in again.`);
          return { 
            __authError: `Your session has expired. Please log in again to access "${namespace}" translations.` 
          };
        }
      }
      
      errorLog(`Error fetching ${namespace} translations for ${langCode}:`, error);
      return {};
    }
  }

  /**
   * Get a single translation
   * @param {string} langCode - Language code
   * @param {string} namespace - Namespace
   * @param {string} key - Translation key
   * @returns {Promise<string>} - Promise resolving to translation or null
   */
  async getTranslation(langCode, namespace, key) {
    try {
      const response = await axios.get(`${API_URL}/api/translations/${langCode}/${namespace}/${key}`, getAuthHeaders());
      return response.data;
    } catch (error) {
      errorLog(`Error fetching translation for ${key}:`, error);
      return null;
    }
  }

  /**
   * Save translation with proper authentication checking
   * @param {string} langCode - Language code
   * @param {string} namespace - Namespace
   * @param {string} key - Translation key
   * @param {string} value - Translation value
   * @returns {Promise<Object>} - Promise resolving to the saved translation or error
   */
  async saveTranslation(langCode, namespace, key, value) {
    try {
      const headers = getAuthHeaders();
      headers.headers['Content-Type'] = 'text/plain';
      
      // Add authenticated=true parameter for protected namespaces
      let url = `${API_URL}/api/translations/${langCode}/${namespace}/${key}`;
      if (this.isProtectedNamespace(namespace)) {
        url += '?authenticated=true';
      }
      
      const response = await axios.post(url, value, headers);
      return response.data;
    } catch (error) {
      if (error.response && error.response.status === 403) {
        errorLog(`Permission denied: You don't have access to modify translations in the ${namespace} namespace`);
        error.permissionDenied = true;
      } else {
        errorLog(`Error saving translation for ${key}:`, error);
      }
      throw error;
    }
  }

  /**
   * Add or update multiple translations for a namespace
   * @param {string} langCode - Language code
   * @param {string} namespace - Namespace
   * @param {Object} translations - Map of translation keys to values
   * @returns {Promise<Object>} - Promise resolving to response status
   */
  async saveTranslations(langCode, namespace, translations) {
    try {
      // Add authenticated=true parameter for protected namespaces
      let url = `${API_URL}/api/translations/${langCode}/${namespace}`;
      if (this.isProtectedNamespace(namespace)) {
        url += '?authenticated=true';
      }
      
      const response = await axios.post(url, translations, getAuthHeaders());
      return response.data;
    } catch (error) {
      errorLog(`Error saving translations for ${namespace}:`, error);
      throw error;
    }
  }
  
  /**
   * Delete a translation
   * @param {string} langCode - Language code
   * @param {string} namespace - Namespace
   * @param {string} key - Translation key
   * @returns {Promise<void>} - Promise resolving when deletion is complete
   */
  async deleteTranslation(langCode, namespace, key) {
    try {
      await axios.delete(`${API_URL}/api/translations/${langCode}/${namespace}/${key}`, getAuthHeaders());
    } catch (error) {
      errorLog(`Error deleting translation for ${key}:`, error);
      throw error;
    }
  }

  /**
   * Get all translation keys for a namespace
   * @param {string} namespace - Namespace
   * @returns {Promise<Array>} - Promise resolving to array of translation keys
   */
  async getTranslationKeys(namespace = 'translation') {
    try {
      const response = await axios.get(`${API_URL}/api/translations/keys/${namespace}`, getAuthHeaders());
      return response.data;
    } catch (error) {
      errorLog(`Error fetching translation keys for ${namespace}:`, error);
      return [];
    }
  }

  /**
   * Export translations for a language
   * @param {string} langCode - Language code
   * @returns {Promise<Object>} - Promise resolving to export data
   */
  async exportTranslations(langCode) {
    try {
      const response = await axios.get(`${API_URL}/api/translations/export/${langCode}`, getAuthHeaders());
      return response.data;
    } catch (error) {
      errorLog(`Error exporting translations for ${langCode}:`, error);
      throw error;
    }
  }
  
  /**
   * Import translations from JSON
   * @param {Object} importData - Import data containing languageCode, languageName, and translations
   * @returns {Promise<Object>} - Promise resolving to import status
   */
  async importTranslations(importData) {
    try {
      const response = await axios.post(`${API_URL}/api/translations/import`, importData, getAuthHeaders());
      return response.data;
    } catch (error) {
      errorLog('Error importing translations:', error);
      throw error;
    }
  }

  /**
   * Initialize default translations (for system setup)
   * @returns {Promise<Object>} - Promise resolving to response status
   */
  async initializeDefaultTranslations() {
    try {
      const response = await axios.post(`${API_URL}/api/translations/init`, {}, getAuthHeaders());
      return response.data;
    } catch (error) {
      errorLog('Error initializing default translations:', error);
      throw error;
    }
  }

  /**
   * Get all registered namespaces with their keys
   * @param {boolean} authenticated - Whether to include authenticated namespaces
   * @returns {Promise<Array>} - Promise resolving to array of namespace objects
   */
  async getRegisteredNamespaces(authenticated = false) {
    try {
      // Always pass authenticated=true if we have a token
      const isAuthenticated = !!localStorage.getItem('auth_token');
      
      const response = await axios.get(
        `${API_URL}/api/translations/namespaces`, 
        { 
          ...getAuthHeaders(),
          params: { authenticated: isAuthenticated }
        }
      );
      return response.data;
    } catch (error) {
      errorLog('Error fetching namespaces:', error);
      return [];
    }
  }

  /**
   * Fetch translations and format them for i18next
   * @param {string} language - Language code
   * @returns {Promise<Object>} - Promise resolving to i18next-compatible resources
   */
  async fetchAndFormatTranslations(language) {
    try {
      const translations = await this.fetchTranslations(language);
      const resources = this.formatTranslationsForI18next(translations);
      return resources;
    } catch (error) {
      errorLog(`Error fetching and formatting translations for ${language}:`, error);
      return {};
    }
  }

  /**
   * Synchronous version of namespace mapping (uses cached mappings only)
   * @param {string} backendNamespace - Namespace from the backend
   * @returns {string} - Mapped namespace for i18next
   */
  mapNamespaceSync(backendNamespace) {
    // If no namespace provided, return default
    if (!backendNamespace) return 'translation';
    
    // Use cache if available, otherwise use default mappings
    const mappings = this.namespaceCache || {
      'core': 'core',
      'core system': 'core',
      'common': 'common',
      'common ui elements': 'common',
      'translation': 'translation',
      'general translations': 'translation'
    };
    
    // Normalize namespace to lowercase for case-insensitive matching
    const normalizedNamespace = backendNamespace.toLowerCase();
    
    // Use the mapping if it exists, otherwise return the original namespace
    // This allows dynamic namespaces to work without hardcoding
    return mappings[normalizedNamespace] || backendNamespace;
  }

  /**
   * Map backend namespaces to frontend i18next namespaces
   * @param {string} backendNamespace - Namespace from the backend
   * @returns {string} - Mapped namespace for i18next
   */
  async mapNamespace(backendNamespace) {
    // If no namespace provided, return default
    if (!backendNamespace) return 'translation';
    
    // Get dynamic mappings
    const mappings = await this.loadNamespaceMappings();
    
    // Normalize namespace to lowercase for case-insensitive matching
    const normalizedNamespace = backendNamespace.toLowerCase();
    
    // Use the mapping if it exists, otherwise fall back to 'translation'
    return mappings[normalizedNamespace] || 'translation';
  }

  /**
   * Load namespaces from the backend and cache them
   * @returns {Promise<Object>} - Promise resolving to namespace mapping object
   */
  async loadNamespaceMappings() {
    // Check if we have a valid cache
    const now = Date.now();
    if (this.namespaceCache && (now - this.namespaceCacheTimestamp < this.CACHE_LIFETIME)) {
      devLog('Using cached namespace mappings');
      return this.namespaceCache;
    }

    try {
      const namespaces = await this.getRegisteredNamespaces();
      
      // Convert namespaces array to a mapping object
      const mappings = {};
      const namespaceDetails = {};
      
      // Process the namespaces and normalize them
      namespaces.forEach(ns => {
        if (ns.namespaceKey && ns.displayName) {
          // Map the display name to the internal namespace key
          // e.g., 'Core System' -> 'core'
          mappings[ns.displayName.toLowerCase()] = ns.namespaceKey;
          
          // Also map the namespace key to itself to ensure we can map already-normalized keys
          mappings[ns.namespaceKey.toLowerCase()] = ns.namespaceKey;
          
          // Store additional namespace details for access control
          namespaceDetails[ns.namespaceKey.toLowerCase()] = {
            id: ns.id,
            key: ns.namespaceKey,
            displayName: ns.displayName,
            isPublic: !!ns.isPublic,
            description: ns.description || ''
          };
        }
      });
      
      // Ensure default namespaces are always available
      const defaultMappings = {
        'core': 'core',
        'core system': 'core',
        'common': 'common',
        'common ui elements': 'common',
        'general translations': 'translation',
        'translation': 'translation'
      };
      
      // Add default namespace details for critical namespaces
      const defaultDetails = {
        'core': { key: 'core', displayName: 'Core System', isPublic: false },
        'common': { key: 'common', displayName: 'Common', isPublic: true },
        'translation': { key: 'translation', displayName: 'General Translations', isPublic: true }
      };
      
      // Combine with defaults (but prefer actual backend values if they exist)
      const combinedMappings = { ...defaultMappings, ...mappings };
      
      // Also combine the namespace details
      Object.keys(defaultDetails).forEach(key => {
        if (!namespaceDetails[key]) {
          namespaceDetails[key] = defaultDetails[key];
        }
      });
      
      devLog('Loaded namespace mappings from backend', combinedMappings);
      devLog('Namespace details:', namespaceDetails);
      
      // Cache the results
      this.namespaceCache = combinedMappings;
      this.namespaceDetails = namespaceDetails;
      this.namespaceCacheTimestamp = now;
      
      return combinedMappings;
    } catch (error) {
      errorLog('Error loading namespace mappings:', error);
      
      // Return default mappings if there's an error
      const fallbackMappings = {
        'core': 'core',
        'core system': 'core',
        'common': 'common',
        'common ui elements': 'common',
        'translation': 'translation',
        'general translations': 'translation'
      };
      
      return fallbackMappings;
    }
  }
}

export default new TranslationService();
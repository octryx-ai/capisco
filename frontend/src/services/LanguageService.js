import axios from 'axios';
import { devLog, errorLog } from '../utils/logger'; // Import centralized logging

const API_URL = process.env.REACT_APP_BACKEND_URL || process.env.REACT_APP_API_URL || 'http://localhost:8081';

/**
 * Helper to get auth headers
 * @returns {Object} - Authorization headers
 */
const getAuthHeaders = () => {
  const token = localStorage.getItem('auth_token');
  return {
    headers: {
      'Authorization': token || '', // Token already includes 'Bearer ' prefix
      'Content-Type': 'application/json'
    }
  };
};

/**
 * Service for managing languages in the application
 */
class LanguageService {
  /**
   * Get all available languages
   * @returns {Promise<Array>} - Promise resolving to array of language objects
   */
  async getAllLanguages() {
    try {
      const response = await axios.get(`${API_URL}/api/languages`, getAuthHeaders());
      return response.data;
    } catch (error) {
      errorLog('Error fetching languages:', error);
      return [];
    }
  }

  /**
   * Get active languages only
   * @returns {Promise<Array>} - Promise resolving to array of active language objects
   */
  async getActiveLanguages() {
    try {
      const response = await axios.get(`${API_URL}/api/languages/active`, getAuthHeaders());
      return response.data;
    } catch (error) {
      errorLog('Error fetching active languages:', error);
      return [];
    }
  }

  /**
   * Get a language by code
   * @param {string} code - Language code
   * @returns {Promise<Object>} - Promise resolving to language object
   */
  async getLanguageByCode(code) {
    try {
      const response = await axios.get(`${API_URL}/api/languages/${code}`, getAuthHeaders());
      return response.data;
    } catch (error) {
      errorLog(`Error fetching language with code ${code}:`, error);
      return null;
    }
  }

  /**
   * Create a new language
   * @param {Object} language - Language object with code and name
   * @returns {Promise<Object>} - Promise resolving to created language
   */
  async createLanguage(language) {
    try {
      const response = await axios.post(
        `${API_URL}/api/languages`,
        language,
        getAuthHeaders()
      );
      return response.data;
    } catch (error) {
      errorLog('Error creating language:', error);
      throw error;
    }
  }

  /**
   * Update a language
   * @param {string} code - Language code
   * @param {Object} language - Updated language object
   * @returns {Promise<Object>} - Promise resolving to updated language
   */
  async updateLanguage(code, language) {
    try {
      const response = await axios.put(
        `${API_URL}/api/languages/${code}`,
        language,
        getAuthHeaders()
      );
      return response.data;
    } catch (error) {
      errorLog(`Error updating language with code ${code}:`, error);
      throw error;
    }
  }

  /**
   * Delete a language
   * @param {string} code - Language code
   * @returns {Promise<void>} - Promise resolving when deletion is complete
   */
  async deleteLanguage(code) {
    try {
      await axios.delete(`${API_URL}/api/languages/${code}`, getAuthHeaders());
    } catch (error) {
      errorLog(`Error deleting language with code ${code}:`, error);
      throw error;
    }
  }

  /**
   * Enable or disable a language
   * @param {string} code - Language code
   * @param {boolean} active - Whether the language should be active
   * @returns {Promise<Object>} - Promise resolving to updated language
   */
  async setLanguageStatus(code, active) {
    try {
      const response = await axios.patch(
        `${API_URL}/api/languages/${code}/status`,
        { active },
        getAuthHeaders()
      );
      return response.data;
    } catch (error) {
      errorLog(`Error updating status for language ${code}:`, error);
      throw error;
    }
  }
}

export default new LanguageService();
import axios from 'axios';
import { devLog, errorLog } from '../utils/logger'; // Import centralized logging utilities

// Helper to get backend URL
const getBackendUrl = () => {
  return process.env.REACT_APP_BACKEND_URL || 'http://localhost:8081';
};

// Helper to get auth headers
const getAuthHeaders = () => {
  const token = localStorage.getItem('auth_token');
  return {
    headers: {
      'Authorization': token || '', // Use token directly as it's already stored with 'Bearer ' prefix
      'Content-Type': 'application/json'
    }
  };
};

// Helper to get headers without authorization (for public endpoints)
const getPublicHeaders = () => {
  return {
    headers: {
      'Content-Type': 'application/json'
    }
  };
};

// We can remove the sanitizeForLogging function since we now use the centralized one in logger.js

const authService = {
  // General Auth Settings
  getAuthSettings: async () => {
    devLog('Fetching auth settings');
    const response = await axios.get(`${getBackendUrl()}/api/auth/settings`, getAuthHeaders());
    return response;
  },

  updateAuthSettings: async (settings) => {
    devLog('Updating auth settings');
    const response = await axios.post(`${getBackendUrl()}/api/auth/settings`, settings, getAuthHeaders());
    return response;
  },

  // OAuth Providers - Modified to work for public access
  getOAuthProviders: async () => {
    // Replace commented-out logs with devLog
    devLog("Fetching OAuth providers from", `${getBackendUrl()}/api/auth/public/providers`);
    try {
      // Use public headers - this endpoint needs to be accessible without authentication
      const response = await axios.get(`${getBackendUrl()}/api/auth/public/providers`, getPublicHeaders());
      
      // Log only provider names and count, not the entire response
      devLog("OAuth providers retrieved", {
        count: response.data.length,
        names: response.data.map(p => p.name)
      });
      
      return response;
    } catch (error) {
      // Replace console.error with errorLog
      errorLog("Error fetching OAuth providers", error);
      throw error;
    }
  },

  // Admin view: full provider objects (issuer, allowed domains, whether a secret is stored - never the secret).
  getAdminOAuthProviders: async () => {
    const response = await axios.get(`${getBackendUrl()}/api/auth/providers`, getAuthHeaders());
    return response;
  },

  createOAuthProvider: async (providerData) => {
    devLog('Creating OAuth provider', { name: providerData.name, type: providerData.type });
    const response = await axios.post(`${getBackendUrl()}/api/auth/providers`, providerData, getAuthHeaders());
    return response;
  },

  updateOAuthProvider: async (providerId, providerData) => {
    devLog('Updating OAuth provider', { id: providerId, name: providerData.name });
    const response = await axios.put(`${getBackendUrl()}/api/auth/providers/${providerId}`, providerData, getAuthHeaders());
    return response;
  },

  deleteOAuthProvider: async (providerId) => {
    devLog('Deleting OAuth provider', { id: providerId });
    const response = await axios.delete(`${getBackendUrl()}/api/auth/providers/${providerId}`, getAuthHeaders());
    return response;
  },

  // Testing OAuth Provider Configuration
  testOAuthProvider: async (providerId) => {
    devLog('Testing OAuth provider', { id: providerId });
    const response = await axios.post(`${getBackendUrl()}/api/auth/providers/${providerId}/test`, {}, getAuthHeaders());
    return response;
  }
};

export default authService;
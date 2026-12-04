import axios from 'axios';
import { devLog, errorLog } from '../utils/logger';

// Helper to get backend URL
const getBackendUrl = () => {
  return process.env.REACT_APP_BACKEND_URL || 'http://localhost:8081';
};

// Helper to get auth headers
const getAuthHeaders = () => {
  const token = localStorage.getItem('auth_token');
  return {
    headers: {
      'Authorization': token || '',
      'Content-Type': 'application/json'
    }
  };
};

const baseUrl = () => `${getBackendUrl()}/api/workflow/action-buttons`;

/**
 * Service for workflow action buttons: user-defined buttons that trigger workflows.
 */
const actionButtonService = {
  // Buttons the current user may execute
  getAvailable: async () => {
    const response = await axios.get(`${baseUrl()}/available`, getAuthHeaders());
    return response.data;
  },

  // All buttons (admin)
  getAll: async () => {
    const response = await axios.get(baseUrl(), getAuthHeaders());
    return response.data;
  },

  create: async (button) => {
    devLog('Creating action button:', button.name);
    const response = await axios.post(baseUrl(), button, getAuthHeaders());
    return response.data;
  },

  update: async (id, button) => {
    devLog('Updating action button:', id);
    const response = await axios.put(`${baseUrl()}/${id}`, button, getAuthHeaders());
    return response.data;
  },

  remove: async (id) => {
    devLog('Deleting action button:', id);
    const response = await axios.delete(`${baseUrl()}/${id}`, getAuthHeaders());
    return response.data;
  },

  // Execute the bound workflow; input overrides the button's template defaults
  execute: async (id, input) => {
    devLog('Executing action button:', id);
    try {
      const response = await axios.post(`${baseUrl()}/${id}/execute`, input || {}, getAuthHeaders());
      return response.data;
    } catch (error) {
      errorLog('Action button execution failed', error);
      throw error;
    }
  }
};

export default actionButtonService;

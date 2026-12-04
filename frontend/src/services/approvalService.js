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

/**
 * Service for workflow approvals.
 */
const approvalService = {
  // All pending approvals of the tenant
  getPending: async () => {
    const response = await axios.get(`${getBackendUrl()}/api/workflow/approvals/pending`, getAuthHeaders());
    return response.data;
  },

  // Approvals the current user can act on
  getActionable: async () => {
    const response = await axios.get(`${getBackendUrl()}/api/workflow/approvals/actionable`, getAuthHeaders());
    return response.data;
  },

  // Approvals requested by the current user
  getMyRequests: async () => {
    const response = await axios.get(`${getBackendUrl()}/api/workflow/approvals/my-requests`, getAuthHeaders());
    return response.data;
  },

  // Approval statistics
  getStats: async () => {
    const response = await axios.get(`${getBackendUrl()}/api/workflow/approvals/stats`, getAuthHeaders());
    return response.data;
  },

  // Approve a pending approval (workflow continues along the approved path)
  approve: async (approvalId, comment) => {
    devLog('Approving workflow approval:', approvalId);
    try {
      const response = await axios.post(
        `${getBackendUrl()}/api/workflow/approvals/${approvalId}/approve`,
        { comment: comment || '' },
        getAuthHeaders()
      );
      return response.data;
    } catch (error) {
      errorLog('Failed to approve request', error);
      throw error;
    }
  },

  // Reject a pending approval (workflow continues along the rejected path if connected)
  reject: async (approvalId, comment) => {
    devLog('Rejecting workflow approval:', approvalId);
    try {
      const response = await axios.post(
        `${getBackendUrl()}/api/workflow/approvals/${approvalId}/reject`,
        { comment: comment || '' },
        getAuthHeaders()
      );
      return response.data;
    } catch (error) {
      errorLog('Failed to reject request', error);
      throw error;
    }
  }
};

export default approvalService;

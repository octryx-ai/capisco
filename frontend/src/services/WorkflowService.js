import axios from 'axios';
import { pageRunHeaders } from './pageRunHeaders';

/**
 * Service for workflow API calls.
 * Uses the backend API endpoints for workflow management.
 */
export default class WorkflowService {
  constructor(getBackendUrl, getApiHeaders) {
    this.getBackendUrl = getBackendUrl;
    this.getApiHeaders = getApiHeaders;
    this.baseUrl = `${getBackendUrl()}/api/workflows`;
  }

  /**
   * Get all workflows
   */
  async getAllWorkflows(workspaceId) {
    try {
      const url = `${this.getBackendUrl()}/api/workflows${workspaceId ? `?workspaceId=${workspaceId}` : ''}`;
      const response = await axios.get(url, {
        headers: this.getApiHeaders()
      });
      return response.data;
    } catch (error) {
      console.error('Error getting workflows:', error);
      throw error;
    }
  }

  /**
   * Get workflow by ID
   */
  async getWorkflow(id) {
    try {
      const url = `${this.getBackendUrl()}/api/workflows/${id}`;
      const response = await axios.get(url, {
        headers: this.getApiHeaders()
      });
      return response.data;
    } catch (error) {
      console.error('Error getting workflow:', error);
      throw error;
    }
  }

  /**
   * Get workflow version details
   */
  async getWorkflowVersion(workflowId, version) {
    const response = await axios.get(`${this.baseUrl}/${workflowId}/version/${version}`, {
      headers: this.getApiHeaders()
    });
    return response.data;
  }

  /**
   * Get current workflow version details
   */
  async getCurrentWorkflowVersion(workflowId) {
    const response = await axios.get(`${this.baseUrl}/${workflowId}/version/current`, {
      headers: this.getApiHeaders()
    });
    return response.data;
  }

  /**
   * Get workflow draft version if exists
   */
  async getWorkflowDraft(workflowId) {
    const response = await axios.get(`${this.baseUrl}/${workflowId}/version/draft`, {
      headers: this.getApiHeaders()
    });
    return response.data;
  }

  /**
   * Get all versions of a workflow
   */
  async getWorkflowVersions(workflowId) {
    try {
      console.log(`Getting workflow versions for ${workflowId}`);
      const response = await axios.get(`${this.baseUrl}/${workflowId}/versions`, {
        headers: this.getApiHeaders()
      });
      console.log('Versions response:', response.data);
      return response.data;
    } catch (error) {
      console.error('Error fetching workflow versions:', error);
      if (error.response?.data?.message) {
        throw new Error(error.response.data.message);
      }
      throw new Error('Failed to load workflow version history');
    }
  }

  /**
   * Create a new workflow
   */
  async createWorkflow(workflowData) {
    const response = await axios.post(this.baseUrl, workflowData, {
      headers: this.getApiHeaders()
    });
    return response.data;
  }

  /** Sets the workspaces a Global workflow is assigned to (administrators). */
  async assignWorkspaces(id, workspaceIds) {
    const response = await axios.put(`${this.getBackendUrl()}/api/workspace-ownership/workflow/${id}/assignments`,
      { workspaceIds }, { headers: this.getApiHeaders() });
    return response.data;
  }

  /**
   * Update an existing workflow
   */
  async updateWorkflow(id, workflowData) {
    const response = await axios.put(`${this.baseUrl}/${id}`, workflowData, {
      headers: this.getApiHeaders()
    });
    return response.data;
  }

  /**
   * Publish a draft version
   */
  async publishDraft(id, comment = '') {
    const response = await axios.post(`${this.baseUrl}/${id}/publish`, 
      { comment }, 
      { headers: this.getApiHeaders() }
    );
    return response.data;
  }

  /**
   * Toggle workflow active status
   */
  async toggleWorkflowStatus(id) {
    const response = await axios.put(`${this.baseUrl}/${id}/toggle-status`, {}, {
      headers: this.getApiHeaders()
    });
    return response.data;
  }

  /**
   * Export a workflow
   * Fetches all necessary workflow data for export
   */
  async exportWorkflow(id) {
    // First, get the current version or draft if available
    const workflowData = await this.getWorkflow(id);
    
    let versionData;
    if (workflowData.draftVersion) {
      // If a draft exists, export the draft version
      versionData = await this.getWorkflowDraft(id);
    } else {
      // Otherwise export the current version
      versionData = await this.getCurrentWorkflowVersion(id);
    }
    
    return versionData;
  }

  /**
   * Test a workflow with the given input data (tests the published version)
   * @param {string} workflowId The workflow ID
   * @param {object} inputData The test input data
   * @returns {Promise<object>} The test results including output, execution path, and performance metrics
   */
  async testWorkflow(workflowId, inputData) {
    try {
      const url = `${this.getBackendUrl()}/api/workflows/${workflowId}/test`;
      
      // Ensure we're getting fresh API headers for auth
      const headers = this.getApiHeaders();
      
      const response = await axios.post(url, inputData, {
        headers: headers
      });

      return response.data;
    } catch (error) {
      console.error('Error testing workflow:', error);
      
      if (error.response) {
        console.error('Response status:', error.response.status);
        console.error('Response data:', error.response.data);
        
        // Handle specific status codes
        if (error.response.status === 401) {
          throw new Error('Authentication error: Please log in again');
        } else if (error.response.status === 403) {
          throw new Error('You do not have permission to test this workflow');
        }
        
        // Extract error message from the response if available
        const errorMessage = error.response.data && error.response.data.message 
          ? error.response.data.message
          : 'Error running workflow test';
        throw new Error(errorMessage);
      }
      
      // Generic error handling
      throw new Error('Error running workflow test: ' + (error.message || 'Unknown error'));
    }
  }

  /**
   * Test a specific version of a workflow
   * 
   * @param {number} workflowId - The ID of the workflow to test
   * @param {string|number} version - The version to test ('draft', 'latest', or version number)
   * @param {object} inputData - The input data for the workflow
   * @returns {Promise<object>} The test results
   */
  async testWorkflowVersion(workflowId, version, inputData) {
    try {
      let endpoint;

      // Determine which endpoint to use based on version parameter
      if (version === 'draft') {
        endpoint = `${this.getBackendUrl()}/api/workflows/${workflowId}/test-draft`;
      } else if (version === 'latest') {
        endpoint = `${this.getBackendUrl()}/api/workflows/${workflowId}/test`;
      } else {
        // For numeric versions
        endpoint = `${this.getBackendUrl()}/api/workflows/${workflowId}/test/${version}`;
      }
      
      console.log(`Testing workflow ${workflowId} version ${version} at endpoint: ${endpoint}`);
      
      const response = await axios.post(endpoint, inputData, {
        headers: this.getApiHeaders()
      });
      
      return response.data;
    } catch (error) {
      console.error(`Error testing workflow version ${version}:`, error);
      
      if (error.response && error.response.data) {
        const errorData = error.response.data;
        throw new Error(errorData.error || errorData.message || 'Unknown error');
      }
      
      throw error;
    }
  }
  
  /**
   * Test the draft version of a workflow (convenience method)
   * 
   * @param {number} workflowId - The ID of the workflow to test
   * @param {object} inputData - The input data for the workflow
   * @returns {Promise<object>} The test results
   */
  async testDraftWorkflow(workflowId, inputData) {
    return this.testWorkflowVersion(workflowId, 'draft', inputData);
  }
  
  /**
   * Test the latest published version of a workflow (convenience method)
   * 
   * @param {number} workflowId - The ID of the workflow to test
   * @param {object} inputData - The input data for the workflow
   * @returns {Promise<object>} The test results
   */
  async testLatestWorkflow(workflowId, inputData) {
    return this.testWorkflowVersion(workflowId, 'latest', inputData);
  }

  /**
   * Execute a workflow by name via internal workflow API
   */
  async executeWorkflow(workflowName, payload = {}, options = {}) {
    if (!workflowName) {
      throw new Error('Workflow name is required for execution');
    }

    try {
      const includeUserContext = options.includeUserContext !== false;
      // The signed-in user's session (getApiHeaders) authenticates the call.
      const headers = { ...this.getApiHeaders(), ...pageRunHeaders(), 'Content-Type': 'application/json' };

      const base = `${this.getBackendUrl()}/internal/workflow/execute/${encodeURIComponent(workflowName)}`;
      const url = includeUserContext ? `${base}/with-user` : base;

      const userContext = options.user || {};
      const body = includeUserContext ? {
        inputData: payload,
        username: userContext.username || userContext.userName || null,
        userRoles: userContext.roles || userContext.authorities || [],
        userId: userContext.id || userContext.userId || null
      } : payload;

      const response = await axios.post(url, body, { headers });
      return response.data;
    } catch (error) {
      console.error('Error executing workflow:', error);
      if (error.response?.data?.error) {
        throw new Error(error.response.data.error);
      }
      if (error.response?.data?.message) {
        throw new Error(error.response.data.message);
      }
      throw error;
    }
  }

  /**
   * Execute a workflow by id (resolves workflow name before execution)
   */
  async executeWorkflowById(workflowId, payload = {}, options = {}) {
    if (!workflowId) throw new Error('Workflow ID is required for execution');
    // Runtime POST is USER-authorized; reading the graph/name first requires ADMIN.
    const response = await axios.post(`${this.baseUrl}/${encodeURIComponent(workflowId)}/execute`, payload, {
      headers: { ...this.getApiHeaders(), ...pageRunHeaders(), 'Content-Type': 'application/json' }
    });
    const result = response.data || {};
    const verifiedResponse = result.success === true && Object.prototype.hasOwnProperty.call(result, 'response')
      && result.response !== null && typeof result.response === 'object';
    return { ...result, workflowId, verifiedResponse,
      data: Object.prototype.hasOwnProperty.call(result, 'response') ? result.response : (result.data ?? result.output) };
  }

  /**
   * Activate a specific version of a workflow
   * 
   * @param {number} workflowId - The ID of the workflow
   * @param {number} versionNumber - The version number to activate
   * @returns {Promise<object>} The activated workflow version details
   */
  async activateWorkflowVersion(workflowId, versionNumber) {
    try {
      // Get a fresh token for each request
      const headers = this.getApiHeaders();
      console.log('Activating version with headers:', JSON.stringify(headers));
      
      const response = await axios({
        method: 'post',
        url: `${this.baseUrl}/${workflowId}/activate/${versionNumber}`,
        headers: headers,
        data: {} // Empty body for POST
      });
      
      return response.data;
    } catch (error) {
      console.error(`Error activating workflow version ${versionNumber}:`, error);
      throw error;
    }
  }
  
  /**
   * Restore a previous version as the new draft version
   * 
   * @param {number} workflowId - The ID of the workflow
   * @param {number} versionNumber - The version number to restore
   * @returns {Promise<object>} The restored workflow version details
   */
  async restoreWorkflowVersion(workflowId, versionNumber) {
    try {
      // Get a fresh token for each request
      const headers = this.getApiHeaders();
      console.log('Restoring version with headers:', JSON.stringify(headers));
      
      const response = await axios({
        method: 'post',
        url: `${this.baseUrl}/${workflowId}/restore/${versionNumber}`,
        headers: headers,
        data: {} // Empty body for POST
      });
      
      return response.data;
    } catch (error) {
      console.error(`Error restoring workflow version ${versionNumber}:`, error);
      throw error;
    }
  }

  /**
   * Delete a workflow
   */
  async deleteWorkflow(id) {
    await axios.delete(`${this.baseUrl}/${id}`, {
      headers: this.getApiHeaders()
    });
  }
}

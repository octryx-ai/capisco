// ScriptService.js - Handles API communication for script management
import axios from 'axios';

class ScriptService {
  constructor(getBackendUrl, getApiHeaders) {
    this.getBackendUrl = getBackendUrl;
    this.getApiHeaders = getApiHeaders;
  }

  // Helper method to get the base URL for the API
  getBaseUrl() {
    return `${this.getBackendUrl()}/api`;
  }

  // Script CRUD operations
  async getAllScripts(folderId = null) {
    try {
      const url = folderId ? `${this.getBaseUrl()}/scripts?folderId=${folderId}` : `${this.getBaseUrl()}/scripts`;
      
      const response = await axios.get(url, {
        headers: this.getApiHeaders()
      });
      return response.data;
    } catch (error) {
      console.error('Error fetching scripts:', error);
      throw error;
    }
  }

  async getScript(scriptId) {
    try {
      console.log(`Frontend: Fetching script with ID ${scriptId}`);
      
      if (!scriptId) {
        throw new Error("Invalid script ID provided");
      }

      const response = await axios.get(`${this.getBaseUrl()}/scripts/${scriptId}`, {
        headers: this.getApiHeaders()
      });
      
      // Validate response data structure
      if (!response || !response.data) {
        console.error(`Frontend: Empty response when fetching script with ID ${scriptId}`);
        throw new Error("Invalid response from server");
      }
      
      console.log(`Frontend: Received script data:`, {
        id: response.data.id,
        name: response.data.name, 
        language: response.data.language
      });
      
      // Always ensure content is at least an empty string to prevent null issues
      if (!response.data.content) {
        console.warn(`Frontend: Script with ID ${scriptId} has no content!`);
        response.data.content = '';
      } else {
        console.log(`Frontend: Script content length: ${response.data.content.length}`);
      }
      
      return response.data;
    } catch (error) {
      console.error(`Error fetching script with ID ${scriptId}:`, error);
      throw error;
    }
  }

  async createScript(scriptData) {
    try {
      const response = await axios.post(
        `${this.getBaseUrl()}/scripts`,
        scriptData,
        {
          headers: await this.getApiHeaders()
        }
      );
      return response.data;
    } catch (error) {
      // Handle errors with response data
      if (error.response) {
        const errorMessage = error.response.data.message || 'Failed to create script';
        const errorObj = new Error(errorMessage);
        errorObj.response = error.response;
        throw errorObj;
      }
      throw error;
    }
  }

  async updateScript(scriptId, scriptData) {
    try {
      console.log(`Frontend: Updating script with ID ${scriptId}`);
      
      // Validate input data before sending
      if (!scriptId || !scriptData) {
        throw new Error("Invalid script data or ID");
      }
      
      // Ensure content is either a string or undefined, not null
      if (scriptData.content === null) {
        scriptData.content = '';
      }
      
      // Log details about what we're sending (without logging the full content)
      console.log(`Frontend: Sending updated script data:`, {
        id: scriptData.id,
        name: scriptData.name,
        language: scriptData.language,
        contentLength: scriptData.content ? scriptData.content.length : 0
      });
      
      const response = await axios.put(`${this.getBaseUrl()}/scripts/${scriptId}`, scriptData, {
        headers: this.getApiHeaders()
      });
      
      // Ensure content exists in the response
      if (response.data && !response.data.content) {
        response.data.content = '';
      }
      
      return response.data;
    } catch (error) {
      // Handle errors with response data
      if (error.response) {
        const errorMessage = error.response.data.message || 'Failed to update script';
        const errorObj = new Error(errorMessage);
        errorObj.response = error.response;
        throw errorObj;
      }
      throw error;
    }
  }

  async deleteScript(scriptId) {
    try {
      await axios.delete(
        `${this.getBaseUrl()}/scripts/${scriptId}`,
        {
          headers: await this.getApiHeaders()
        }
      );
      return true;
    } catch (error) {
      if (error.response && error.response.data && error.response.data.message) {
        const serverError = new Error(error.response.data.message);
        serverError.response = error.response;
        throw serverError;
      }
      throw error;
    }
  }

  // Version control operations
  async getScriptVersions(scriptId) {
    try {
      const response = await axios.get(`${this.getBaseUrl()}/scripts/${scriptId}/versions`, {
        headers: this.getApiHeaders()
      });
      return response.data;
    } catch (error) {
      console.error(`Error fetching versions for script ${scriptId}:`, error);
      throw error;
    }
  }

  async getScriptVersion(scriptId, versionId) {
    try {
      const response = await axios.get(`${this.getBaseUrl()}/scripts/${scriptId}/versions/${versionId}`, {
        headers: this.getApiHeaders()
      });
      return response.data;
    } catch (error) {
      console.error(`Error fetching version ${versionId} for script ${scriptId}:`, error);
      throw error;
    }
  }

  async createScriptVersion(scriptId, versionData) {
    try {
      const response = await axios.post(`${this.getBaseUrl()}/scripts/${scriptId}/versions`, versionData, {
        headers: this.getApiHeaders()
      });
      return response.data;
    } catch (error) {
      console.error(`Error creating version for script ${scriptId}:`, error);
      throw error;
    }
  }
  
  // Draft-Publish workflow operations
  async publishDraftVersion(scriptId) {
    try {
      const response = await axios.post(`${this.getBaseUrl()}/scripts/${scriptId}/versions/publish`, {}, {
        headers: this.getApiHeaders()
      });
      return response.data;
    } catch (error) {
      console.error(`Error publishing draft version for script ${scriptId}:`, error);
      throw error;
    }
  }
  
  async setActiveVersion(scriptId, versionNumber) {
    try {
      const response = await axios.post(`${this.getBaseUrl()}/scripts/${scriptId}/versions/${versionNumber}/activate`, {}, {
        headers: this.getApiHeaders()
      });
      return response.data;
    } catch (error) {
      console.error(`Error setting active version ${versionNumber} for script ${scriptId}:`, error);
      throw error;
    }
  }
  
  async compareVersions(scriptId, sourceVersionId, targetVersionId) {
    try {
      const response = await axios.get(
        `${this.getBaseUrl()}/scripts/${scriptId}/versions/compare?sourceVersionId=${sourceVersionId}&targetVersionId=${targetVersionId}`, 
        {
          headers: this.getApiHeaders()
        }
      );
      return response.data;
    } catch (error) {
      console.error(`Error comparing versions for script ${scriptId}:`, error);
      throw error;
    }
  }
  
  async getDraftVersion(scriptId) {
    try {
      const response = await axios.get(`${this.getBaseUrl()}/scripts/${scriptId}/versions/draft`, {
        headers: this.getApiHeaders()
      });
      return response.data;
    } catch (error) {
      console.error(`Error fetching draft version for script ${scriptId}:`, error);
      throw error;
    }
  }
  
  async getActiveVersion(scriptId) {
    try {
      const response = await axios.get(`${this.getBaseUrl()}/scripts/${scriptId}/versions/active`, {
        headers: this.getApiHeaders()
      });
      return response.data;
    } catch (error) {
      console.error(`Error fetching active version for script ${scriptId}:`, error);
      throw error;
    }
  }

  // Folder operations
  async getAllFolders() {
    try {
      const response = await axios.get(`${this.getBaseUrl()}/scripts/folders`, {
        headers: this.getApiHeaders(),
        // Add cache control and timeout settings
        params: { timestamp: Date.now() }, // Cache busting for development
        timeout: 10000 // 10 second timeout
      });
      return response.data;
    } catch (error) {
      console.error('Error fetching script folders:', error);
      // Return empty array instead of throwing to prevent cascading failures
      return [];
    }
  }

  async createFolder(folderData) {
    try {
      const response = await axios.post(`${this.getBaseUrl()}/scripts/folders`, folderData, {
        headers: this.getApiHeaders()
      });
      return response.data;
    } catch (error) {
      console.error('Error creating script folder:', error);
      throw error;
    }
  }

  async updateFolder(folderId, folderData) {
    try {
      const response = await axios.put(`${this.getBaseUrl()}/scripts/folders/${folderId}`, folderData, {
        headers: this.getApiHeaders()
      });
      return response.data;
    } catch (error) {
      console.error(`Error updating script folder with ID ${folderId}:`, error);
      throw error;
    }
  }

  async deleteFolder(folderId) {
    try {
      const response = await axios.delete(`${this.getBaseUrl()}/scripts/folders/${folderId}`, {
        headers: this.getApiHeaders()
      });
      return response.data;
    } catch (error) {
      console.error(`Error deleting script folder with ID ${folderId}:`, error);
      throw error;
    }
  }

  // Dependencies
  async validateDependencies(scriptId) {
    try {
      const response = await axios.get(`${this.getBaseUrl()}/scripts/${scriptId}/validate-dependencies`, {
        headers: this.getApiHeaders()
      });
      return response.data;
    } catch (error) {
      console.error(`Error validating dependencies for script ${scriptId}:`, error);
      throw error;
    }
  }
  
  // Execute script in test mode
  async testScript(scriptId, testData) {
    try {
      const response = await axios.post(`${this.getBaseUrl()}/scripts/${scriptId}/test`, testData, {
        headers: this.getApiHeaders()
      });
      return response.data;
    } catch (error) {
      console.error(`Error testing script ${scriptId}:`, error);
      throw error;
    }
  }

  // Branching operations
  async createBranch(scriptId, branchData) {
    try {
      const response = await axios.post(`${this.getBaseUrl()}/scripts/${scriptId}/branches`, branchData, {
        headers: this.getApiHeaders()
      });
      return response.data;
    } catch (error) {
      console.error(`Error creating branch for script ${scriptId}:`, error);
      throw error;
    }
  }

  async mergeBranch(scriptId, sourceBranchId, targetBranchId) {
    try {
      const response = await axios.post(`${this.getBaseUrl()}/scripts/${scriptId}/branches/merge`, {
        sourceBranchId,
        targetBranchId
      }, {
        headers: this.getApiHeaders()
      });
      return response.data;
    } catch (error) {
      console.error(`Error merging branches for script ${scriptId}:`, error);
      throw error;
    }
  }

  // Import script from a file
  async importScript(scriptData, folderId = null) {
    try {
      // Add folderId if provided
      if (folderId) {
        scriptData.folderId = folderId;
      }
      
      // Call the API to create a script
      const response = await this.sendRequest('/api/scripts', 'POST', scriptData);
      return response;
    } catch (error) {
      console.error('Error importing script:', error);
      throw error;
    }
  }

  // Get script viewer URL
  getScriptViewerUrl(scriptId) {
    if (!scriptId) return null;
    return `/scripts/view/${scriptId}`;
  }
}

export default ScriptService;

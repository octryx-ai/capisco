import axios from 'axios';

const getBackendUrl = () => {
  return process.env.REACT_APP_BACKEND_URL || '';
};

const getAuthHeaders = () => {
  const token = localStorage.getItem('auth_token');
  return {
    headers: {
      'Authorization': token || '',
      'Content-Type': 'application/json'
    }
  };
};

const api = {
  get: (url, config = {}) => axios.get(`${getBackendUrl()}${url}`, { ...getAuthHeaders(), ...config }),
  post: (url, data, config = {}) => axios.post(`${getBackendUrl()}${url}`, data, { ...getAuthHeaders(), ...config }),
  put: (url, data, config = {}) => axios.put(`${getBackendUrl()}${url}`, data, { ...getAuthHeaders(), ...config }),
  delete: (url, config = {}) => axios.delete(`${getBackendUrl()}${url}`, { ...getAuthHeaders(), ...config })
};

class ListManagementService {
  // Tenant endpoints for Admin
  async getAllTenants() {
    const response = await api.get('/api/list-manager/tenants');
    return response.data;
  }

  // List Definition endpoints
  async getListDefinitions(tenantId, search, page = 0, size = 10, filters = {}) {
    const params = new URLSearchParams({
      page: page.toString(),
      size: size.toString()
    });
    
    // Only add tenantId if provided (for admin view, tenantId can be null)
    if (tenantId) {
      params.append('tenantId', tenantId.toString());
    }
    
    if (search && search.trim()) {
      params.append('search', search.trim());
    }
    
    // Add additional filters
    if (filters.status) {
      params.append('status', filters.status);
    }
    if (filters.dateFrom) {
      params.append('dateFrom', filters.dateFrom);
    }
    if (filters.dateTo) {
      params.append('dateTo', filters.dateTo);
    }
    if (filters.sortBy) {
      params.append('sortBy', filters.sortBy);
    }
    if (filters.sortDir) {
      params.append('sortDir', filters.sortDir);
    }

    const response = await api.get(`/api/list-manager/definitions?${params}`);
    return response.data;
  }

  async getListDefinition(id, tenantId) {
    const response = await api.get(`/api/list-manager/definitions/${id}?tenantId=${tenantId}`);
    return response.data;
  }

  async createListDefinition(data) {
    const response = await api.post('/api/list-manager/definitions', data);
    return response.data;
  }

  async updateListDefinition(id, data) {
    const response = await api.put(`/api/list-manager/definitions/${id}`, data);
    return response.data;
  }

  async deleteListDefinition(id, tenantId) {
    const response = await api.delete(`/api/list-manager/definitions/${id}?tenantId=${tenantId}`);
    return response.data;
  }

  // Column Definition endpoints
  async getColumnDefinitions(listDefinitionId) {
    const response = await api.get(`/api/list-manager/definitions/${listDefinitionId}/columns`);
    return response.data;
  }

  async createColumnDefinition(listDefinitionId, data) {
    const response = await api.post(`/api/list-manager/definitions/${listDefinitionId}/columns`, data);
    return response.data;
  }

  async updateColumnDefinition(id, data) {
    const response = await api.put(`/api/list-manager/columns/${id}`, data);
    return response.data;
  }

  async deleteColumnDefinition(id) {
    const response = await api.delete(`/api/list-manager/columns/${id}`);
    return response.data;
  }

  // List Entry endpoints
  async getListEntries(listDefinitionId, tenantId, search, page = 0, size = 10) {
    const params = new URLSearchParams({
      tenantId: tenantId.toString(),
      page: page.toString(),
      size: size.toString()
    });
    
    if (search && search.trim()) {
      params.append('search', search.trim());
    }

    const response = await api.get(`/api/list-manager/definitions/${listDefinitionId}/entries?${params}`);
    return response.data;
  }

  async getListEntry(id, tenantId) {
    const response = await api.get(`/api/list-manager/entries/${id}?tenantId=${tenantId}`);
    return response.data;
  }

  async createListEntry(data) {
    const response = await api.post('/api/list-manager/entries', data);
    return response.data;
  }

  async updateListEntry(id, data) {
    const response = await api.put(`/api/list-manager/entries/${id}`, data);
    return response.data;
  }

  async deleteListEntry(id, tenantId) {
    const response = await api.delete(`/api/list-manager/entries/${id}?tenantId=${tenantId}`);
    return response.data;
  }

  // Utility methods
  /**
   * Every tenant and where they stand with one list.
   *
   * <p>All of them, not only the ones who have it: deciding a release means
   * seeing who does not have it as much as who does.
   */
  async getReleases(listDefinitionId) {
    const response = await api.get(`/api/list-manager/definitions/${listDefinitionId}/releases`);
    return response.data;
  }

  /**
   * Gives the list to a tenant, or to one group inside it.
   *
   * Granting twice is answered, not refused.
   */
  async grantRelease(listDefinitionId, tenantId, groupId) {
    const suffix = groupId ? `&group=${groupId}` : '';
    const response = await api.post(
      `/api/list-manager/definitions/${listDefinitionId}/releases?tenantId=${tenantId}${suffix}`, {});
    return response.data;
  }

  /**
   * Takes the list away from a tenant, or one group's release back.
   *
   * The tenant's own entries stay where they are either way.
   */
  async revokeRelease(listDefinitionId, tenantId, groupId) {
    const suffix = groupId ? `&group=${groupId}` : '';
    const response = await api.delete(
      `/api/list-manager/definitions/${listDefinitionId}/releases?tenantId=${tenantId}${suffix}`);
    return response.data;
  }

  /**
   * The vocabularies a column may draw its values from.
   *
   * <p>They live in the mapping lists - one place for the whole installation,
   * shared with workflows - so this asks there rather than keeping a
   * list-manager copy of the countries.
   */
  async getVocabularies() {
    const response = await api.get('/api/appbuilder/mapping-lists');
    const lists = Array.isArray(response.data) ? response.data : (response.data?.content || []);
    return lists
      .map(list => ({ id: list.id, name: list.name, items: (list.items || []).length }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  getColumnTypeOptions() {
    return [
      { value: 'VARCHAR', label: 'Text' },
      { value: 'INTEGER', label: 'Number (Integer)' },
      { value: 'DECIMAL', label: 'Number (Decimal)' },
      { value: 'DATE', label: 'Date' },
      { value: 'BOOLEAN', label: 'Yes/No' },
      { value: 'TEXT', label: 'Long Text' }
    ];
  }

  getStatusOptions() {
    return [
      { value: 'ACTIVE', label: 'Active' },
      { value: 'INACTIVE', label: 'Inactive' },
      { value: 'ARCHIVED', label: 'Archived' }
    ];
  }

  getEntryStatusOptions() {
    return [
      { value: 'ACTIVE', label: 'Active' },
      { value: 'INACTIVE', label: 'Inactive' },
      { value: 'EXPIRED', label: 'Expired' }
    ];
  }

  // Validation helpers
  validateColumnName(columnName, existingColumns = []) {
    if (!columnName || !columnName.trim()) {
      return 'Column name is required';
    }

    if (columnName.length > 100) {
      return 'Column name must not exceed 100 characters';
    }

    // Check for reserved names (default columns)
    const reservedNames = ['tenant', 'fromdate', 'todate', 'status', 'created_by', 'created_at', 'updated_by', 'updated_at'];
    if (reservedNames.includes(columnName.toLowerCase())) {
      return 'This column name is reserved';
    }

    // Check for duplicates
    if (existingColumns.some(col => col.columnName.toLowerCase() === columnName.toLowerCase())) {
      return 'Column name already exists';
    }

    return null;
  }

  validateListDefinitionName(name) {
    if (!name || !name.trim()) {
      return 'List name is required';
    }

    if (name.length > 255) {
      return 'List name must not exceed 255 characters';
    }

    return null;
  }

  // Format helpers
  formatColumnValue(value, columnType) {
    if (!value) return '';

    switch (columnType) {
      case 'DATE':
        return new Date(value).toLocaleDateString();
      case 'BOOLEAN':
        return value === 'true' || value === true ? 'Yes' : 'No';
      case 'DECIMAL':
        return parseFloat(value).toLocaleString();
      case 'INTEGER':
        return parseInt(value).toLocaleString();
      default:
        return value;
    }
  }

  parseColumnValue(value, columnType) {
    if (!value && value !== 0) return null;

    switch (columnType) {
      case 'DATE':
        return new Date(value).toISOString().split('T')[0];
      case 'BOOLEAN':
        return value === 'true' || value === true;
      case 'DECIMAL':
        return parseFloat(value);
      case 'INTEGER':
        return parseInt(value);
      default:
        return value.toString();
    }
  }
}

export const listManagementService = new ListManagementService();
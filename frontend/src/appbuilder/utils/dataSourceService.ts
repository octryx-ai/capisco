import { getBackendUrl, getAuthHeaders } from './backend';
import { translate } from './translate';
import { dataSourceFetch } from './registeredQuery';

export async function fetchDataSources() {
    try {
      // Use real datasources endpoint
      const response = await fetch(`${getBackendUrl()}/api/datasources`, {
        credentials: 'include',
        headers: getAuthHeaders(false)
      });
      if (!response.ok) {
        throw new Error(`Server returned status: ${response.status}`);
      }
      return await response.json();
    } catch (error) {
      console.error('Error fetching data sources:', error);
      throw error;
    }
  }
  
  /**
   * Loads the details of a particular data source
   */
  export async function fetchDataSourceDetails(dataSourceId: string) {
    try {
      // Use real datasource details endpoint
      const response = await fetch(`${getBackendUrl()}/api/datasources/${dataSourceId}`, {
        credentials: 'include',
        headers: getAuthHeaders(false)
      });
      if (!response.ok) {
        throw new Error(`Server returned status: ${response.status}`);
      }
      return await response.json();
    } catch (error) {
      console.error('Error fetching data source details:', error);
      throw error;
    }
  }
  
  /**
   * Runs a query on a data source
   */
  export async function executeDataSourceQuery(dataSourceKey: string, query: string) {
    try {
      // The backend queries the external source directly (the page's run endpoint in the viewer)
      const response = await dataSourceFetch(dataSourceKey, query);
      if (!response.ok) {
        const errorText = await response.text();
        let message = translate('editor.serverStatus', 'Server returned status: {{status}}', { status: response.status });
        try { const j = JSON.parse(errorText); if (j && j.message) message = j.message; } catch {}
        throw new Error(message);
      }
      return await response.json();
    } catch (error) {
      console.error('Error executing query:', error);
      throw error;
    }
  }

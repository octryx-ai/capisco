// /src/main/frontend/react/appbuilder/utils/datasetService.ts

import { getBackendUrl, getAuthHeaders } from './backend';

export const fetchDatasets = async (): Promise<any[]> => {
    try {
      // Use real datasets endpoint
      const response = await fetch(`${getBackendUrl()}/api/datasets`, {
        credentials: 'include',
        headers: getAuthHeaders(false)
      });
      if (!response.ok) {
        throw new Error(`Server returned status: ${response.status}`);
      }
      return await response.json();
    } catch (error) {
      console.error("Error fetching datasets:", error);
      throw error;
    }
  };
  
  export const fetchDatasetDetails = async (datasetId: string): Promise<any> => {
    try {
      // Use real dataset details endpoint
      const response = await fetch(`${getBackendUrl()}/api/datasets/${datasetId}`, {
        credentials: 'include',
        headers: getAuthHeaders(false)
      });
      if (!response.ok) {
        throw new Error(`Server returned status: ${response.status}`);
      }
      return await response.json();
    } catch (error) {
      console.error("Error fetching dataset details:", error);
      throw error;
    }
  };
  
  export const executeDatasetQuery = async (datasetId: string, query: string): Promise<any> => {
    try {
      console.log(`Executing query for dataset ${datasetId}: ${query}`);
      // Use real dataset query endpoint
      const response = await fetch(`${getBackendUrl()}/api/datasets/${datasetId}/query`, {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({ query }),
        credentials: 'include'
      });
      
      if (!response.ok) {
        console.error(`Error response: ${response.status} ${response.statusText}`);
        const errorText = await response.text();
        console.error(`Error response body: ${errorText}`);
        // Keep reading the body and throwing apart: with both in the same try,
        // the catch below caught the error just thrown and replaced it with
        // "Server returned status: N". The server's reasoning - which column
        // is missing, which identifier is ambiguous - therefore NEVER reached
        // the tile.
        let message = '';
        let errorKey: string | undefined;
        try {
          const errorData = JSON.parse(errorText);
          message = errorData?.error || '';
          errorKey = errorData?.errorKey;
        } catch {
          // Not JSON (older error paths answer with plain text).
          message = errorText.trim();
        }
        const error: any = new Error(message || `Server returned status: ${response.status}`);
        // The server supplies an i18n key alongside the English sentence.
        // Whoever displays the message can call translate(errorKey, message)
        // with it - the English sentence is the fallback text.
        if (errorKey) error.errorKey = errorKey;
        throw error;
      }
      
      const data = await response.json();
      console.log("Query result:", data);
      return data;
    } catch (error) {
      console.error("Error executing dataset query:", error);
      throw error;
    }
  };

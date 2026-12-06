import { useCallback } from 'react';
import { toast } from 'react-toastify';
import axios from 'axios';

export default function useDatasetSave({ setIsLoading, setError, formData, translate, datasetId, workspaceId, getBackendUrl, getApiHeaders }) {
  const handleSave = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      // Validate required fields
      if (!formData.name) {
        throw new Error(translate('componentProps.dataset.form.validation.required.name', "Dataset name is required"));
      }

      // Check for either single or multiple data source selection
      const hasDataSource = formData.dataSourceId || (formData.dataSourceIds && formData.dataSourceIds.length > 0);
      if (!hasDataSource) {
        throw new Error(translate('componentProps.dataset.form.validation.required.datasource', "Please select at least one data source"));
      }

      if (formData.type === 'STATIC' && !formData.tableName) {
        throw new Error(translate('componentProps.dataset.form.validation.required.table', "Please select a table"));
      }
      if (formData.type === 'VIRTUAL' && !formData.query) {
        throw new Error(translate('componentProps.dataset.form.validation.required.query', "SQL query is required for virtual datasets"));
      }

      const endpoint = datasetId
        ? `${getBackendUrl()}/api/datasets/${datasetId}`
        : `${getBackendUrl()}/api/datasets`;

      const method = datasetId ? 'PUT' : 'POST';

      // Prepare data for submission
      const submitData = { ...formData };
      // A new dataset belongs to the workspace picked in the builder; the server checks the wish.
      if (!datasetId && workspaceId) submitData.workspaceId = workspaceId;

      // For backward compatibility, set primary dataSourceId if multiple sources are selected
      if (submitData.dataSourceIds && submitData.dataSourceIds.length > 0 && !submitData.dataSourceId) {
        submitData.dataSourceId = submitData.dataSourceIds[0]; // Use first selected as primary
      }

      const response = await axios({
        method,
        url: endpoint,
        headers: getApiHeaders(),
        data: submitData
      });

      toast.success(translate(
        datasetId ? 'componentProps.dataset.form.success.update' : 'componentProps.dataset.form.success.create',
        datasetId ? 'Dataset updated successfully!' : 'Dataset created successfully!'
      ));

      // Return the created/updated dataset but don't navigate automatically
      return response.data;
    } catch (err) {
      console.error("Error saving dataset:", err);
      const errorMessage = typeof err.response?.data === 'string'
        ? err.response.data
        : err.response?.data?.message
        || err.message
        || translate('componentProps.dataset.form.error.save', 'Failed to save dataset.');
      setError(errorMessage);
      toast.error(errorMessage);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [datasetId, workspaceId, formData, getApiHeaders, getBackendUrl, translate]);

  return handleSave;
}

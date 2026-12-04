import { useState, useCallback } from 'react';
import { toast } from 'react-toastify';
import axios from 'axios';

export default function useDatasetSelection({ getBackendUrl, getApiHeaders, translate, setFormData, formData }) {
  // State for table list and query validation
  const [tables, setTables] = useState([]);
  const [selectedTable, setSelectedTable] = useState(null);
  const [isLoadingTables, setIsLoadingTables] = useState(false);
  const [isValidatingQuery, setIsValidatingQuery] = useState(false);
  const [queryValidationResult, setQueryValidationResult] = useState(null);

  // State for columns
  const [columns, setColumns] = useState([]);
  const [isLoadingColumns, setIsLoadingColumns] = useState(false);

  // Fetch tables for a data source - moved up to avoid hoisting issues
  const fetchTablesForDataSource = useCallback(async (dataSourceId) => {
    if (!dataSourceId) return;

    setIsLoadingTables(true);
    try {
      const response = await axios.post(
        `${getBackendUrl()}/api/database-metadata/datasources/${dataSourceId}/tables`,
        {}, // No password - using the stored password in the backend
        { headers: getApiHeaders() }
      );

      setTables(response.data);
    } catch (err) {
      console.error("Error fetching tables:", err);
      toast.error(translate('componentProps.dataset.form.error.tables', "Failed to load tables. Please check your database connection."));
      setTables([]);
    } finally {
      setIsLoadingTables(false);
    }
  }, [getBackendUrl, getApiHeaders, translate]);

  // Fetch common tables for multiple data sources - moved up to avoid hoisting issues
  const fetchTablesForMultipleDataSources = useCallback(async (dataSourceIds) => {
    if (!dataSourceIds || dataSourceIds.length === 0) return;

    setIsLoadingTables(true);
    try {
      const response = await axios.post(
        `${getBackendUrl()}/api/database-metadata/datasources/common-tables`,
        {
          dataSourceIds: dataSourceIds.map(id => parseInt(id)),
          password: null
        },
        { headers: getApiHeaders() }
      );

      setTables(response.data);

      if (response.data.length > 0) {
        // The numbers travel as placeholders, not baked into the default: a
        // default built at runtime can never be translated, because there is
        // no fixed sentence for a translator to answer.
        toast.success(translate('componentProps.dataset.form.success.common_tables',
          'Found {{count}} common tables across {{sources}} data sources.',
          { count: response.data.length, sources: dataSourceIds.length }));
      } else {
        toast.info(translate('componentProps.dataset.form.info.no_common_tables',
          'No common tables found across the selected {{sources}} data sources.',
          { sources: dataSourceIds.length }));
      }
    } catch (err) {
      console.error("Error fetching common tables:", err);
      toast.error(translate('componentProps.dataset.form.error.common_tables', "Failed to load common tables. Please check your database connections."));
      setTables([]);
    } finally {
      setIsLoadingTables(false);
    }
  }, [getBackendUrl, getApiHeaders, translate]);

  // Handle form field changes
  const handleChange = useCallback((e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));

    // Reset related fields when changing type
    if (name === 'type') {
      setFormData(prev => ({
        ...prev,
        tableName: '',
        query: '',
        columns: [] // Reset columns when changing type
      }));
      setColumns([]);
      setSelectedTable(null);
      setQueryValidationResult(null);
    }

    // Reset table selection when changing data source
    if (name === 'dataSourceId') {
      setFormData(prev => ({
        ...prev,
        tableName: '',
        query: '',
        columns: [], // Reset columns when changing data source
        dataSourceIds: [] // Clear multiple selection when using single selection
      }));
      setColumns([]);
      setSelectedTable(null);
      setTables([]);
      setQueryValidationResult(null);

      if (value) {
        // Fetch tables for the selected data source
        fetchTablesForDataSource(value);
      }
    }
  }, [fetchTablesForDataSource]);

  // Handle multiple data source selection
  const handleMultipleDataSourceChange = useCallback((selectedDataSourceIds) => {
    setFormData(prev => ({
      ...prev,
      dataSourceId: '', // Clear single selection when using multiple selection
      dataSourceIds: selectedDataSourceIds,
      tableName: '',
      query: '',
      columns: [] // Reset columns when changing data sources
    }));
    setColumns([]);
    setSelectedTable(null);
    setTables([]);
    setQueryValidationResult(null);

    if (selectedDataSourceIds && selectedDataSourceIds.length > 0) {
      if (selectedDataSourceIds.length === 1) {
        // Single selection - use regular endpoint
        fetchTablesForDataSource(selectedDataSourceIds[0]);
      } else {
        // Multiple selection - fetch common tables
        fetchTablesForMultipleDataSources(selectedDataSourceIds);
      }
    }
  }, [fetchTablesForDataSource, fetchTablesForMultipleDataSources]);

  // Fetch columns for a table
  const fetchTableColumns = useCallback(async (table) => {
    // Determine which data sources to use
    const dataSourceIds = formData.dataSourceIds && formData.dataSourceIds.length > 0
      ? formData.dataSourceIds
      : formData.dataSourceId ? [formData.dataSourceId] : [];

    if (dataSourceIds.length === 0 || !table.name) return;

    setIsLoadingColumns(true);
    try {
      let response;

      if (dataSourceIds.length === 1) {
        // Single data source - use existing endpoint
        response = await axios.post(
          `${getBackendUrl()}/api/database-metadata/datasources/${dataSourceIds[0]}/tables/${table.name}/columns`,
          {}, // No password - using the stored password in the backend
          {
            headers: getApiHeaders(),
            params: { schema: table.schema }
          }
        );
      } else {
        // Multiple data sources - use new merged columns endpoint
        response = await axios.post(
          `${getBackendUrl()}/api/database-metadata/datasources/merged-columns`,
          {
            dataSourceIds: dataSourceIds.map(id => parseInt(id)),
            tableName: table.name,
            schema: table.schema || 'public',
            password: null
          },
          { headers: getApiHeaders() }
        );
      }

      // Map response to column format
      const columnsData = response.data.map((col, index) => ({
        name: col.name,
        displayName: col.name,
        dataType: col.dataType,
        active: true, // Default to active
        displayOrder: (index + 1) * 10,
        remarks: col.remarks // Include remarks for multi-datasource info
      }));

      setColumns(columnsData);
      setFormData(prev => ({ ...prev, columns: columnsData }));

      if (dataSourceIds.length > 1) {
        toast.success(translate('componentProps.dataset.form.success.merged_columns',
          'Loaded {{count}} merged columns from {{sources}} data sources.',
          { count: columnsData.length, sources: dataSourceIds.length }));
      }
    } catch (err) {
      console.error("Error fetching columns:", err);
      toast.error(translate('componentProps.dataset.form.error.columns', "Failed to load columns. Please check your database connection."));
    } finally {
      setIsLoadingColumns(false);
    }
  }, [formData.dataSourceId, formData.dataSourceIds, getBackendUrl, getApiHeaders, translate]);

  // Handle table selection
  const handleTableSelect = useCallback((table) => {
    setSelectedTable(table.name);
    setFormData(prev => ({ ...prev, tableName: table.name }));

    // Fetch columns for the selected table
    fetchTableColumns(table);
  }, [fetchTableColumns]);

  // Handle query change
  const handleQueryChange = useCallback((query) => {
    setFormData(prev => ({ ...prev, query }));
  }, []);

  // Validate SQL query - improved with useCallback
  const validateQuery = useCallback(async () => {
    if (!formData.dataSourceId || !formData.query.trim()) return;

    setIsValidatingQuery(true);
    setQueryValidationResult(null);

    try {
      const validateResponse = await axios.post(
        `${getBackendUrl()}/api/database-metadata/datasources/${formData.dataSourceId}/query/validate`,
        { query: formData.query },
        { headers: getApiHeaders() }
      );

      if (validateResponse.data.valid) {
        // If valid, fetch columns from the query
        const columnsResponse = await axios.post(
          `${getBackendUrl()}/api/database-metadata/datasources/${formData.dataSourceId}/query/columns`,
          { query: formData.query },
          { headers: getApiHeaders() }
        );

        // Map response to column format
        const columnsData = columnsResponse.data.map((col, index) => ({
          name: col.name || col.label,
          displayName: col.label || col.name,
          dataType: col.dataType,
          active: true, // Default to active
          displayOrder: (index + 1) * 10
        }));

        setColumns(columnsData);
        setFormData(prev => ({ ...prev, columns: columnsData }));
        setQueryValidationResult({ valid: true, message: translate('componentProps.dataset.form.validation.success', "Query is valid.") });
        toast.success(translate('componentProps.dataset.form.validation.success.columns', "Query is valid and columns have been loaded."));
      } else {
        setQueryValidationResult({
          valid: false,
          message: validateResponse.data.message || translate('componentProps.dataset.form.validation.error', "Query is invalid.")
        });
        toast.error(translate('componentProps.dataset.form.validation.failed', "Query validation failed."));
      }
    } catch (err) {
      console.error("Error validating query:", err);
      const errorMessage = typeof err.response?.data === 'string'
        ? err.response.data
        : err.response?.data?.message
        || translate('componentProps.dataset.form.validation.error.generic', "Error validating query.");
      setQueryValidationResult({
        valid: false,
        message: errorMessage
      });
      toast.error(translate('componentProps.dataset.form.validation.error.syntax', "Failed to validate query. Please check your SQL syntax."));
    } finally {
      setIsValidatingQuery(false);
    }
  }, [formData.dataSourceId, formData.query, getBackendUrl, getApiHeaders, translate]);

  // Update columns
  const handleColumnsUpdate = useCallback((updatedColumns) => {
    setColumns(updatedColumns);
    setFormData(prev => ({ ...prev, columns: updatedColumns }));
  }, []);

  return {
    tables,
    selectedTable,
    setSelectedTable,
    isLoadingTables,
    isValidatingQuery,
    queryValidationResult,
    columns,
    setColumns,
    isLoadingColumns,
    fetchTablesForDataSource,
    fetchTablesForMultipleDataSources,
    handleChange,
    handleMultipleDataSourceChange,
    fetchTableColumns,
    handleTableSelect,
    handleQueryChange,
    validateQuery,
    handleColumnsUpdate,
  };
}

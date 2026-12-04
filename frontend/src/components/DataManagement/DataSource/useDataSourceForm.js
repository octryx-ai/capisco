import { useState, useEffect } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { useTenantKeyProperties } from '../../system/Tenants/tenantKeyProperties';
import { toast } from 'react-toastify';
import axios from 'axios';
import { INITIAL_DATA_SOURCE, getDefaultPort } from './dataSourceOptions';

export default function useDataSourceForm({ isOpen, onClose, dataSourceId }) {
  const { getBackendUrl, getApiHeaders } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [error, setError] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const [testResult, setTestResult] = useState(null);

  // Parameter input fields
  const [paramKey, setParamKey] = useState('');
  const [paramValue, setParamValue] = useState('');

  // Cloud accounts for DynamoDB (central AWS credentials, usable for SQS too)
  const [cloudAccounts, setCloudAccounts] = useState(null);

  // The source's columns as suggestions for the tenant column. null = not
  // loaded yet, [] = not readable (then a text field remains).
  const [tenantColumns, setTenantColumns] = useState(null);
  // The tenant properties a tenant column can carry instead of the data id.
  const tenantKeyProperties = useTenantKeyProperties(isOpen);

  const [formData, setFormData] = useState(INITIAL_DATA_SOURCE);

  // Load data source if editing
  useEffect(() => {
    if (dataSourceId) {
      fetchDataSource(dataSourceId);
    }

  }, [dataSourceId]);

  // Only load the cloud accounts once DynamoDB is selected
  useEffect(() => {
    if (formData.sourceType !== 'DYNAMODB' || cloudAccounts !== null) return;
    axios.get(`${getBackendUrl()}/api/cloud-accounts`, { headers: getApiHeaders() })
      .then(res => setCloudAccounts(Array.isArray(res.data) ? res.data : []))
      .catch(() => setCloudAccounts([]));

  }, [formData.sourceType, cloudAccounts]);

  // The tenant column should be selected, not typed: a typo either silently
  // filters nothing or breaks every query against the source. Suggestions only
  // exist once the source has been saved - before that there is no connection
  // to read the columns from.
  useEffect(() => {
    if (!dataSourceId) return;
    if (formData.sourceType !== 'DATABASE' && formData.sourceType !== 'EXTERNAL_DATABASE') return;
    axios.post(
      `${getBackendUrl()}/api/database-metadata/datasources/${dataSourceId}/tenant-column-candidates`,
      {}, { headers: getApiHeaders() })
      .then(res => setTenantColumns(Array.isArray(res.data) ? res.data : []))
      .catch(() => setTenantColumns([]));

  }, [dataSourceId, formData.sourceType]);

  const fetchDataSource = async (id) => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await axios.get(
        `${getBackendUrl()}/api/datasources/${id}`,
        { headers: getApiHeaders() }
      );

      // Set form data from response
      setFormData({
        ...response.data,
        // Clear password as it's not returned from backend
        password: '',
        // DIRECT is the only mode the backend accepts; an older stored value is not sent back
        connectionMode: 'DIRECT'
      });
    } catch (err) {
      console.error("Error fetching data source:", err);
      setError('Failed to load data source details.');
      toast.error('Failed to load data source details.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;

    if (type === 'checkbox') {
      setFormData(prevData => ({
        ...prevData,
        [name]: checked
      }));
    } else {
      setFormData(prevData => ({
        ...prevData,
        [name]: value
      }));
    }

    // Reset relevant fields when source type changes
    if (name === 'sourceType') {
      setFormData(prevData => ({
        ...prevData,
        sourceType: value,
        // Reset DATABASE specific fields when switching to EXTERNAL_DATABASE
        ...(value === 'EXTERNAL_DATABASE' && {
          driverClass: '',
          host: '',
          port: '',
          database: '',
          schema: '',
          username: '',
          password: '',
          connectionUrl: '',
          useCustomUrl: false
        }),
        // Reset EXTERNAL_DATABASE specific fields when switching to DATABASE
        ...(value === 'DATABASE' && {
          apiKey: '',
          apiSecret: '',
          baseUrl: '',
          authType: '',
          externalDatabaseName: '',
          externalApiCategory: 'SQL',
          connectionMode: 'DIRECT'
        })
      }));
    }

    // Set default port when driver changes
    if (name === 'driverClass') {
      const defaultPort = getDefaultPort(value);
      if (defaultPort && !formData.port) {
        setFormData(prevData => ({
          ...prevData,
          port: defaultPort
        }));
      }
    }
  };

  const handleAddParameter = (e) => {
    e.preventDefault();

    if (!paramKey.trim()) {
      toast.error('Parameter key cannot be empty');
      return;
    }

    // Add parameter to the list
    setFormData(prevData => ({
      ...prevData,
      additionalParameters: {
        ...prevData.additionalParameters,
        [paramKey.trim()]: paramValue
      }
    }));

    // Clear input fields
    setParamKey('');
    setParamValue('');
  };

  const handleRemoveParameter = (key) => {
    setFormData(prevData => {
      const updatedParams = { ...prevData.additionalParameters };
      delete updatedParams[key];
      return {
        ...prevData,
        additionalParameters: updatedParams
      };
    });
  };

  const handleTestConnection = async (e) => {
    e.preventDefault();
    setIsTesting(true);
    setError(null);
    setTestResult(null);

    try {
      // Different handling for DATABASE vs EXTERNAL_DATABASE
      if (formData.sourceType === 'EXTERNAL_DATABASE') {
        // For external databases, we'll validate credentials and configuration
        if (!formData.baseUrl || !formData.authType || !formData.externalDatabaseName) {
          setTestResult({
            success: false,
            message: 'Please fill in all required external database fields'
          });
          toast.error('Please fill in all required external database fields');
          return;
        }

        // Basic validation successful for external database
        setTestResult({
          success: true,
          message: 'External database configuration is valid. Full connection test will be performed after saving.'
        });
        toast.success('External database configuration is valid!');
      } else {
        // For database connections, use existing test endpoint
        const endpoint = dataSourceId ?
          `${getBackendUrl()}/api/datasources/${dataSourceId}/test-connection` :
          `${getBackendUrl()}/api/datasources/test-connection`;

        let payload;
        if (dataSourceId && !formData.password) {
          payload = {}; // Empty payload - use stored password
        } else {
          // Prepare payload; if DATABASE, exclude external-only fields
          payload = { ...formData };
          // Remove computed flags that backend DTO doesn't accept
          delete payload.externalDatabase;
          delete payload.databaseSource;
          if (formData.sourceType === 'DATABASE') {
            delete payload.authType;
            delete payload.apiKey;
            delete payload.apiSecret;
            delete payload.baseUrl;
            delete payload.externalDatabaseName;
            delete payload.externalApiCategory;
          }
          if (formData.sourceType === 'REDIS' || formData.sourceType === 'DYNAMODB') {
            // Key-value sources: strip the JDBC/external fields as on save
            delete payload.authType;
            delete payload.apiKey;
            delete payload.apiSecret;
            delete payload.baseUrl;
            delete payload.externalDatabaseName;
            delete payload.externalApiCategory;
            delete payload.driverClass;
            delete payload.schema;
            delete payload.connectionUrl;
            payload.useCustomUrl = false;
            if (payload.port === '') delete payload.port;
          }
        }

        const response = await axios.post(
          endpoint,
          payload,
          { headers: getApiHeaders() }
        );

        setTestResult(response.data);

        if (response.data.success) {
          toast.success('Connection test successful!');
        } else {
          toast.error(`Connection test failed: ${response.data.message}`);
        }
      }
    } catch (err) {
      console.error("Error testing connection:", err);
      setError('Failed to test connection.');
      toast.error('Failed to test connection.');
    } finally {
      setIsTesting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    try {
      // Prepare data to send, excluding authType for DATABASE sources
      const dataToSend = { ...formData, connectionMode: 'DIRECT' };
      // Remove computed flags that backend DTO doesn't accept (serialized from DTO getters)
      delete dataToSend.externalDatabase;
      delete dataToSend.databaseSource;
      if (formData.sourceType === 'DATABASE') {
        // Remove external database specific fields for DATABASE type
        delete dataToSend.authType;
        delete dataToSend.apiKey;
        delete dataToSend.apiSecret;
        delete dataToSend.baseUrl;
        delete dataToSend.externalDatabaseName;
        delete dataToSend.externalApiCategory;
      }
      if (formData.sourceType === 'REDIS' || formData.sourceType === 'DYNAMODB') {
        // Key-value sources: JDBC and external fields have no meaning
        delete dataToSend.authType;
        delete dataToSend.apiKey;
        delete dataToSend.apiSecret;
        delete dataToSend.baseUrl;
        delete dataToSend.externalDatabaseName;
        delete dataToSend.externalApiCategory;
        delete dataToSend.driverClass;
        delete dataToSend.schema;
        delete dataToSend.connectionUrl;
        dataToSend.useCustomUrl = false;
        // The tenant condition is appended to SQL - for key-value sources
        // there is no SQL for it to attach to.
        delete dataToSend.tenantColumn;
      }

      if (dataSourceId) {
        // Update existing
        await axios.put(
          `${getBackendUrl()}/api/datasources/${dataSourceId}`,
          dataToSend,
          { headers: getApiHeaders() }
        );
        toast.success('Data source updated successfully!');
      } else {
        // Create new
        await axios.post(
          `${getBackendUrl()}/api/datasources`,
          dataToSend,
          { headers: getApiHeaders() }
        );
        toast.success('Data source created successfully!');
      }

      onClose(true); // Close and refresh list
    } catch (err) {
      console.error("Error saving data source:", err);
      const errorMessage = typeof err?.response?.data === 'string'
        ? err.response.data
        : err?.response?.data?.message
        || err?.response?.data?.detail
        || err?.message
        || 'Failed to save data source.';
      setError(errorMessage);
      toast.error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  return {
    isLoading,
    isTesting,
    error,
    showPassword,
    setShowPassword,
    testResult,
    paramKey,
    setParamKey,
    paramValue,
    setParamValue,
    cloudAccounts,
    tenantColumns,
    tenantKeyProperties,
    formData,
    setFormData,
    handleChange,
    handleAddParameter,
    handleRemoveParameter,
    handleTestConnection,
    handleSubmit,
  };
}

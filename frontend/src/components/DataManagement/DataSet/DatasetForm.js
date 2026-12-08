import DatasetFormActions from './DatasetFormActions';
import useDatasetSave from './useDatasetSave';
import DatasetStepNavigation from './DatasetStepNavigation';
import useDatasetSelection from './useDatasetSelection';
import DatasetDetailsStep from './DatasetDetailsStep';
import DatasetSelectionStep from './DatasetSelectionStep';
import DatasetColumnsStep from './DatasetColumnsStep';
import DatasetMetricsStep from './DatasetMetricsStep';
import DatasetAccessStep from './DatasetAccessStep';
import DatasetTelemetrySection from './DatasetTelemetrySection';
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { toast } from 'react-toastify';
import axios from 'axios';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';

import { CxDialog } from '../../ui/CxDialog';
import './datasetDialog.css';

const DatasetForm = ({ isOpen, onClose, datasetId, workspaceId, workspaceKey }) => {
  const { getBackendUrl, getApiHeaders, hasRole } = useAuth();
  const isAdmin = typeof hasRole === 'function' && hasRole('ADMIN');
  const { translate } = useDynamicTranslation('componentDataset');
  const [isLoading, setIsLoading] = useState(false);
  const [step, setStep] = useState(1); // 1: Basic Info, 2: Data Selection, 3: Column Management, 4: Metrics, 5: ACL
  const [error, setError] = useState(null);
  // The name says it is missing only once somebody has left the field.
  const [nameTouched, setNameTouched] = useState(false);
  const [dataSources, setDataSources] = useState([]);

  // Form data
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    type: 'STATIC', // STATIC or VIRTUAL
    dataSourceId: '', // Keep for backward compatibility
    dataSourceIds: [], // New field for multiple data sources
    tableName: '',
    query: '',
    columns: [],
    metrics: [],
    acl: []
  });

  const {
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
    handleColumnsUpdate
  } = useDatasetSelection({ getBackendUrl, getApiHeaders, translate, setFormData, formData });
  // Calculate form validity for better button handling
  const isFormValid = useMemo(() => {
    if (step === 1) {
      // Accept either single dataSourceId (legacy) or multiple dataSourceIds
      const hasDataSource = formData.dataSourceId || (formData.dataSourceIds && formData.dataSourceIds.length > 0);
      const isValid = !!(formData.name && hasDataSource && formData.type);
      console.log('Form validation step 1:', {
        name: formData.name,
        dataSourceId: formData.dataSourceId,
        dataSourceIds: formData.dataSourceIds,
        hasDataSource,
        type: formData.type,
        isValid: isValid
      });
      return isValid;
    } else if (step === 2) {
      if (formData.type === 'STATIC') {
        return !!formData.tableName; // Only require table selection, not columns loaded
      } else {
        return !!formData.query && columns.length > 0;
      }
    } else if (step === 3) {
      // For columns step, we need at least one active column
      return columns.some(col => col.active);
    }
    // For metrics (step 4) and ACL (step 5), form is always valid
    return true;
  }, [step, formData.name, formData.dataSourceId, formData.dataSourceIds, formData.type, formData.tableName, formData.query, columns]);

  // Load data sources when component mounts - improved with useCallback
  const fetchDataSources = useCallback(async () => {
    try {
      // Workspace members get the data sources assigned to their workspace (names only).
      const url = isAdmin || !workspaceKey
        ? `${getBackendUrl()}/api/datasources`
        : `${getBackendUrl()}/api/workspace-settings/${encodeURIComponent(workspaceKey)}/data-sources`;
      const response = await axios.get(url, { headers: getApiHeaders() });
      setDataSources(response.data);
    } catch (err) {
      console.error('Error fetching data sources:', err);
      toast.error(translate('componentProps.dataset.form.error.datasources', 'Failed to load data sources.'));
    }
  }, [getBackendUrl, getApiHeaders, translate, isAdmin, workspaceKey]);

  useEffect(() => {
    fetchDataSources();

    // If editing existing dataset, load its data
    if (datasetId) {
      fetchDataset(datasetId);
    }
  }, [datasetId, fetchDataSources]);

  // Fetch existing dataset for editing - improved with useCallback
  const fetchDataset = useCallback(
    async id => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await axios.get(`${getBackendUrl()}/api/datasets/${id}`, { headers: getApiHeaders() });

        const dataset = response.data;
        setFormData({
          name: dataset.name,
          description: dataset.description || '',
          type: dataset.type,
          dataSourceId: dataset.dataSourceId,
          dataSourceIds: dataset.dataSourceIds || [], // Add the dataSourceIds
          tableName: dataset.tableName || '',
          query: dataset.query || '',
          columns: dataset.columns || [],
          metrics: dataset.metrics || [],
          acl: dataset.acl || []
        });

        setColumns(dataset.columns || []);

        // If data source is selected, fetch tables
        if (dataset.dataSourceId && dataset.type === 'STATIC') {
          fetchTablesForDataSource(dataset.dataSourceId);
          if (dataset.tableName) {
            setSelectedTable(dataset.tableName);
          }
        }
      } catch (err) {
        console.error('Error fetching dataset:', err);
        setError(translate('componentProps.dataset.form.error.fetch', 'Failed to load dataset details.'));
        toast.error(translate('componentProps.dataset.form.error.fetch', 'Failed to load dataset details.'));
      } finally {
        setIsLoading(false);
      }
    },
    [getBackendUrl, getApiHeaders, translate]
  );

  // Manage metrics
  const handleAddMetric = useCallback(metric => {
    setFormData(prev => ({
      ...prev,
      metrics: [...prev.metrics, metric]
    }));
  }, []);

  const handleRemoveMetric = useCallback(index => {
    setFormData(prev => ({
      ...prev,
      metrics: prev.metrics.filter((_, i) => i !== index)
    }));
  }, []);

  const handleSave = useDatasetSave({ setIsLoading, setError, formData, translate, datasetId, workspaceId, getBackendUrl, getApiHeaders });

  const handleContinue = useCallback(async () => {
    // Validate current step
    if (step === 1) {
      if (!formData.name) {
        toast.error(translate('componentProps.dataset.form.validation.required.name', 'Dataset name is required'));
        return;
      }
      const hasDataSource = formData.dataSourceId || (formData.dataSourceIds && formData.dataSourceIds.length > 0);
      if (!hasDataSource) {
        toast.error(translate('componentProps.dataset.form.validation.required.datasource', 'Please select a data source'));
        return;
      }
    } else if (step === 2) {
      if (formData.type === 'STATIC') {
        if (!formData.tableName) {
          toast.error(translate('componentProps.dataset.form.validation.required.table', 'Please select a table'));
          return;
        }
        // If columns aren't loaded yet, wait for them to load
        if (columns.length === 0 && !isLoadingColumns) {
          // Find the selected table and fetch its columns
          const selectedTableObj = tables.find(t => t.name === formData.tableName);
          if (selectedTableObj) {
            toast.info(translate('componentProps.dataset.form.loading.columns', 'Loading table columns...'));
            await fetchTableColumns(selectedTableObj);
          }
        }
        // Check if columns are still not available
        if (columns.length === 0) {
          toast.error(translate('componentProps.dataset.form.validation.required.columns', 'No columns available. Please check your table selection.'));
          return;
        }
      } else if (formData.type === 'VIRTUAL') {
        if (!formData.query) {
          toast.error(translate('componentProps.dataset.form.validation.required.query', 'SQL query is required'));
          return;
        }
        if (columns.length === 0) {
          toast.error(translate('componentProps.dataset.form.validation.required.columns', 'No columns available. Please validate your query.'));
          return;
        }
      }
    } else if (step === 3) {
      const activeColumns = columns.filter(col => col.active);
      if (activeColumns.length === 0) {
        toast.error(translate('componentProps.dataset.form.validation.required.activecolumns', 'At least one column must be marked as active'));
        return;
      }
    }

    // If all validations pass, proceed to next step
    if (step < 5) {
      setStep(step + 1);
    }
  }, [
    step,
    formData.name,
    formData.dataSourceId,
    formData.type,
    formData.tableName,
    formData.query,
    columns,
    isLoadingColumns,
    tables,
    fetchTableColumns,
    translate
  ]);

  const handlePrevStep = useCallback(() => {
    setStep(step - 1);
  }, [step]);

  const handleCompleteSubmission = useCallback(async () => {
    const savedData = await handleSave();
    if (savedData) {
      onClose(true);
    }
  }, [handleSave, onClose]);

  // Render current step
  const renderStepContent = () => {
    switch (step) {
      case 1:
        return (
          <DatasetDetailsStep
            translate={translate}
            nameTouched={nameTouched}
            formData={formData}
            handleChange={handleChange}
            setNameTouched={setNameTouched}
            fetchDataSources={fetchDataSources}
            dataSources={dataSources}
            handleMultipleDataSourceChange={handleMultipleDataSourceChange}
          />
        );
      case 2:
        return (
          <DatasetSelectionStep
            formData={formData}
            translate={translate}
            fetchTablesForDataSource={fetchTablesForDataSource}
            fetchTablesForMultipleDataSources={fetchTablesForMultipleDataSources}
            isLoadingTables={isLoadingTables}
            tables={tables}
            selectedTable={selectedTable}
            handleTableSelect={handleTableSelect}
            handleQueryChange={handleQueryChange}
            validateQuery={validateQuery}
            isValidatingQuery={isValidatingQuery}
            queryValidationResult={queryValidationResult}
            isLoadingColumns={isLoadingColumns}
            columns={columns}
          />
        );
      case 3:
        return (
          <>
            <DatasetColumnsStep translate={translate} columns={columns} handleColumnsUpdate={handleColumnsUpdate} />
            <DatasetTelemetrySection translate={translate} datasetId={datasetId} getBackendUrl={getBackendUrl} getApiHeaders={getApiHeaders} />
          </>
        );
      case 4:
        return (
          <DatasetMetricsStep
            translate={translate}
            formData={formData}
            columns={columns}
            handleAddMetric={handleAddMetric}
            handleRemoveMetric={handleRemoveMetric}
          />
        );
      case 5:
        return <DatasetAccessStep translate={translate} formData={formData} datasetId={datasetId} setFormData={setFormData} />;
      default:
        return null;
    }
  };

  // Function to check if a step can be navigated to
  const canNavigateToStep = useCallback(
    targetStep => {
      if (targetStep === 1) return true; // Always can go to step 1

      // Step 2: Need basic info filled
      if (targetStep === 2) {
        return formData.name && formData.dataSourceId && formData.type;
      }

      // Step 3: Need data selection completed
      if (targetStep === 3) {
        if (formData.type === 'STATIC') {
          return formData.tableName; // Only require table selection
        } else {
          return formData.query && columns.length > 0;
        }
      }

      // Step 4 and 5: Need at least one active column
      if (targetStep >= 4) {
        return columns.some(col => col.active);
      }

      return true;
    },
    [formData.name, formData.dataSourceId, formData.type, formData.tableName, formData.query, columns]
  );

  // Handle step navigation with validation
  const handleStepNavigation = useCallback(
    targetStep => {
      if (canNavigateToStep(targetStep)) {
        setStep(targetStep);
      } else {
        // Show a toast message about missing requirements
        let message = '';
        if (targetStep === 2) {
          message = translate('componentProps.dataset.form.error.step2', 'Please complete basic information first.');
        } else if (targetStep === 3) {
          message = translate('componentProps.dataset.form.error.step3', 'Please select a data source and table/query first.');
        } else if (targetStep >= 4) {
          message = translate('componentProps.dataset.form.error.step4', 'Please configure columns first.');
        }
        toast.warning(message);
      }
    },
    [canNavigateToStep, translate]
  );

  const stepTitle = stepNumber => {
    switch (stepNumber) {
      case 1:
        return translate('componentProps.dataset.form.stepLabels.details', 'Basic Info');
      case 2:
        return formData.type === 'STATIC'
          ? translate('componentProps.dataset.form.stepLabels.sourceSelection.table', 'Table Selection')
          : translate('componentProps.dataset.form.stepLabels.sourceSelection.query', 'Query Definition');
      case 3:
        return translate('componentProps.dataset.form.stepLabels.columns', 'Columns');
      case 4:
        return translate('componentProps.dataset.form.stepLabels.metrics', 'Metrics');
      default:
        return translate('componentProps.dataset.form.stepLabels.accessControl', 'Access Control');
    }
  };

  if (!isOpen) return null;

  return (
    <CxDialog
      onClose={() => onClose(false)}
      size="xl"
      className="admin-dialog-dataset-wizard"
      titleId="datasetform-dialog-title"
      title={
        datasetId
          ? translate('componentProps.dataset.form.title.edit', 'Edit Dataset')
          : translate('componentProps.dataset.form.title.new', 'Create New Dataset')
      }
      subtitle={`${step} / 5 · ${stepTitle(step)}`}
      closeLabel={translate('componentProps.dataset.form.button.cancel', 'Cancel')}
      error={error}
      onSubmit={e => {
        e.preventDefault();
      }}
      footer={
        <DatasetFormActions
          onClose={onClose}
          isLoading={isLoading}
          translate={translate}
          step={step}
          handlePrevStep={handlePrevStep}
          handleContinue={handleContinue}
          isFormValid={isFormValid}
          handleSave={handleSave}
          handleCompleteSubmission={handleCompleteSubmission}
        />
      }
    >
      <DatasetStepNavigation
        translate={translate}
        step={step}
        canNavigateToStep={canNavigateToStep}
        handleStepNavigation={handleStepNavigation}
        stepTitle={stepTitle}
      />
      {renderStepContent()}
    </CxDialog>
  );
};

export default DatasetForm;

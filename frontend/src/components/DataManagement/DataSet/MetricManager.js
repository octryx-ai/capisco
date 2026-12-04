import React, { useState, useEffect } from 'react';
import { Plus, Trash2, Calculator, X } from 'lucide-react';
import { toast } from 'react-toastify';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { CxField } from '../../ui/CxDialog';
import { Notice } from '../../ui/SettingsSection';
import './datasetDialog.css';

const MetricManager = ({ metrics, columns, onAdd, onRemove }) => {
  const { translate } = useDynamicTranslation('componentDataset');
  const [showAddForm, setShowAddForm] = useState(false);
  const [newMetric, setNewMetric] = useState({
    name: '',
    displayName: '',
    description: '',
    column: '',
    aggregation: 'SUM',
    active: true
  });

  // Reset form
  const resetForm = () => {
    setNewMetric({
      name: '',
      displayName: '',
      description: '',
      column: '',
      aggregation: 'SUM',
      active: true
    });
  };

  // Handle form input changes
  const handleInputChange = e => {
    const { name, value } = e.target;
    setNewMetric(prev => ({
      ...prev,
      [name]: value
    }));

    // Auto-set display name if empty
    if (name === 'name' && !newMetric.displayName) {
      setNewMetric(prev => ({
        ...prev,
        displayName: value
      }));
    }
  };

  // Handle column selection
  const handleColumnChange = e => {
    const columnName = e.target.value;
    setNewMetric(prev => ({
      ...prev,
      column: columnName,
      // Auto-generate a metric name based on column and aggregation
      name: prev.name || `${prev.aggregation.toLowerCase()}_${columnName.toLowerCase().replace(/[^a-z0-9]/g, '_')}`
    }));
  };

  // Handle aggregation type change
  const handleAggregationChange = e => {
    const aggregation = e.target.value;
    setNewMetric(prev => ({
      ...prev,
      aggregation,
      // Update name if it was auto-generated
      name: prev.column ? `${aggregation.toLowerCase()}_${prev.column.toLowerCase().replace(/[^a-z0-9]/g, '_')}` : prev.name
    }));
  };

  // Add new metric
  const handleAddMetric = e => {
    e.preventDefault();

    // Validation
    if (!newMetric.name || !newMetric.displayName || !newMetric.column || !newMetric.aggregation) {
      toast.error('All required fields must be filled');
      return;
    }

    // Check for duplicate metric names
    if (metrics.some(m => m.name === newMetric.name)) {
      toast.error('A metric with this name already exists');
      return;
    }

    // Add metric
    const metricToAdd = {
      ...newMetric,
      id: newMetric.id || `temp-${Date.now()}`, // Ensure it has a unique ID (even temporary)
      type: newMetric.aggregation, // Make sure metric type is correctly mapped from aggregation
      sourceColumn: newMetric.column // Ensure sourceColumn is set from column selection
    };

    onAdd(metricToAdd);
    resetForm();
    setShowAddForm(false);

    console.log('Added metric:', metricToAdd);
  };

  // Add console logging to help debug metric operations
  useEffect(() => {
    console.log('MetricManager - Current metrics:', metrics);
    console.log('MetricManager - Available columns:', columns);
  }, [metrics, columns]);

  const isNumeric = col => ['INTEGER', 'FLOAT', 'DOUBLE', 'DECIMAL', 'NUMERIC', 'NUMBER'].includes(col.dataType.toUpperCase());

  return (
    <div className="cx-dlg-section">
      {/* Metrics List */}
      <div className="dataset-wizard-tablewrap">
        <table className="cx-dlg-table">
          <thead>
            <tr>
              <th scope="col">{translate('componentProps.dataset.metric.name', 'Metric Name')}</th>
              <th scope="col">{translate('componentProps.dataset.metric.displayName', 'Display Name')}</th>
              <th scope="col">{translate('componentProps.dataset.metric.column', 'Column')}</th>
              <th scope="col">{translate('componentProps.dataset.metric.aggregation', 'Aggregation Type')}</th>
              <th scope="col" style={{ width: 60 }}>
                <span className="sr-only">{translate('componentProps.dataset.column.actions', 'Actions')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {metrics.length > 0 ? (
              metrics.map((metric, index) => (
                <tr key={index}>
                  <td className="cx-dlg-strong cx-dlg-mono">{metric.name}</td>
                  <td>{metric.displayName}</td>
                  <td>{columns.find(col => col.name === metric.column)?.displayName || metric.column}</td>
                  <td>
                    <span className="cx-badge cx-badge--sm">
                      {translate(
                        `componentProps.dataset.metric.aggregation.${metric.aggregation.toLowerCase()}`,
                        metric.aggregation.charAt(0).toUpperCase() + metric.aggregation.slice(1)
                      )}
                    </span>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <button
                      type="button"
                      onClick={() => onRemove(index)}
                      className="cx-btn cx-btn--icon cx-btn--danger"
                      title={translate('deletebutton', 'Delete')}
                      aria-label={translate('deletebutton', 'Delete')}
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="5" className="cx-dlg-muted" style={{ textAlign: 'center', padding: '16px 10px' }}>
                  {translate('componentProps.dataset.metric.noMetrics', 'No metrics defined yet.')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Add Metric Button */}
      {!showAddForm && (
        <div className="cx-dlg-actions">
          <button type="button" onClick={() => setShowAddForm(true)} className="cx-btn">
            <Plus size={13} aria-hidden="true" />
            {translate('componentProps.dataset.metric.add', 'Add Metric')}
          </button>
        </div>
      )}

      {/* Add Metric Form */}
      {showAddForm && (
        <div className="cx-dlg-box cx-dlg-box--sunken cx-dlg-box--pad cx-dlg-section">
          <div className="cx-dlg-section__head">
            <h4 className="cx-dlg-section__title">{translate('componentProps.dataset.metric.title', 'Add New Metric')}</h4>
            <button
              type="button"
              onClick={() => {
                setShowAddForm(false);
                resetForm();
              }}
              className="cx-btn cx-btn--icon"
              aria-label={translate('componentProps.dataset.metric.cancel', 'Cancel')}
            >
              <X size={14} />
            </button>
          </div>

          <form onSubmit={handleAddMetric} className="cx-dlg-grid">
            <CxField label={translate('componentProps.dataset.metric.column', 'Column')} htmlFor="column" required>
              <select id="column" name="column" value={newMetric.column} onChange={handleColumnChange} className="cx-dlg-input" required>
                <option value="">{translate('componentProps.dataset.metric.column.select', 'Select a column')}</option>
                {columns.filter(isNumeric).map(col => (
                  <option key={col.name} value={col.name}>
                    {col.displayName || col.name}
                  </option>
                ))}
              </select>
            </CxField>

            <CxField label={translate('componentProps.dataset.metric.aggregation', 'Aggregation Type')} htmlFor="aggregation" required>
              <select id="aggregation" name="aggregation" value={newMetric.aggregation} onChange={handleAggregationChange} className="cx-dlg-input" required>
                <option value="SUM">{translate('componentProps.dataset.metric.aggregation.sum', 'Sum')}</option>
                <option value="AVG">{translate('componentProps.dataset.metric.aggregation.avg', 'Average')}</option>
                <option value="MIN">{translate('componentProps.dataset.metric.aggregation.min', 'Minimum')}</option>
                <option value="MAX">{translate('componentProps.dataset.metric.aggregation.max', 'Maximum')}</option>
                <option value="COUNT">{translate('componentProps.dataset.metric.aggregation.count', 'Count')}</option>
              </select>
            </CxField>

            <CxField
              label={translate('componentProps.dataset.metric.name', 'Metric Name')}
              htmlFor="name"
              required
              help={translate('componentProps.dataset.metric.name.help', 'Used as the identifier in data operations')}
            >
              <input
                type="text"
                id="name"
                name="name"
                value={newMetric.name}
                onChange={handleInputChange}
                className="cx-dlg-input cx-dlg-input--mono"
                placeholder={translate('componentProps.dataset.metric.name.placeholder', 'e.g., sum_revenue')}
                required
              />
            </CxField>

            <CxField
              label={translate('componentProps.dataset.metric.displayName', 'Display Name')}
              htmlFor="displayName"
              required
              help={translate('componentProps.dataset.metric.displayName.help', 'Human-readable name shown in UI')}
            >
              <input
                type="text"
                id="displayName"
                name="displayName"
                value={newMetric.displayName}
                onChange={handleInputChange}
                className="cx-dlg-input"
                placeholder={translate('componentProps.dataset.metric.displayName.placeholder', 'e.g., Total Revenue')}
                required
              />
            </CxField>

            <CxField label={translate('componentProps.dataset.metric.description', 'Description')} htmlFor="description" span={2}>
              <textarea
                id="description"
                name="description"
                value={newMetric.description}
                onChange={handleInputChange}
                rows={2}
                className="cx-dlg-input"
                placeholder={translate('componentProps.dataset.metric.description.placeholder', 'Optional description for this metric')}
              />
            </CxField>

            <div className="cx-dlg-field--full cx-dlg-actions" style={{ justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => {
                  setShowAddForm(false);
                  resetForm();
                }}
                className="cx-btn"
              >
                {translate('componentProps.dataset.metric.cancel', 'Cancel')}
              </button>
              <button type="submit" className="cx-btn">
                <Calculator size={13} aria-hidden="true" />
                {translate('componentProps.dataset.metric.add', 'Add Metric')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Info section */}
      {columns.length > 0 && columns.filter(isNumeric).length === 0 && (
        <Notice tone="warn">
          {translate(
            'componentProps.dataset.metric.noNumeric',
            'No numeric columns available to create metrics. Metrics can only be created on numeric data types.'
          )}
        </Notice>
      )}
    </div>
  );
};

export default MetricManager;

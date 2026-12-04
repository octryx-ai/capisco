import React from 'react';
import MetricManager from './MetricManager';
import { CxDialogSection } from '../../ui/CxDialog';
import { Notice } from '../../ui/SettingsSection';

export default function DatasetMetricsStep({ translate, formData, columns, handleAddMetric, handleRemoveMetric }) {
  return (
    <CxDialogSection
      title={translate('componentProps.dataset.form.metricDefinition.title', 'Define Metrics')}
      actions={
        <span className="cx-dlg-field__help">
          {translate('componentProps.dataset.form.metrics.count', '{count} metrics defined').replace('{count}', formData.metrics.length)}
        </span>
      }
    >
      <MetricManager metrics={formData.metrics} columns={columns.filter(c => c.active)} onAdd={handleAddMetric} onRemove={handleRemoveMetric} />

      <Notice tone="info" title={translate('componentProps.dataset.form.metrics.about.title', 'About Metrics')}>
        {translate(
          'componentProps.dataset.form.metrics.about.description',
          'Metrics are virtual columns that perform aggregations like SUM, COUNT, AVG on your data. They are calculated on-the-fly when querying the dataset.'
        )}
      </Notice>
    </CxDialogSection>
  );
}

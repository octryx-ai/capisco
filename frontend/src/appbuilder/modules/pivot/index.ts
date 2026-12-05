import { Table } from 'lucide-react';
import React from 'react';
import { PivotComponent } from './PivotComponent';
import { PivotProperties } from './PivotProperties';
import { ComponentModule } from '../registry';

export const PivotModule: ComponentModule = {
  type: 'pivot',
  icon: React.createElement(Table, { size: 20 }),
  label: 'Pivot table',
  category: 'Data',
  sectionedProperties: true, autoSummary: true,
  contentField: {
    texts: t => ({
      label: t('props.common.title', { defaultValue: 'Title' }),
      placeholder: t('props.pivot.titlePlaceholder', { defaultValue: 'e.g. orders per region and type' })
    })
  },
  render: props => React.createElement(PivotComponent, props),
  renderProperties: props => React.createElement(PivotProperties, props),
  createNew: () => ({
    id: `pivot-${Date.now()}`,
    type: 'pivot',
    content: 'Pivot',
    properties: {
      rows: '',
      cols: '',
      measures: '[]',
      limit: '5000',
      showSubtotals: 'true',
      showRowTotals: 'true',
      showColumnTotals: 'true',
      heat: 'false'
    }
  })
};

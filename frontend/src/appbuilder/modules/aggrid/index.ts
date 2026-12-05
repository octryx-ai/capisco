import { Table } from 'lucide-react';
import React from 'react';
import { TableComponent } from './components/TableComponent';
import { TableProperties } from './properties/TableProperties';
import { ComponentModule } from '../registry';

export const AGGridModule: ComponentModule = {
  type: 'aggrid',
  icon: React.createElement(Table, { size: 20 }),
  label: 'AG Grid Table',
  category: 'Data',
  sectionedProperties: true, autoSummary: true,
  contentField: {
    texts: t => ({
      label: t('props.table.title', { defaultValue: 'Table title' }),
      placeholder: t('props.table.titlePlaceholder', { defaultValue: 'Enter a table title' })
    })
  },

  render: props => React.createElement(TableComponent, props),
  renderProperties: props => React.createElement(TableProperties, props),
  // rowActions[].visibleWhen is evaluated per row ({{row.x}} = the grid row).
  templateProperties: ['rowActions'],

  createNew: () => ({
    id: `aggrid-${Date.now()}`,
    type: 'aggrid',
    content: 'New AG Grid table',
    dataSource: '',
    properties: {
      query: 'SELECT * FROM table',
      pageSize: '10',
      columnConfigs: '{}',
      filters: '[]',
      showCheckbox: 'true',
      stickyCheckbox: 'true',
      enableRowSelection: 'true',
      enableColumnResize: 'true',
      enableColumnMove: 'true',
      enableSorting: 'true',
      enableFilter: 'true',
      theme: 'ag-theme-alpine',
      rowHeight: '40',
      headerHeight: '40',
      animateRows: 'true',
      pagination: 'true',
      maxHeight: '500'
    }
  })
};

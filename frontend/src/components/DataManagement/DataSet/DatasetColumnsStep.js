import React from 'react';
import ColumnManager from './ColumnManager';
import { CxDialogSection } from '../../ui/CxDialog';

export default function DatasetColumnsStep({ translate, columns, handleColumnsUpdate }) {
  return (
    <CxDialogSection
      title={translate('componentProps.dataset.form.columnManagement.title', 'Manage Columns')}
      actions={(
        <span className="cx-dlg-field__help">
          {translate('componentProps.dataset.form.columns.status', '{active} of {total} columns active')
            .replace('{active}', columns.filter(c => c.active).length)
            .replace('{total}', columns.length)}
        </span>
      )}
    >
      <ColumnManager
        columns={columns}
        onChange={handleColumnsUpdate}
      />
    </CxDialogSection>
  );
}

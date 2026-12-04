import React from 'react';
import DatasetACLManager from './DatasetACLManager';
import { CxDialogSection } from '../../ui/CxDialog';

export default function DatasetAccessStep({ translate, formData, datasetId, setFormData }) {
  return (
    <CxDialogSection
      title={translate('componentProps.dataset.form.accessControl.title', 'Access Control List')}
      actions={(
        <span className="cx-dlg-field__help">
          {translate('componentProps.dataset.form.acl.count', '{count} groups assigned')
            .replace('{count}', formData.acl.length)}
        </span>
      )}
    >
      <DatasetACLManager
        datasetId={datasetId}
        initialACLs={formData.acl}
        onACLChange={(acls) => setFormData(prev => ({ ...prev, acl: acls }))}
      />
    </CxDialogSection>
  );
}

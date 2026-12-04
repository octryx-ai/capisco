import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { GuardedField } from '../../ui';

/**
 * The tenant's data id in a section of its own: the tenant filter puts it into every query. New tenants get it
 * assigned on save, so nobody has to guess a free number.
 */
const TenantDataIdSection = ({ isEditing, externalKey, setExternalKey, translate }) => (
  <div className="border border-gray-200 rounded-md p-4">
    <h3 className="text-lg font-medium mb-1 text-gray-800">{translate('componentTenant.tenant.form.keysTitle', 'Identifiers in the connected data')}</h3>
    <p className="text-sm text-gray-600 dark:text-gray-300 mb-3">
      {translate(
        'componentTenant.tenant.form.keysIntro',
        'The tenant filter puts this number into every query. A connected data set that stores this tenant under a number of its own uses a tenant property for it, and each data source declares which one its tenant column carries.'
      )}
    </p>

    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div>
        <label htmlFor="externalKey" className="block text-sm font-medium text-gray-700">
          {translate('componentTenant.tenant.form.externalKey', 'Data ID')}
        </label>
        {isEditing ? (
          <GuardedField
            locked
            name={translate('componentTenant.tenant.form.externalKey', 'Data ID')}
            consequence={translate(
              'componentTenant.tenant.form.externalKeyConsequence',
              'Connected systems partition their stored data by this number. A tenant ' +
                'whose number changes gets an empty history: every record then looks ' +
                'like the first one of a new customer.'
            )}
          >
            <input type="text" id="externalKey" value={externalKey} onChange={e => setExternalKey(e.target.value)} className="input mt-1 w-full" />
          </GuardedField>
        ) : (
          <input
            type="text"
            id="externalKey"
            value={translate('componentTenant.tenant.form.externalKeyAssigned', 'Assigned on save')}
            readOnly
            disabled
            className="input mt-1 w-full"
          />
        )}
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
          {translate(
            'componentTenant.tenant.form.externalKeyHelp',
            'The number this tenant carries in the business data - orders, tickets and everything derived from them. Data sources set to "Data ID" filter with this value. Without it, its users see nothing.'
          )}
        </p>
      </div>
    </div>

    <div className="mt-3 flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-amber-900">
      <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
      <p className="text-xs">
        <span className="font-semibold">{translate('componentTenant.tenant.form.keysWarningTitle', 'One tenant, several numbers - do not mix them up.')}</span>{' '}
        {translate(
          'componentTenant.tenant.form.keysWarning',
          "The ranges overlap: the data id is usually a valid value of a tenant property as well. A data source set to the wrong one does not produce an empty result - it shows another tenant's rows."
        )}
      </p>
    </div>
  </div>
);

export default TenantDataIdSection;

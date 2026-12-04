import React from 'react';
import { ArrowRight, Save } from 'lucide-react';
import { Notice } from '../../ui/SettingsSection';
import { moduleName, safeLink } from '../stagingModules';
import { kindLabel } from './stagingLabels';

const FillInLink = ({ href, t }) => (
  <a href={href} className="cx-btn" style={{ marginLeft: 'auto' }}>
    {t('staging.fillIn', { defaultValue: 'Fill in' })} <ArrowRight size={13} aria-hidden="true" />
  </a>
);

const MissingFields = ({ entry, t }) => (
  <span className="cx-mono" style={{ color: 'var(--cs-danger-ink)', fontSize: '11px' }}>
    {t('staging.missingFields', { defaultValue: 'missing' })}: {(entry.missing || []).join(', ')}
  </span>
);

/**
 * What this environment still needs after an import: connections without an address, module settings and
 * variables without a value.
 */
const StagingNeedsAttention = ({ t, openConnections, openModules, openValues, installedModules, drafts, setDrafts, onSaveValue }) => (
  <>
    {openConnections.length > 0 && (
      <Notice
        tone="danger"
        title={t('staging.connectionsIncomplete', {
          defaultValue: '{{count}} connection(s) cannot be used yet',
          count: openConnections.length
        })}
      >
        <span className="block">
          {t('staging.connectionsIncompleteHint', {
            defaultValue:
              'These came from the repository without address and credentials - those belong to this environment. Open each one and fill in what is missing.'
          })}
        </span>
        <div className="cx-notice__rows">
          {openConnections.map(v => (
            <div key={`${v.kind}-${v.id}`} className="cx-notice__row">
              <span className="cx-muted flex-shrink-0" style={{ width: '9rem', fontSize: '12px' }}>
                {kindLabel(t, v.kind)}
              </span>
              <span className="cx-table__name">{v.name}</span>
              <MissingFields entry={v} t={t} />
              <FillInLink t={t} href={v.kind === 'datasources' ? `/data-management/datasources?edit=${v.id}` : '/service-connections'} />
            </div>
          ))}
        </div>
      </Notice>
    )}

    {openModules.length > 0 && (
      <div data-testid="staging-module-values">
        <Notice
          tone="danger"
          title={t('staging.moduleValuesNeeded', {
            defaultValue: "{{count}} setting(s) of installed modules need this environment's values",
            count: openModules.length
          })}
        >
          <span className="block">
            {t('staging.moduleValuesNeededHint', {
              defaultValue:
                'These arrived with the sync without their values - an address, a file, a queue of this environment. Each module shows where they are entered.'
            })}
          </span>
          <div className="cx-notice__rows">
            {openModules.map(v => {
              const link = safeLink(v.link);
              return (
                <div key={`${v.module || v.kind}-${v.id}`} className="cx-notice__row">
                  <span className="cx-muted flex-shrink-0" style={{ width: '10rem', fontSize: '12px' }}>
                    {moduleName(v, installedModules, t)}
                  </span>
                  <span className="cx-table__name">{v.name}</span>
                  <MissingFields entry={v} t={t} />
                  {link && <FillInLink t={t} href={link} />}
                </div>
              );
            })}
          </div>
        </Notice>
      </div>
    )}

    {openValues.length > 0 && (
      <Notice
        tone="warn"
        title={t('staging.valuesNeeded', {
          defaultValue: '{{count}} value(s) are needed in this environment',
          count: openValues.length
        })}
      >
        <span className="block">
          {t('staging.valuesNeededHint', {
            defaultValue:
              'Datasources and service connections were created by the sync, but their address and credentials belong to this environment. Nothing connects until these are filled in.'
          })}
        </span>
        <div className="cx-notice__rows">
          {openValues.map(v => (
            <div key={v.name} className="cx-notice__row">
              <code className="cx-mono flex-shrink-0 truncate" style={{ width: '16rem', color: 'var(--apb-heading)' }} title={v.description || v.name}>
                ${'{'}
                {v.name}
                {'}'}
              </code>
              <input
                type={v.secret ? 'password' : 'text'}
                value={drafts[v.name] || ''}
                placeholder={v.description || t('staging.valuePlaceholder', { defaultValue: 'value for this environment' })}
                aria-label={v.name}
                onChange={e => setDrafts({ ...drafts, [v.name]: e.target.value })}
                className="cx-input flex-1"
              />
              <button
                type="button"
                onClick={() => onSaveValue(v.name, drafts[v.name])}
                disabled={!drafts[v.name]}
                className="cx-btn cx-btn--icon"
                title={t('common.save', { defaultValue: 'Save' })}
                aria-label={t('common.save', { defaultValue: 'Save' })}
              >
                <Save size={13} />
              </button>
            </div>
          ))}
        </div>
      </Notice>
    )}
  </>
);

export default StagingNeedsAttention;

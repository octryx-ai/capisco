import React from 'react';
import { Notice, SettingsSection } from '../../ui/SettingsSection';

/** What a push of this environment would write, by folder, including the kinds that could not be read. */
const StagingExportPreview = ({ t, preview }) => (
  <SettingsSection
    title={
      <>
        {t('staging.whatWouldGo', { defaultValue: 'What this environment would export' })}
        <span className="cx-badge">
          {preview.files} {t('staging.files', { defaultValue: 'files' })}
        </span>
      </>
    }
    help={t('staging.noSecrets', {
      defaultValue:
        'Datasources and service connections travel with their settings, but never with a literal address or credentials - only with references like ${NAME}. Secrets are never written to the repository.'
    })}
    body="pad"
  >
    <div className="cx-chips">
      {Object.entries(preview.byFolder || {}).map(([folderName, n]) => (
        <span key={folderName} className="cx-chip">
          {folderName} <span className="cx-chip__count">{n}</span>
        </span>
      ))}
    </div>
    {/* An unreadable kind is not exported, so it must be visible here rather than only in the server log. */}
    {(preview.failed || []).length > 0 && (
      <div style={{ marginTop: '10px' }}>
        <Notice
          tone="warn"
          title={t('staging.exportFailedTitle', {
            defaultValue: 'Some kinds could not be read and are not part of this export'
          })}
        >
          <span className="block">
            {t('staging.exportFailedHint', {
              defaultValue:
                'They are marked as not covered, so a mirror import will not delete anything of that kind in the target - but it will also not receive their current state. Fix the cause and push again.'
            })}
          </span>
          <span className="block cx-mono" style={{ marginTop: '2px' }}>
            {(preview.failed || []).join(', ')}
          </span>
        </Notice>
      </div>
    )}
  </SettingsSection>
);

export default StagingExportPreview;

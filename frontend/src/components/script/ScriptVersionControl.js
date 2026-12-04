// ScriptVersionControl.js - the version history of a script: drafts, publishing, activation and diffs.
import React from 'react';
import { GitCommit, GitMerge, Save, Check, AlertTriangle } from 'lucide-react';
import useDynamicTranslation from '../../hooks/useDynamicTranslation';
import { Loading } from '../ui';
import useScriptVersions from './useScriptVersions';
import { VersionCreateForm, VersionCompareForm } from './VersionForms';
import VersionHistoryTable from './VersionHistoryTable';

const ScriptVersionControl = ({ scriptId, currentContent, scriptService, onRevert, onVersionCreate }) => {
  const { translate } = useDynamicTranslation('componentScript');
  const versionState = useScriptVersions({ scriptId, currentContent, scriptService, onVersionCreate });
  const { versions, loading, error, creatingVersion, setCreatingVersion, draftVersion, comparing, handlePublishDraft, startComparing } = versionState;

  return (
    <div className="rounded border overflow-hidden" style={{ background: 'var(--apb-surface)', borderColor: 'var(--apb-border)' }}>
      <div
        className="border-b px-4 py-2 flex justify-between items-center"
        style={{ background: 'var(--apb-surface-sunken)', borderColor: 'var(--apb-border)' }}
      >
        <div className="flex items-center gap-2">
          <GitCommit size={14} className="text-gray-500 dark:text-gray-400" />
          <h3 className="text-xs font-semibold text-gray-700 dark:text-gray-300">{translate('componentProps.script.version.title', 'Version Control')}</h3>
        </div>
        <div className="flex items-center gap-2">
          {draftVersion ? (
            <button type="button" className="btn-primary btn-sm" onClick={handlePublishDraft}>
              <Check size={13} className="mr-1" />
              {translate('componentProps.script.version.publishDraft', 'Publish Draft')}
            </button>
          ) : (
            <button type="button" className="btn-secondary btn-sm" onClick={() => setCreatingVersion(true)} disabled={creatingVersion}>
              <Save size={13} className="mr-1" />
              {translate('componentProps.script.version.saveDraft', 'Save Draft')}
            </button>
          )}
          {versions.length > 1 && (
            <button type="button" className="btn-secondary btn-sm" onClick={startComparing}>
              <GitMerge size={13} className="mr-1" />
              {translate('componentProps.script.version.compareVersions', 'Compare')}
            </button>
          )}
        </div>
      </div>

      {error && (
        <div
          className="bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 px-4 py-2 text-xs flex items-center border-b"
          style={{ borderColor: 'var(--apb-border)' }}
        >
          <AlertTriangle size={14} className="mr-2 shrink-0" />
          {error}
        </div>
      )}

      {creatingVersion && <VersionCreateForm state={versionState} translate={translate} />}

      {comparing && <VersionCompareForm state={versionState} translate={translate} />}

      <div className="overflow-x-auto">
        {loading ? (
          <div className="p-4">
            <Loading label={translate('componentProps.script.version.loading', 'Loading version history...')} />
          </div>
        ) : (
          <VersionHistoryTable state={versionState} translate={translate} onRevert={onRevert} />
        )}
      </div>
    </div>
  );
};

export default ScriptVersionControl;

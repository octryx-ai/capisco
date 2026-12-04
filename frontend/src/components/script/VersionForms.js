import React from 'react';
import { ArrowRight } from 'lucide-react';
import { Loading } from '../ui';
import { formatVersionDate } from './versionFormat';
import VersionDiffView from './VersionDiffView';

/** The form that saves the current content as the draft version. */
export const VersionCreateForm = ({ state: v, translate }) => (
  <div className="p-4 border-b space-y-3" style={{ background: 'var(--apb-surface-sunken)', borderColor: 'var(--apb-border)' }}>
    <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-700 dark:text-gray-300">
      {translate('componentProps.script.version.saveDraftTitle', 'Save Draft Version')}
    </h4>
    <div>
      <label className="block text-xs text-gray-700 dark:text-gray-300 mb-1">
        {translate('componentProps.script.version.versionName', 'Version Name')}
      </label>
      <input
        type="text"
        value={v.versionName}
        onChange={(e) => v.setVersionName(e.target.value)}
        className="input input-sm w-full"
        placeholder={translate('componentProps.script.version.versionNamePlaceholder', 'e.g. Fix calculation bug')}
      />
    </div>
    <div>
      <label className="block text-xs text-gray-700 dark:text-gray-300 mb-1">
        {translate('componentProps.script.version.versionDescription', 'Comment (Optional)')}
      </label>
      <textarea
        value={v.versionDescription}
        onChange={(e) => v.setVersionDescription(e.target.value)}
        className="input input-sm w-full"
        rows={2}
        placeholder={translate('componentProps.script.version.versionDescPlaceholder', 'Describe your changes')}
      />
    </div>
    <div className="flex justify-end gap-2">
      <button
        type="button"
        className="btn-secondary btn-sm"
        onClick={() => v.setCreatingVersion(false)}
      >
        {translate('componentProps.common.cancel', 'Cancel')}
      </button>
      <button
        type="button"
        className="btn-primary btn-sm"
        onClick={v.handleCreateVersion}
        disabled={!v.versionName.trim()}
      >
        {translate('componentProps.script.version.saveDraft', 'Save Draft')}
      </button>
    </div>
  </div>
);

const VersionSelect = ({ label, value, onChange, options, translate }) => (
  <div className="flex-1">
    <label className="block text-xs text-gray-700 dark:text-gray-300 mb-1">
      {label}
    </label>
    <select
      className="input input-sm w-full"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">{translate('componentProps.script.version.selectVersion', 'Select Version')}</option>
      {options.map((version) => (
        <option key={version.id} value={version.id}>
          {version.versionNumber}: {version.comment || formatVersionDate(version.createdAt)}
        </option>
      ))}
    </select>
  </div>
);

/** The comparison panel: pick a source and a target version, then show their diff. */
export const VersionCompareForm = ({ state: v, translate }) => {
  const { versions, compareSourceId, compareTargetId, diffViewMode, setDiffViewMode, isLoadingComparison } = v;

  return (
    <div className="p-4 border-b space-y-3" style={{ background: 'var(--apb-surface-sunken)', borderColor: 'var(--apb-border)' }}>
      <div className="flex justify-between items-center">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-700 dark:text-gray-300">
          {translate('componentProps.script.version.compareVersionsTitle', 'Compare Versions')}
        </h4>
        <div className="inline-flex rounded border p-0.5 text-xs" style={{ background: 'var(--apb-surface)', borderColor: 'var(--apb-border)' }}>
          <button
            type="button"
            className={`px-2 py-0.5 rounded-sm ${diffViewMode === 'side-by-side'
              ? 'bg-blue-600 text-white font-medium'
              : 'text-gray-600 dark:text-gray-400'}`}
            onClick={() => setDiffViewMode('side-by-side')}
          >
            {translate('componentProps.script.version.sideBySide', 'Side by Side')}
          </button>
          <button
            type="button"
            className={`px-2 py-0.5 rounded-sm ${diffViewMode === 'unified'
              ? 'bg-blue-600 text-white font-medium'
              : 'text-gray-600 dark:text-gray-400'}`}
            onClick={() => setDiffViewMode('unified')}
          >
            {translate('componentProps.script.version.unified', 'Unified')}
          </button>
        </div>
      </div>

      <div className="flex items-end gap-3">
        <VersionSelect
          label={translate('componentProps.script.version.sourceVersion', 'Source Version')}
          value={compareSourceId}
          onChange={v.setCompareSourceId}
          options={versions.filter((version) => version.id !== compareTargetId)}
          translate={translate}
        />

        <ArrowRight size={16} className="text-gray-400 mb-2 shrink-0" />

        <VersionSelect
          label={translate('componentProps.script.version.targetVersion', 'Target Version')}
          value={compareTargetId}
          onChange={v.setCompareTargetId}
          options={versions.filter((version) => version.id !== compareSourceId)}
          translate={translate}
        />
      </div>

      {isLoadingComparison ? (
        <Loading label={translate('componentProps.script.version.loadingComparison', 'Loading comparison...')} />
      ) : (
        compareSourceId && compareTargetId ? (
          <div>
            <VersionDiffView
              diffViewMode={diffViewMode}
              diffResult={v.diffResult}
              sourceContent={v.sourceContent}
              targetContent={v.targetContent}
              translate={translate}
            />
          </div>
        ) : (
          <div className="text-center py-4 text-xs text-gray-500 dark:text-gray-400">
            {translate('componentProps.script.version.selectBothVersions', 'Select both versions to compare')}
          </div>
        )
      )}

      <div className="flex justify-end gap-2">
        <button
          type="button"
          className="btn-secondary btn-sm"
          onClick={v.closeComparison}
        >
          {translate('componentProps.common.close', 'Close')}
        </button>
        <button
          type="button"
          className="btn-primary btn-sm"
          onClick={v.handleCompareVersions}
          disabled={!compareSourceId || !compareTargetId || isLoadingComparison}
        >
          {translate('componentProps.script.version.compareAction', 'Compare')}
        </button>
      </div>
    </div>
  );
};

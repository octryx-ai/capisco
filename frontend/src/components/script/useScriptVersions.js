import { useState, useEffect } from 'react';
import { createUnifiedDiff } from '../../utils/lineDiff';

/** Version history of one script: loading, draft creation and publishing, activation and comparison. */
export default function useScriptVersions({ scriptId, currentContent, scriptService, onVersionCreate }) {
  const [versions, setVersions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedVersion, setSelectedVersion] = useState(null);
  const [creatingVersion, setCreatingVersion] = useState(false);
  const [versionName, setVersionName] = useState('');
  const [versionDescription, setVersionDescription] = useState('');
  const [draftVersion, setDraftVersion] = useState(null);
  const [activeVersion, setActiveVersion] = useState(null);
  const [comparing, setComparing] = useState(false);
  const [compareSourceId, setCompareSourceId] = useState(null);
  const [compareTargetId, setCompareTargetId] = useState(null);
  const [sourceContent, setSourceContent] = useState('');
  const [targetContent, setTargetContent] = useState('');
  const [diffResult, setDiffResult] = useState(null);
  const [isLoadingComparison, setIsLoadingComparison] = useState(false);
  // 'side-by-side' or 'unified'
  const [diffViewMode, setDiffViewMode] = useState('side-by-side');

  // Loads the versions, then the draft and the active version; a missing draft or active version is fine.
  useEffect(() => {
    const loadVersions = async () => {
      if (!scriptId) return;

      setLoading(true);
      setError(null);

      try {
        const versionsData = await scriptService.getScriptVersions(scriptId);
        setVersions(versionsData);

        try {
          const draft = await scriptService.getDraftVersion(scriptId);
          setDraftVersion(draft);
        } catch (draftErr) {
          console.log('No draft version found', draftErr);
          setDraftVersion(null);
        }

        try {
          const active = await scriptService.getActiveVersion(scriptId);
          setActiveVersion(active);
        } catch (activeErr) {
          console.log('No active version found', activeErr);
          setActiveVersion(null);
        }
      } catch (err) {
        setError(err.message || 'Failed to load version history');
        console.error('Error loading script versions:', err);
      } finally {
        setLoading(false);
      }
    };

    loadVersions();
  }, [scriptId, scriptService]);

  const handleCreateVersion = async () => {
    if (!versionName.trim()) return;

    try {
      const versionData = {
        content: currentContent,
        comment: versionDescription.trim() || versionName.trim()
      };

      const createdVersion = await scriptService.createScriptVersion(scriptId, versionData);

      setDraftVersion(createdVersion);

      setVersionName('');
      setVersionDescription('');
      setCreatingVersion(false);

      if (onVersionCreate) {
        onVersionCreate(createdVersion);
      }
    } catch (err) {
      setError(err.message || 'Failed to create draft version');
      console.error('Error creating draft version:', err);
    }
  };

  const handlePublishDraft = async () => {
    try {
      const publishedVersion = await scriptService.publishDraftVersion(scriptId);

      // The published version replaces any draft entry and goes on top.
      setVersions(prev => {
        const filteredVersions = prev.filter(v => !v.draft);
        return [publishedVersion, ...filteredVersions];
      });

      setDraftVersion(null);
      setError(null);
    } catch (err) {
      setError(err.message || 'Failed to publish draft version');
      console.error('Error publishing draft version:', err);
    }
  };

  const handleSetActiveVersion = async (versionNumber) => {
    try {
      const activatedVersion = await scriptService.setActiveVersion(scriptId, versionNumber);

      setActiveVersion(activatedVersion);

      setVersions(prev => prev.map(v => ({
        ...v,
        active: v.id === activatedVersion.id
      })));

      setError(null);
    } catch (err) {
      setError(err.message || 'Failed to set active version');
      console.error('Error setting active version:', err);
    }
  };

  const handleCompareVersions = async () => {
    if (!compareSourceId || !compareTargetId) return;

    setIsLoadingComparison(true);

    try {
      const sourceVersion = await scriptService.getScriptVersion(scriptId, compareSourceId);
      setSourceContent(sourceVersion.content || '');

      const targetVersion = await scriptService.getScriptVersion(scriptId, compareTargetId);
      setTargetContent(targetVersion.content || '');

      const unifiedDiff = createUnifiedDiff(sourceVersion.content || '', targetVersion.content || '');
      setDiffResult(unifiedDiff);

      setComparing(true);
      setError(null);
    } catch (err) {
      setError(err.message || 'Failed to compare versions');
      console.error('Error comparing versions:', err);
    } finally {
      setIsLoadingComparison(false);
    }
  };

  // Opens the comparison with the two newest versions preselected.
  const startComparing = () => {
    setCompareSourceId(versions[0]?.id);
    setCompareTargetId(versions[1]?.id);
    setComparing(true);
  };

  const closeComparison = () => {
    setComparing(false);
    setDiffResult('');
    setSourceContent('');
    setTargetContent('');
  };

  return {
    versions,
    loading,
    error,
    selectedVersion,
    setSelectedVersion,
    creatingVersion,
    setCreatingVersion,
    versionName,
    setVersionName,
    versionDescription,
    setVersionDescription,
    draftVersion,
    activeVersion,
    comparing,
    compareSourceId,
    setCompareSourceId,
    compareTargetId,
    setCompareTargetId,
    sourceContent,
    targetContent,
    diffResult,
    isLoadingComparison,
    diffViewMode,
    setDiffViewMode,
    handleCreateVersion,
    handlePublishDraft,
    handleSetActiveVersion,
    handleCompareVersions,
    startComparing,
    closeComparison
  };
}

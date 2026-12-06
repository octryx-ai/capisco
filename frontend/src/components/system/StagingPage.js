import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, FileArchive, Plus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useConfirm } from '../../context/ConfirmContext';
import { PageHeader } from '../ui';
import { Notice } from '../ui/SettingsSection';
import { isModuleEntry } from './stagingModules';
import StagingNeedsAttention from './staging/StagingNeedsAttention';
import StagingTargetsSection from './staging/StagingTargetsSection';
import StagingComparison from './staging/StagingComparison';
import StagingExportPreview from './staging/StagingExportPreview';
import StagingTargetDialog, { EMPTY_TARGET } from './staging/StagingTargetDialog';
import ImportWorkspacePanel from '../WorkspaceOwnership/ImportWorkspacePanel';
import useBuildableWorkspaces from '../WorkspaceOwnership/useBuildableWorkspaces';
import { importQuery } from '../WorkspaceOwnership/ownershipGroups';

/**
 * Synchronisation between environments via a repository: develop on test, export, merge with Git's own tools, import.
 * Nothing is imported without a preview, and data sources take their address and credentials per environment.
 */
const StagingPage = () => {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders } = useAuth();
  const confirm = useConfirm();

  const [targets, setTargets] = useState([]);
  const [edited, setEdited] = useState(null);
  const [preview, setPreview] = useState(null);
  const [comparison, setComparison] = useState(null);
  const [onlyChanges, setOnlyChanges] = useState(true);
  // Mirroring is the default, since a sync usually means "take exactly the state of test".
  const [mirrorMode, setMirrorMode] = useState(true);
  const [openValues, setOpenValues] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [openConnections, setOpenConnections] = useState([]);
  const [openModules, setOpenModules] = useState([]);
  const [installedModules, setInstalledModules] = useState([]);
  const visible = (comparison?.items || []).filter(x => !onlyChanges || !['unchanged', 'present'].includes(x.verdict));
  const [loading, setLoadingState] = useState(false);
  const [hint, setHint] = useState(null);
  // A ZIP import, kept so that switching "mirror" can ask for its preview again.
  const [zipFile, setZipFile] = useState(null);
  // An import goes into one workspace (named here or the file's only one); Global conflicts get a decision each.
  const [importWorkspace, setImportWorkspace] = useState('');
  const [decisions, setDecisions] = useState({});
  const builder = useBuildableWorkspaces();
  const zipInput = useRef(null);

  const fetchData = useCallback(async () => {
    const apiHeaders = { ...getApiHeaders() };
    const [z, v, w, m] = await Promise.all([
      fetch(`${getBackendUrl()}/api/staging/targets`, { headers: apiHeaders }),
      fetch(`${getBackendUrl()}/api/staging/preview`, { headers: apiHeaders }),
      fetch(`${getBackendUrl()}/api/staging/needs-attention`, { headers: apiHeaders }),
      fetch(`${getBackendUrl()}/api/modules`, { headers: apiHeaders }).catch(() => null)
    ]);
    if (m && m.ok) setInstalledModules(await m.json());
    if (z.ok) setTargets(await z.json());
    if (v.ok) setPreview(await v.json());
    // After an import this is the actual work: the values this environment
    // still needs - variables without a value AND connections without an
    // address. That is why the form sits on THIS page.
    if (w.ok) {
      const d = await w.json();
      setOpenValues(d.variables || []);
      // The answer lists module entries with the connections as well (older
      // pages read only that list); here they get their own box.
      setOpenConnections((d.connections || []).filter(x => !isModuleEntry(x)));
      setOpenModules(d.modules || (d.connections || []).filter(isModuleEntry));
    }
  }, [getBackendUrl, getApiHeaders]);

  const saveValue = async (name, value) => {
    await fetch(`${getBackendUrl()}/api/environment-variables`, {
      method: 'POST',
      headers: { ...getApiHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, value: value })
    });
    setDrafts(e => ({ ...e, [name]: '' }));
    fetchData();
  };

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const save = async () => {
    const fresh = !edited.id;
    const r = await fetch(`${getBackendUrl()}/api/staging/targets${fresh ? '' : `/${edited.id}`}`, {
      method: fresh ? 'POST' : 'PUT',
      headers: { ...getApiHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify(edited)
    });
    const d = await r.json().catch(() => ({}));
    setHint(r.ok ? t('staging.saved', { defaultValue: 'Target saved' }) : d.error || t('staging.saveFailed', { defaultValue: 'Could not save' }));
    if (r.ok) setEdited(null);
    fetchData();
  };

  const remove = async z => {
    if (
      !(await confirm({
        message: t('staging.deleteConfirm', {
          defaultValue: 'Delete this target? The repository itself is not touched.'
        })
      }))
    )
      return;
    await fetch(`${getBackendUrl()}/api/staging/targets/${z.id}`, { method: 'DELETE', headers: { ...getApiHeaders() } });
    fetchData();
  };

  const exportBundle = async z => {
    if (
      !(await confirm({
        danger: false,
        message: t('staging.pushConfirm', {
          defaultValue: "Write this environment's configuration to the repository and commit?"
        })
      }))
    )
      return;
    setLoadingState(true);
    const r = await fetch(`${getBackendUrl()}/api/staging/targets/${z.id}/push`, {
      method: 'POST',
      headers: { ...getApiHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });
    const d = await r.json().catch(() => ({}));
    setLoadingState(false);
    // A partial failure does not stop the export, but must not be lost
    // either - so it appears in the same message as the success.
    const failedItems =
      (d.failed || []).length > 0 ? ` · ${t('staging.pushFailedKinds', { defaultValue: 'not exported' })}: ${(d.failed || []).join(', ')}` : '';
    setHint(
      r.ok
        ? (d.changed
            ? `${d.files} ${t('staging.filesWritten', { defaultValue: 'files written' })} · ${String(d.commit).slice(0, 8)}`
            : t('staging.noChanges', { defaultValue: 'Nothing to push - already up to date' })) + failedItems
        : d.error || t('staging.pushFailed', { defaultValue: 'Push failed' })
    );
    fetchData();
  };

  const runComparison = async z => {
    setLoadingState(true);
    setComparison(null);
    const r = await fetch(`${getBackendUrl()}/api/staging/targets/${z.id}/diff?mirror=${mirrorMode}`, { headers: { ...getApiHeaders() } });
    const d = await r.json().catch(() => ({}));
    setLoadingState(false);
    if (r.ok) setComparison({ target: z, ...d });
    else setHint(d.error || t('staging.diffFailed', { defaultValue: 'Could not compare' }));
  };

  const exportZip = async () => {
    setLoadingState(true);
    const r = await fetch(`${getBackendUrl()}/api/staging/export`, { headers: { ...getApiHeaders(false) } });
    setLoadingState(false);
    if (!r.ok) {
      setHint(t('staging.zipExportFailed', { defaultValue: 'Export failed' }) + ` (${r.status})`);
      return;
    }
    const name = (/filename="([^"]+)"/.exec(r.headers.get('Content-Disposition') || '') || [])[1] || 'capisco-export.zip';
    const url = URL.createObjectURL(await r.blob());
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    const failed = r.headers.get('X-Staging-Export-Failed') || '';
    setHint(
      `${name}: ${r.headers.get('X-Staging-Export-Files') || '?'} ${t('staging.files', { defaultValue: 'files' })}` +
        (failed ? ` · ${t('staging.pushFailedKinds', { defaultValue: 'not exported' })}: ${failed}` : '')
    );
  };

  const checkZip = async (selectedFile, mirror, workspaceKey = importWorkspace, chosen = decisions) => {
    setLoadingState(true);
    const form = new FormData();
    form.append('file', selectedFile);
    const r = await fetch(`${getBackendUrl()}/api/staging/import/preview?mirror=${mirror}${importQuery(workspaceKey, chosen)}`, {
      method: 'POST',
      headers: { ...getApiHeaders(false) },
      body: form
    });
    const d = await r.json().catch(() => ({}));
    setLoadingState(false);
    if (r.ok) setComparison({ ...d, target: { name: d.fileName || selectedFile.name, zip: selectedFile } });
    else setHint(d.error || t('staging.zipRejected', { defaultValue: 'The ZIP was rejected' }));
  };

  const zipSelected = e => {
    const selectedFile = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!selectedFile) return;
    // A ZIP from another environment only adds and updates unless asked:
    // mirroring it would delete whatever that environment does not have.
    setZipFile(selectedFile);
    setMirrorMode(false);
    setImportWorkspace('');
    setDecisions({});
    checkZip(selectedFile, false, '', {});
  };

  const importBundle = async (z, force = false) => {
    if (!force && !(await confirmAction())) return;
    setLoadingState(true);
    let r;
    if (z.zip) {
      const form = new FormData();
      form.append('file', z.zip);
      r = await fetch(`${getBackendUrl()}/api/staging/import?mirror=${mirrorMode}&publish=${mirrorMode}&force=${force}${importQuery(importWorkspace, decisions)}`, {
        method: 'POST',
        headers: { ...getApiHeaders(false) },
        body: form
      });
    } else {
      r = await fetch(`${getBackendUrl()}/api/staging/targets/${z.id}/pull?mirror=${mirrorMode}&publish=${mirrorMode}&force=${force}`, {
        method: 'POST',
        headers: { ...getApiHeaders() }
      });
    }
    const d = await r.json().catch(() => ({}));
    setLoadingState(false);
    // Work done here since the last pull/import would be overwritten - the
    // server refuses until somebody decides it, with the objects named.
    if (r.status === 409 && d.conflictCount) {
      const list = (d.conflicts || []).slice(0, 12).join('\n');
      if (
        await confirm({
          danger: true,
          title: t('staging.conflictTitle', { defaultValue: 'Local changes would be overwritten' }),
          confirmText: t('staging.conflictForce', { defaultValue: 'Overwrite anyway' }),
          message: `${d.error}\n\n${list}${d.conflictCount > 12 ? `\n… +${d.conflictCount - 12}` : ''}`
        })
      ) {
        importBundle(z, true);
      }
      return;
    }
    setHint(
      r.ok
        ? `${d.created} ${t('staging.created', { defaultValue: 'created' })}, ` +
            `${d.updated} ${t('staging.updated', { defaultValue: 'updated' })}, ` +
            `${d.deleted} ${t('staging.deleted', { defaultValue: 'deleted' })}, ` +
            `${d.unchanged} ${t('staging.unchanged', { defaultValue: 'unchanged' })}` +
            ((d.notes || []).length ? ` - ${d.notes.join('; ')}` : '')
        : d.error || t('staging.pullFailed', { defaultValue: 'Import failed' })
    );
    setComparison(null);
    setZipFile(null);
    fetchData();
  };

  const confirmAction = async () => {
    // Not a delete dialog: this creates and changes. The number of changes is
    // shown with it, so that nobody confirms blindly.
    const number = (comparison?.items || []).filter(x => !['unchanged', 'present'].includes(x.verdict)).length;
    const removed = (comparison?.items || []).filter(x => x.verdict === 'obsolete').length;
    return confirm({
      danger: removed > 0,
      title: t('staging.pullTitle', { defaultValue: 'Import configuration' }),
      confirmText: t('staging.pullConfirmButton', { defaultValue: 'Import' }),
      message: mirrorMode
        ? t('staging.pullConfirmMirror', {
            defaultValue:
              'Make this environment match the repository: {{count}} change(s), of which {{gone}} will be DELETED here. Page layouts and workflows are published immediately.',
            count: number,
            gone: removed
          })
        : t('staging.pullConfirm', {
            defaultValue: 'Apply {{count}} change(s) from the repository? Nothing is deleted, page layouts and workflows arrive as drafts.',
            count: number
          })
    });
  };

  return (
    <div className="cx-form-page">
      <PageHeader
        title={t('staging.title', { defaultValue: 'Staging' })}
        description={t('staging.subtitle', {
          defaultValue: 'Move pages, workflows and settings between environments through a Git repository.'
        })}
        count={targets.length}
      >
        <button
          type="button"
          onClick={exportZip}
          disabled={loading}
          className="cx-btn"
          title={t('staging.zipExportHint', { defaultValue: 'Download exactly what a push would write - for an environment without a writable repository' })}
        >
          <Download size={13} />
          {t('staging.zipExport', { defaultValue: 'Export as ZIP' })}
        </button>
        <button
          type="button"
          onClick={() => zipInput.current && zipInput.current.click()}
          disabled={loading}
          className="cx-btn"
          title={t('staging.zipImportHint', { defaultValue: 'Import an export of another environment - shows what would change first' })}
        >
          <FileArchive size={13} />
          {t('staging.zipImport', { defaultValue: 'Import ZIP' })}
        </button>
        <input ref={zipInput} type="file" accept=".zip,application/zip" className="hidden" onChange={zipSelected} />
        {/* One accent per screen: while a comparison is open, its Import is the action. */}
        <button type="button" onClick={() => setEdited({ ...EMPTY_TARGET })} className={comparison ? 'cx-btn' : 'cx-btn cx-btn--primary'}>
          <Plus size={13} />
          {t('staging.newTarget', { defaultValue: 'New target' })}
        </button>
      </PageHeader>

      {hint && (
        <Notice tone="info" onClose={() => setHint(null)} closeLabel={t('common.close', { defaultValue: 'Close' })}>
          {hint}
        </Notice>
      )}

      <StagingNeedsAttention
        t={t}
        openConnections={openConnections}
        openModules={openModules}
        openValues={openValues}
        installedModules={installedModules}
        drafts={drafts}
        setDrafts={setDrafts}
        onSaveValue={saveValue}
      />

      <StagingTargetsSection
        t={t}
        targets={targets}
        loading={loading}
        mirrorMode={mirrorMode}
        onMirrorChange={value => {
          setMirrorMode(value);
          setComparison(null);
          if (zipFile) checkZip(zipFile, value);
        }}
        onPush={exportBundle}
        onCompare={runComparison}
        onEdit={z => setEdited({ ...z, secret: '' })}
        onDelete={remove}
      />

      {comparison && comparison.target?.zip && (
        <ImportWorkspacePanel
          items={comparison.items || []}
          workspaces={builder.workspaces}
          workspaceKey={importWorkspace}
          onWorkspaceChange={key => {
            setImportWorkspace(key);
            setDecisions({});
            checkZip(comparison.target.zip, mirrorMode, key, {});
          }}
          decisions={decisions}
          onDecision={(path, decision) => {
            const next = { ...decisions, [path]: decision };
            setDecisions(next);
            checkZip(comparison.target.zip, mirrorMode, importWorkspace, next);
          }}
          admin={builder.admin}
        />
      )}

      {comparison && (
        <StagingComparison
          t={t}
          comparison={comparison}
          visible={visible}
          loading={loading}
          onlyChanges={onlyChanges}
          setOnlyChanges={setOnlyChanges}
          onCancel={() => {
            setComparison(null);
            setZipFile(null);
          }}
          onImport={() => importBundle(comparison.target)}
        />
      )}

      {preview && <StagingExportPreview t={t} preview={preview} />}

      {edited && <StagingTargetDialog t={t} edited={edited} setEdited={setEdited} onSave={save} />}
    </div>
  );
};

export default StagingPage;

import React from 'react';
import { Link } from 'react-router-dom';
import {
  Edit, Trash2, Play, Pause, Clock, GitBranch, CheckCircle, XCircle, FileDown
} from 'lucide-react';
import { formatWorkflowDate } from './workflowListModel';

/** One workflow in the management table, with its status, version and row actions. */
const WorkflowListRow = ({ workflow, isExporting, onToggleStatus, onExport, onDelete, translate, owner }) => (
  <tr>
    <td>
      <Link to={`/workflows/${workflow.id}/edit`} className="wf-table__name" title={workflow.name}>
        {workflow.name}
      </Link>
      {owner}
      {workflow.description && (
        <div className="wf-table__desc" title={workflow.description}>{workflow.description}</div>
      )}
    </td>
    <td>
      <code className="wf-meta-code" style={{ maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', cursor: 'default' }}>
        {workflow.entryPoint}
      </code>
    </td>
    <td>
      <div className="flex items-center gap-2 flex-wrap">
        <span className="wf-badge wf-badge--version">v{workflow.version}</span>
        {workflow.draftVersion && (
          <span className="wf-badge wf-badge--draft">
            <Clock size={10} />
            {translate('componentProps.workflow.draftVersion', 'Draft v{version}').replace('{version}', workflow.draftVersion)}
          </span>
        )}
        <span style={{ fontSize: 11, color: 'var(--apb-muted)', fontVariantNumeric: 'tabular-nums' }}>
          {translate('componentProps.workflow.versionCount', '{count} versions').replace('{count}', workflow.versionCount)}
        </span>
      </div>
    </td>
    <td>
      {workflow.active ? (
        <span className="wf-badge wf-badge--active">
          <CheckCircle size={10} />
          {translate('componentProps.workflow.status.active', 'Active')}
        </span>
      ) : (
        <span className="wf-badge">
          <XCircle size={10} />
          {translate('componentProps.workflow.status.inactive', 'Inactive')}
        </span>
      )}
    </td>
    <td style={{ fontSize: 12, color: 'var(--apb-muted)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
      {formatWorkflowDate(workflow.updatedAt)}
    </td>
    <td style={{ textAlign: 'right' }}>
      <div className="wf-table__actions">
        <button
          type="button"
          onClick={() => onToggleStatus(workflow.id, workflow.active)}
          title={workflow.active
            ? translate('componentProps.workflow.action.deactivate', 'Deactivate')
            : translate('componentProps.workflow.action.activate', 'Activate')}
          className="wf-btn wf-btn--icon"
        >
          {workflow.active ? <Pause size={13} /> : <Play size={13} />}
        </button>
        <Link
          to={`/workflows/${workflow.id}/versions`}
          title={translate('componentProps.workflow.action.viewVersions', 'View Versions')}
          className="wf-btn wf-btn--icon"
        >
          <GitBranch size={13} />
        </Link>
        <button
          type="button"
          onClick={() => onExport(workflow)}
          disabled={isExporting}
          title={translate('componentProps.workflow.action.export', 'Export Workflow')}
          className="wf-btn wf-btn--icon"
        >
          <FileDown size={13} className={isExporting ? 'animate-pulse' : ''} />
        </button>
        <Link
          to={`/workflows/${workflow.id}/edit`}
          title={translate('componentProps.workflow.action.edit', 'Edit')}
          className="wf-btn wf-btn--icon"
        >
          <Edit size={13} />
        </Link>
        <button
          type="button"
          onClick={() => onDelete(workflow)}
          title={translate('deletebutton', 'Delete')}
          className="wf-btn wf-btn--icon wf-btn--danger"
        >
          <Trash2 size={13} />
        </button>
      </div>
    </td>
  </tr>
);

export default WorkflowListRow;

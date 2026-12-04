import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import useDynamicTranslation from '../../hooks/useDynamicTranslation';
import { Save, Play, History, Settings, ChevronLeft, Download, Upload, Send, LayoutGrid } from 'lucide-react';

const WorkflowHeader = ({
  workflow,
  isSaving,
  isPublishing,
  onSave,
  onTest,
  onVersionHistoryClick,
  onWorkflowDataChange,
  onPublish,
  onArrange,
  nodeCount = 0,
  edgeCount = 0
}) => {
  const { translate } = useDynamicTranslation('componentWorkflow');
  const [nameEditing, setNameEditing] = useState(false);
  const [workflowName, setWorkflowName] = useState('');
  const [entryPointEditing, setEntryPointEditing] = useState(false);
  const [entryPoint, setEntryPoint] = useState('');

  // Update state when workflow props change
  useEffect(() => {
    if (workflow) {
      setWorkflowName(workflow.name || '');
      setEntryPoint(workflow.entryPoint || 'startEvent');
    }
  }, [workflow]);

  // Handle saving name changes
  const handleNameBlur = () => {
    setNameEditing(false);
    if (workflowName.trim() !== '' && onWorkflowDataChange) {
      onWorkflowDataChange('name', workflowName);
    } else if (workflowName.trim() === '') {
      setWorkflowName(workflow?.name || '');
    }
  };

  // Handle saving entry point changes
  const handleEntryPointBlur = () => {
    setEntryPointEditing(false);
    if (entryPoint.trim() !== '' && onWorkflowDataChange) {
      onWorkflowDataChange('entryPoint', entryPoint);
    } else if (entryPoint.trim() === '') {
      setEntryPoint(workflow?.entryPoint || 'startEvent');
    }
  };

  return (
    <header className="wf-header">
      <div className="wf-header__primary">
        <div className="wf-header__left">
          <Link to="/workflows" className="wf-header__back" title={translate('componentProps.workflow.title', 'Workflow Management')}>
            <ChevronLeft size={16} />
          </Link>

          {nameEditing ? (
            <input
              type="text"
              value={workflowName}
              onChange={e => setWorkflowName(e.target.value)}
              onBlur={handleNameBlur}
              onKeyDown={e => e.key === 'Enter' && handleNameBlur()}
              autoFocus
              className="wf-header__title-input"
            />
          ) : (
            <h1
              className="wf-header__title"
              onClick={() => setNameEditing(true)}
              title={translate('componentProps.workflow.header.name.edit', 'Click to edit workflow name')}
            >
              {workflowName || translate('componentProps.workflow.header.untitled', 'Untitled Workflow')}
            </h1>
          )}

          {workflow?.active && <span className="wf-badge wf-badge--active">{translate('componentProps.workflow.header.active', 'Active')}</span>}

          {workflow?.draftVersion && <span className="wf-badge wf-badge--draft">{translate('componentProps.workflow.header.draft', 'Draft')}</span>}

          {workflow && (
            <span className="wf-badge wf-badge--version">
              v{workflow.version || 0}
              {workflow.draftVersion
                ? ` · ${translate('componentProps.workflow.header.draftVersion', 'Draft v{version}').replace('{version}', workflow.draftVersion)}`
                : ''}
            </span>
          )}
        </div>

        <div className="wf-header__actions">
          <button type="button" onClick={onVersionHistoryClick} className="wf-btn">
            <History size={13} />
            {translate('componentProps.workflow.header.history', 'Version History')}
          </button>

          {onArrange && (
            <button
              type="button"
              onClick={onArrange}
              className="wf-btn"
              title={translate('componentProps.workflow.header.arrange.hint', 'Arrange the nodes along their connections')}
            >
              <LayoutGrid size={13} />
              {translate('componentProps.workflow.header.arrange', 'Arrange')}
            </button>
          )}

          <button type="button" onClick={onTest} className="wf-btn">
            <Play size={13} />
            {translate('componentProps.workflow.header.test', 'Test')}
          </button>

          {workflow?.draftVersion && (
            <button type="button" onClick={onPublish} disabled={isPublishing} className="wf-btn wf-btn--primary">
              <Send size={13} className={isPublishing ? 'animate-pulse' : ''} />
              {isPublishing
                ? translate('componentProps.workflow.header.publishing', 'Publishing...')
                : translate('componentProps.workflow.header.publish', 'Publish')}
            </button>
          )}

          <button type="button" onClick={onSave} disabled={isSaving} className="wf-btn wf-btn--primary">
            <Save size={13} className={isSaving ? 'animate-pulse' : ''} />
            {isSaving ? translate('componentProps.workflow.header.saving', 'Saving...') : translate('componentProps.workflow.header.save', 'Save')}
          </button>
        </div>
      </div>

      <div className="wf-header__meta">
        <div className="wf-meta-field">
          <span className="wf-meta-label">{translate('componentProps.workflow.header.entryPoint', 'Entry Point:')}</span>
          {entryPointEditing ? (
            <input
              type="text"
              value={entryPoint}
              onChange={e => setEntryPoint(e.target.value)}
              onBlur={handleEntryPointBlur}
              onKeyDown={e => e.key === 'Enter' && handleEntryPointBlur()}
              autoFocus
              className="wf-meta-input"
              style={{ width: 140 }}
            />
          ) : (
            <code
              className="wf-meta-code"
              onClick={() => setEntryPointEditing(true)}
              title={translate('componentProps.workflow.header.entryPoint.edit', 'Click to edit entry point')}
            >
              {entryPoint || 'startEvent'}
            </code>
          )}
        </div>

        <div className="wf-meta-field">
          <span className="wf-meta-label">{translate('componentProps.workflow.header.executionKind', 'Run as:')}</span>
          <select
            value={workflow?.executionKind || 'USER'}
            onChange={e => onWorkflowDataChange && onWorkflowDataChange('executionKind', e.target.value)}
            className="wf-meta-select"
            title={translate(
              'componentProps.workflow.header.executionKind.help',
              'User run: sees only the tenants of the signed-in user. System run: processes all tenants (schedule, queue, batch).'
            )}
          >
            <option value="USER">{translate('componentProps.workflow.header.executionKind.user', 'User run')}</option>
            <option value="SYSTEM">{translate('componentProps.workflow.header.executionKind.system', 'System run')}</option>
          </select>
        </div>

        <div className="wf-meta-field">
          <span className="wf-meta-label">{translate('componentProps.workflow.header.stages', 'Stages:')}</span>
          <input
            value={workflow?.stages || ''}
            onChange={e => onWorkflowDataChange && onWorkflowDataChange('stages', e.target.value)}
            className="wf-meta-input"
            style={{ width: 100 }}
            placeholder="non-prod"
            title={translate(
              'componentProps.workflow.header.stages.help',
              'Only on these installations (comma-separated, e.g. non-prod); elsewhere the workflow does not start. Empty = everywhere.'
            )}
          />
        </div>

        <div className="wf-header__stats">
          <span>
            {nodeCount} nodes · {edgeCount} edges
          </span>
          {workflow?.updatedAt && (
            <span>
              {translate('componentProps.workflow.header.updated', 'Updated:')} {new Date(workflow.updatedAt).toLocaleString()}
            </span>
          )}
        </div>
      </div>
    </header>
  );
};

export default WorkflowHeader;

import React, { useState, useEffect, useCallback } from 'react';
import { toast } from 'react-toastify';
import { Plus, RefreshCw, Zap, Settings } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import useDynamicTranslation from '../../hooks/useDynamicTranslation';
import actionButtonService from '../../services/actionButtonService';
import WorkflowService from '../../services/WorkflowService';
import { useConfirm } from '../../context/ConfirmContext';
import { emptyForm, parseTemplate, toEditForm, buildButtonPayload } from './actionButtonsModel';
import ActionButtonCard from './ActionButtonCard';
import ActionButtonResult from './ActionButtonResult';
import ActionButtonExecuteDialog from './ActionButtonExecuteDialog';
import ActionButtonEditDialog from './ActionButtonEditDialog';

/**
 * Action buttons: user-defined buttons that hand the given input to a workflow
 * and run it through the workflow engine. Admins manage the buttons here as well.
 */
const ActionButtons = () => {
  const confirm = useConfirm();
  const { translate } = useDynamicTranslation();
  const { hasRole } = useAuth();
  const isAdmin = hasRole('ADMIN');

  const [buttons, setButtons] = useState([]);
  const [loading, setLoading] = useState(false);
  const [manageMode, setManageMode] = useState(false);

  // Execute dialog state
  const [executing, setExecuting] = useState(null); // the button being executed
  const [executeInput, setExecuteInput] = useState({});
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);

  // Admin edit dialog state
  const [editForm, setEditForm] = useState(null); // null = closed, {...emptyForm} = open
  const [workflows, setWorkflows] = useState([]);

  const loadButtons = useCallback(async () => {
    setLoading(true);
    try {
      const data = manageMode && isAdmin
        ? await actionButtonService.getAll()
        : await actionButtonService.getAvailable();
      setButtons(Array.isArray(data) ? data : []);
    } catch (error) {
      toast.error(translate('componentProps.workflow.actions.error.loading', 'Failed to load action buttons.'));
      setButtons([]);
    } finally {
      setLoading(false);
    }
  }, [manageMode, isAdmin, translate]);

  useEffect(() => {
    loadButtons();
  }, [loadButtons]);

  // Load workflows for the admin dialog (once, lazily)
  const ensureWorkflows = async () => {
    if (workflows.length > 0) return;
    try {
      const getBackendUrl = () => process.env.REACT_APP_BACKEND_URL || 'http://localhost:8081';
      const getApiHeaders = () => ({
        'Authorization': localStorage.getItem('auth_token') || '',
        'Content-Type': 'application/json'
      });
      const service = new WorkflowService(getBackendUrl, getApiHeaders);
      const data = await service.getAllWorkflows();
      setWorkflows(Array.isArray(data) ? data : []);
    } catch (error) {
      toast.error(translate('componentProps.workflow.actions.error.workflows', 'Failed to load workflows.'));
    }
  };

  const startExecute = (button) => {
    const template = parseTemplate(button);
    setExecuteInput(template);
    setResult(null);
    if (Object.keys(template).length === 0 && !button.requiresConfirmation) {
      // No input needed and no confirmation required - run directly
      runButton(button, {});
    } else {
      setExecuting(button);
    }
  };

  const runButton = async (button, input) => {
    setRunning(true);
    setResult(null);
    try {
      const data = await actionButtonService.execute(button.id, input);
      setResult({ button, data });
      setExecuting(null);
      if (data.status === 'paused') {
        toast.info(translate('componentProps.workflow.actions.paused', 'Workflow started and paused (waiting for approval/timer).'));
      } else if (data.success) {
        toast.success(translate('componentProps.workflow.actions.success', 'Workflow executed successfully.'));
      } else {
        toast.error(data.error || translate('componentProps.workflow.actions.failed', 'Workflow execution failed.'));
      }
    } catch (error) {
      const message = error.response?.data?.error
        || translate('componentProps.workflow.actions.failed', 'Workflow execution failed.');
      toast.error(message);
    } finally {
      setRunning(false);
    }
  };

  // ---- Admin: create / edit / delete ----

  const openCreate = async () => {
    await ensureWorkflows();
    setEditForm({ ...emptyForm });
  };

  const openEdit = async (button) => {
    await ensureWorkflows();
    setEditForm(toEditForm(button));
  };

  const saveForm = async () => {
    try {
      const payload = buildButtonPayload(editForm);
      if (payload.inputTemplate) {
        try {
          JSON.parse(payload.inputTemplate);
        } catch (e) {
          toast.error(translate('componentProps.workflow.actions.error.template', 'Input template must be valid JSON.'));
          return;
        }
      }
      if (!payload.name || !payload.label || !payload.workflowId) {
        toast.error(translate('componentProps.workflow.actions.error.required', 'Name, label and workflow are required.'));
        return;
      }
      if (editForm.id) {
        await actionButtonService.update(editForm.id, payload);
        toast.success(translate('componentProps.workflow.actions.updated', 'Action button updated.'));
      } else {
        await actionButtonService.create(payload);
        toast.success(translate('componentProps.workflow.actions.created', 'Action button created.'));
      }
      setEditForm(null);
      loadButtons();
    } catch (error) {
      toast.error(error.response?.data?.error
        || translate('componentProps.workflow.actions.error.save', 'Could not save action button.'));
    }
  };

  const deleteButton = async (button) => {
    if (!await confirm({ message: translate('componentProps.workflow.actions.confirmDelete', 'Delete this action button?') })) {
      return;
    }
    try {
      await actionButtonService.remove(button.id);
      toast.success(translate('componentProps.workflow.actions.deleted', 'Action button deleted.'));
      loadButtons();
    } catch (error) {
      toast.error(translate('componentProps.workflow.actions.error.delete', 'Could not delete action button.'));
    }
  };

  return (
    <div className="p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-2xl font-semibold text-gray-800 dark:text-gray-100">
            {translate('componentProps.workflow.actions.title', 'Action Buttons')}
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {translate('componentProps.workflow.actions.subtitle', 'Trigger workflows with one click.')}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={loadButtons}
            className="btn-secondary btn-sm"
          >
            <RefreshCw size={14} className="mr-1.5" />
            {translate('actions.refresh', 'Refresh')}
          </button>
          {isAdmin && (
            <>
              <button
                onClick={() => setManageMode(!manageMode)}
                className={`flex items-center px-3 py-1.5 text-sm rounded border ${
                  manageMode
                    ? 'bg-blue-600 text-white border-blue-700'
                    : 'border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700'
                }`}
              >
                <Settings size={14} className="mr-1.5" />
                {translate('componentProps.workflow.actions.manage', 'Manage')}
              </button>
              <button
                onClick={openCreate}
                className="btn-primary btn-sm"
              >
                <Plus size={14} className="mr-1.5" />
                {translate('componentProps.workflow.actions.new', 'New button')}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Result panel */}
      <ActionButtonResult result={result} onClose={() => setResult(null)} translate={translate} />

      {/* Buttons grid */}
      {loading ? (
        <div className="text-center py-10 text-gray-500 dark:text-gray-400">{translate('app.loading', 'Loading...')}</div>
      ) : buttons.length === 0 ? (
        <div className="text-center py-12 text-gray-500 dark:text-gray-400 bg-white dark:bg-gray-800 rounded border border-gray-200 dark:border-gray-700 mt-4">
          <Zap size={24} className="mx-auto mb-2 text-gray-400" />
          {translate('componentProps.workflow.actions.empty', 'No action buttons available yet.')}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 mt-4">
          {buttons.map((button) => (
            <ActionButtonCard
              key={button.id}
              button={button}
              manageMode={manageMode}
              isAdmin={isAdmin}
              running={running}
              onRun={startExecute}
              onEdit={openEdit}
              onDelete={deleteButton}
              translate={translate}
            />
          ))}
        </div>
      )}

      {/* Execute dialog */}
      {executing && (
        <ActionButtonExecuteDialog
          executing={executing}
          executeInput={executeInput}
          setExecuteInput={setExecuteInput}
          running={running}
          onClose={() => setExecuting(null)}
          onRun={runButton}
          translate={translate}
        />
      )}

      {/* Admin edit dialog */}
      {editForm && (
        <ActionButtonEditDialog
          editForm={editForm}
          setEditForm={setEditForm}
          workflows={workflows}
          onClose={() => setEditForm(null)}
          onSave={saveForm}
          translate={translate}
        />
      )}
    </div>
  );
};

export default ActionButtons;

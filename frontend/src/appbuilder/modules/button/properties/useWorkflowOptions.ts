import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../../context/AuthContext';
import WorkflowService from '../../../../services/WorkflowService';

export interface WorkflowOption {
  id: string | number;
  name: string;
}

/** The workflows a button can start, loaded once when the panel opens. */
export function useWorkflowOptions() {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders } = useAuth() as any;
  const serviceRef = useRef<WorkflowService | null>(null);
  const [workflows, setWorkflows] = useState<WorkflowOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof getBackendUrl === 'function' && typeof getApiHeaders === 'function') {
      serviceRef.current = new WorkflowService(getBackendUrl, getApiHeaders);
    }
  }, [getBackendUrl, getApiHeaders]);

  useEffect(() => {
    const load = async () => {
      if (!serviceRef.current) return;
      setLoading(true);
      setError(null);
      try {
        const data = await serviceRef.current.getAllWorkflows();
        setWorkflows(Array.isArray(data) ? data.map((workflow: any) => ({ id: workflow.id, name: workflow.name })) : []);
      } catch (failure: any) {
        console.error('Error loading workflows for button properties:', failure);
        setError(failure?.message || t('props.button.workflowLoadFailed', { defaultValue: 'The workflows could not be loaded.' }));
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  return { workflows, loading, error };
}

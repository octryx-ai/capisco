import axios from 'axios';
import type {
  ClassificationReview, DetectionJob, DetectionSource, ElementKind, GlobalAssignment, NavigationEntry, OntologyModel, OntologyOverview,
  OntologyScope, OntologyVersion, SuggestionStatus, VersionChange, WorkflowChoice
} from './ontologyTypes';

/** The ontology editor's calls to /api/ontology/admin; the server checks each against the user's workspaces. */
export const ontologyApi = (backendUrl: string, headers: Record<string, string>) => {
  const base = `${backendUrl}/api/ontology/admin`;
  const ws = (workspace: string) => `${base}/workspaces/${encodeURIComponent(workspace)}`;
  const options = { headers };
  return {
    scopes: async (): Promise<OntologyScope[]> => (await axios.get(`${base}/scopes`, options)).data,
    overview: async (workspace: string): Promise<OntologyOverview> => (await axios.get(ws(workspace), options)).data,
    version: async (workspace: string, n: number): Promise<OntologyVersion> => (await axios.get(`${ws(workspace)}/versions/${n}`, options)).data,
    diff: async (workspace: string, from: number, to: number): Promise<VersionChange[]> =>
      (await axios.get(`${ws(workspace)}/versions/${from}/diff/${to}`, options)).data,
    openDraft: async (workspace: string): Promise<OntologyVersion> => (await axios.post(`${ws(workspace)}/draft`, {}, options)).data,
    saveDraft: async (workspace: string, model: OntologyModel): Promise<OntologyVersion> =>
      (await axios.put(`${ws(workspace)}/draft`, model, options)).data,
    discardDraft: async (workspace: string): Promise<void> => {
      await axios.delete(`${ws(workspace)}/draft`, options);
    },
    decide: async (workspace: string, kind: ElementKind, keys: string[], decision: SuggestionStatus): Promise<OntologyVersion> =>
      (await axios.post(`${ws(workspace)}/draft/decisions`, { kind, keys, decision }, options)).data,
    publish: async (workspace: string): Promise<OntologyVersion> => (await axios.post(`${ws(workspace)}/publish`, {}, options)).data,
    activate: async (workspace: string, n: number): Promise<OntologyVersion> =>
      (await axios.post(`${ws(workspace)}/versions/${n}/activate`, {}, options)).data,
    detect: async (workspace: string, dataSourceId: number): Promise<DetectionJob> =>
      (await axios.post(`${ws(workspace)}/detections`, { dataSourceId }, options)).data,
    latestDetection: async (workspace: string): Promise<DetectionJob | null> =>
      (await axios.get(`${ws(workspace)}/detections/latest`, options)).data || null,
    detection: async (id: string): Promise<DetectionJob> => (await axios.get(`${base}/detections/${id}`, options)).data,
    cancel: async (id: string): Promise<void> => {
      await axios.post(`${base}/detections/${id}/cancel`, {}, options);
    },
    sources: async (workspace: string): Promise<DetectionSource[]> => (await axios.get(`${ws(workspace)}/sources`, options)).data,
    saveSourceSettings: async (id: number, overlapCheck: boolean, sampleSize: number): Promise<void> => {
      await axios.put(`${base}/sources/${id}/settings`, { overlapCheck, sampleSize }, options);
    },
    classification: async (workspace: string, type: string, column: string): Promise<ClassificationReview> =>
      (await axios.get(`${ws(workspace)}/classification/${encodeURIComponent(type)}/${encodeURIComponent(column)}`, options)).data,
    workflows: async (workspace: string): Promise<WorkflowChoice[]> => (await axios.get(`${ws(workspace)}/workflows`, options)).data,
    navigation: async (workspace: string): Promise<NavigationEntry[]> => (await axios.get(`${ws(workspace)}/navigation`, options)).data,
    addNavigation: async (workspace: string): Promise<NavigationEntry[]> =>
      (await axios.post(`${ws(workspace)}/navigation`, {}, options)).data,
    globalAssignment: async (): Promise<GlobalAssignment> => (await axios.get(`${base}/global/assignments`, options)).data,
    assignGlobal: async (workspaceIds: number[]): Promise<GlobalAssignment> =>
      (await axios.put(`${base}/global/assignments`, { workspaceIds }, options)).data
  };
};

export type OntologyApi = ReturnType<typeof ontologyApi>;

/** The server's reasons from a refused call ({"errors": [...]}), or the fallback text. */
export const errorsOf = (error: unknown, fallback: string): string[] => {
  const data = (error as any)?.response?.data;
  const list = data?.errors;
  if (Array.isArray(list) && list.length) return list.map(String);
  if (typeof data?.message === 'string' && data.message) return [data.message];
  return [fallback];
};

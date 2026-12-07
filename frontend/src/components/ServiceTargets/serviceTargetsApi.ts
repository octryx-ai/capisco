import axios from 'axios';

export type ReopenRule = 'KEEP' | 'CONTINUE' | 'RESTART';

export interface TargetDefinition {
  key: string;
  label: string;
  minutes: number;
  warnPercent?: number;
  onReopen?: ReopenRule;
}

export interface PolicyDefinition {
  calendar?: string | null;
  targets: TargetDefinition[];
}

export interface PolicyView {
  id: number;
  name: string;
  version: number;
  active: boolean;
  definition: PolicyDefinition;
  updatedAt?: string;
  updatedBy?: string;
}

export interface VersionView {
  version: number;
  definition: PolicyDefinition;
  note?: string;
  at: string;
  by?: string;
}

export interface ClockView {
  target: string;
  label: string;
  policy: string;
  policyVersion: number;
  state: 'RUNNING' | 'PAUSED' | 'MET';
  breached: boolean;
  warned: boolean;
  startedAt?: string;
  dueAt?: string;
  metAt?: string;
  breachedAt?: string;
  minutes: number;
  remainingMinutes: number;
  calendar?: string;
  pausedReason?: string;
}

export interface ClockEvent {
  target: string;
  kind: string;
  at: string;
  actor?: string;
  detail?: string;
}

/** Policies of a workspace (builders) and the clocks of one object (whoever sees it). */
export const serviceTargetsApi = (backendUrl: string, headers: Record<string, string>) => {
  const policies = `${backendUrl}/api/service-targets/policies`;
  const opts = (workspace: string) => ({ headers, params: { workspace } });
  return {
    list: async (workspace: string): Promise<PolicyView[]> => (await axios.get(policies, opts(workspace))).data,
    save: async (workspace: string, name: string, definition: PolicyDefinition, note: string): Promise<PolicyView> =>
      (await axios.put(`${policies}/${encodeURIComponent(name)}`, { definition, note }, opts(workspace))).data,
    versions: async (workspace: string, name: string): Promise<VersionView[]> =>
      (await axios.get(`${policies}/${encodeURIComponent(name)}/versions`, opts(workspace))).data,
    retire: async (workspace: string, name: string): Promise<void> => {
      await axios.delete(`${policies}/${encodeURIComponent(name)}`, opts(workspace));
    },
    calendars: async (): Promise<{ id: number; name: string; active: boolean }[]> =>
      (await axios.get(`${backendUrl}/api/business-calendars`, { headers })).data,
    clocks: async (workspace: string | null, type: string, id: string): Promise<{ clocks: ClockView[]; history: ClockEvent[] }> =>
      (await axios.get(`${backendUrl}/api/ontology/runtime/objects/${encodeURIComponent(type)}/${encodeURIComponent(id)}/targets`,
        { headers, params: workspace ? { workspace } : {} })).data
  };
};

export type ServiceTargetsApi = ReturnType<typeof serviceTargetsApi>;

/** Working minutes as "1 h 30 min", "2 d 4 h" counts 24-hour days only for very long targets. */
export const duration = (minutes: number): string => {
  const m = Math.abs(Math.round(minutes));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h} h ${rest} min` : `${h} h`;
};

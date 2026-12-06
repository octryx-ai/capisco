import * as Lucide from 'lucide-react';
import { WORKSPACE_COLORS } from '../../hooks/useWorkspaces';

/** What Administration > Workspaces edits: the stored workspace, the draft of the form and its starting values. */
export interface StoredWorkspace {
  id: number;
  key: string;
  name: string;
  description?: string | null;
  icon: string;
  color: string;
  sortOrder: number;
  builtIn: boolean;
  applicationIds: number[];
  /** Page or route the workspace opens at; empty = the start page. */
  startPath?: string | null;
  /** User names who build in this workspace; owners manage them in the workspace settings. */
  builders?: string[];
  /** User names who own this workspace. */
  owners?: string[];
}
export interface Application {
  id: number;
  name: string;
  active?: boolean;
  type?: string;
}
export type Draft = Omit<StoredWorkspace, 'id' | 'builtIn'> & { id?: number; builtIn?: boolean };

/** A starting set that fits the work Capisco is used for; search reaches every Lucide icon. */
export const SUGGESTED_ICONS = [
  'ShieldAlert',
  'Scale',
  'Cpu',
  'Settings',
  'Factory',
  'Building2',
  'Search',
  'Briefcase',
  'Users',
  'FileText',
  'ChartColumn',
  'Globe',
  'Database',
  'GitBranch',
  'Bell',
  'Lock',
  'Server',
  'Workflow',
  'Radar',
  'Fingerprint',
  'ClipboardList',
  'Gavel',
  'FlaskConical',
  'LayoutGrid'
];

export const ALL_ICONS = Object.keys(Lucide).filter(name => /^[A-Z][A-Za-z0-9]*$/.test(name) && !name.endsWith('Icon') && !name.startsWith('Lucide'));

export const slug = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);

export const emptyDraft = (): Draft => ({ key: '', name: '', description: '', icon: 'LayoutGrid', color: WORKSPACE_COLORS[0], sortOrder: 50, applicationIds: [] });

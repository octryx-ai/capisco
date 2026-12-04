import { Container, ContainerComponent } from '../types';
import { getComponentModule } from '../modules/registry';

export type BlueprintIconKey =
  | 'kpi'
  | 'table'
  | 'master-detail'
  | 'form'
  | 'columns-3'
  | 'columns-2'
  | 'full-width';

export interface SectionBlueprint {
  id: string;
  translationId?: string;
  name: string;
  description: string;
  category: 'Starter' | 'Layout';
  icon: BlueprintIconKey;
  build: () => Container;
}

export interface PageBlueprint {
  id: string;
  name: string;
  description: string;
  badge: string;
  icon: BlueprintIconKey;
  build: () => Container[];
}

const uid = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

/**
 * Instantiates any registered widget module with clean default properties
 * so click-to-insert, quick-insert (`/`), and blueprints behave identically
 * to drag-and-drop from the palette.
 */
/**
 * Display name and description of a template in the user's language (blueprint.<id>.name / .description), with the
 * template's English text as fallback. Texts inside a template become page content and stay English source text.
 */
export const blueprintText = (
  t: (key: string, options: { defaultValue: string }) => string,
  blueprint: { id: string; translationId?: string; name: string; description: string },
  part: 'name' | 'description'
): string => t(`blueprint.${blueprint.translationId ?? blueprint.id}.${part}`, { defaultValue: blueprint[part] });

/** Category badge (Starter / Layout) in the user's language. */
export const blueprintCategory = (
  t: (key: string, options: { defaultValue: string }) => string,
  category: string
): string => (category === 'Layout'
  ? t('blueprint.categoryLayout', { defaultValue: 'Layout' })
  : t('blueprint.categoryStarter', { defaultValue: 'Starter' }));

export const createComponentInstance = (
  type: string,
  options?: { column?: number; overrides?: Record<string, any> }
): ContainerComponent => {
  const mod = getComponentModule(type);
  const modDefaults = (mod?.createNew ? mod.createNew() : {}) as Partial<ContainerComponent>;
  const properties = {
    ...(modDefaults.properties ? JSON.parse(JSON.stringify(modDefaults.properties)) : {}),
    ...(options?.overrides || {})
  };
  return {
    content: '',
    resizable: true,
    width: '100%',
    height: 'auto',
    ...modDefaults,
    id: uid(type || 'widget'),
    type,
    column: options?.column ?? modDefaults.column ?? 0,
    columnSpan: modDefaults.columnSpan ?? 1,
    properties,
    gridX: modDefaults.gridX ?? 0,
    gridY: modDefaults.gridY ?? 0,
    gridWidth: modDefaults.gridWidth ?? 320,
    gridHeight: modDefaults.gridHeight ?? 180
  };
};

export const SECTION_BLUEPRINTS: SectionBlueprint[] = [
  {
    id: 'kpi-strip',
    name: 'KPI Metric Strip',
    description: 'Three KPI tiles with figure, trend and icon',
    category: 'Starter',
    icon: 'kpi',
    build: () => ({
      id: uid('container'),
      type: 'container',
      layout: 'columns',
      layoutType: 'columns',
      disclosureTitle: 'KPI Summary',
      columnCount: 3,
      columnWidths: '1,1,1',
      minColumnWidth: 200,
      columnGap: 12,
      components: [
        createComponentInstance('stat', {
          column: 0,
          overrides: { label: 'Open tickets', value: '–', unit: '', trend: '', invertTrendColor: 'true', icon: 'Inbox' }
        }),
        createComponentInstance('stat', {
          column: 1,
          overrides: { label: 'Average handling time', value: '–', unit: 'min', trend: '', invertTrendColor: 'true', icon: 'Clock' }
        }),
        createComponentInstance('stat', {
          column: 2,
          overrides: { label: 'Resolved this week', value: '–', unit: '', trend: '', invertTrendColor: 'false', icon: 'TrendingUp' }
        })
      ]
    })
  },
  {
    id: 'filter-table',
    name: 'Filter Bar + AG Grid',
    description: 'Operational filter controls stacked above a full-width data grid',
    category: 'Starter',
    icon: 'table',
    build: () => ({
      id: uid('container'),
      type: 'container',
      layout: 'full-width',
      layoutType: 'full-width',
      disclosureTitle: 'Records & Filters',
      components: [
        createComponentInstance('filterbar', {
          column: 0,
          overrides: {
            title: 'Filters',
            filters: JSON.stringify([
              { name: 'status', label: 'Status', type: 'select', options: ['OPEN', 'IN_PROGRESS', 'DONE'] },
              { name: 'search', label: 'Search', type: 'text' },
              { name: 'since', label: 'Since Date', type: 'date' }
            ])
          }
        }),
        {
          ...createComponentInstance('aggrid', {
            column: 0,
            overrides: { title: 'Operational Queue', height: 420 }
          }),
          content: 'Operational Queue'
        }
      ]
    })
  },
  {
    id: 'master-detail',
    name: 'Master-Detail Split (2:1)',
    description: 'Primary table on the left paired with a contextual detail rail',
    category: 'Starter',
    icon: 'master-detail',
    build: () => ({
      id: uid('container'),
      type: 'container',
      layout: 'columns',
      layoutType: 'columns',
      disclosureTitle: 'Master-Detail Workspace',
      columnCount: 2,
      columnWidths: '2,1',
      minColumnWidth: 240,
      columnGap: 12,
      components: [
        createComponentInstance('aggrid', {
          column: 0,
          overrides: { title: 'Entity Queue', height: 420 }
        }),
        createComponentInstance('card', {
          column: 1,
          overrides: {
            title: 'Selected Record Context',
            subtitle: 'Bind via {{selection}} or {{params}}',
            body: 'Select a row in the table to inspect details and trigger actions.'
          }
        })
      ]
    })
  },
  {
    id: 'form-context',
    name: 'Form + Context Rail (2:1)',
    description: 'Structured input form paired with live guidance or approval summary',
    category: 'Starter',
    icon: 'form',
    build: () => ({
      id: uid('container'),
      type: 'container',
      layout: 'columns',
      layoutType: 'columns',
      disclosureTitle: 'Data Entry',
      columnCount: 2,
      columnWidths: '2,1',
      minColumnWidth: 240,
      columnGap: 12,
      components: [
        createComponentInstance('form', {
          column: 0,
          overrides: { title: 'Review Form' }
        }),
        createComponentInstance('card', {
          column: 1,
          overrides: {
            title: 'Policy & Audit Notes',
            subtitle: 'Validation checklist',
            body: 'Document rationale before escalating or approving this record.'
          }
        })
      ]
    })
  },
  {
    id: 'cols-3',
    translationId: 'equalWidthResponsiveColumns',
    name: '3-Column Section',
    description: 'Empty 3-column responsive grid (min 200px per column)',
    category: 'Layout',
    icon: 'columns-3',
    build: () => ({
      id: uid('container'),
      type: 'container',
      layout: 'columns',
      layoutType: 'columns',
      disclosureTitle: '3-Column Section',
      columnCount: 3,
      columnWidths: '1,1,1',
      minColumnWidth: 200,
      columnGap: 12,
      components: []
    })
  },
  {
    id: 'cols-2',
    translationId: 'equalWidthColumnSplit',
    name: '2-Column Split',
    description: 'Empty 2-column 50 / 50 layout',
    category: 'Layout',
    icon: 'columns-2',
    build: () => ({
      id: uid('container'),
      type: 'container',
      layout: 'columns',
      layoutType: 'columns',
      disclosureTitle: '2-Column Section',
      columnCount: 2,
      columnWidths: '1,1',
      minColumnWidth: 240,
      columnGap: 12,
      components: []
    })
  },
  {
    id: 'full-width',
    name: 'Full-Width Section',
    description: 'Stacked full-width container for tables, headers or toolbars',
    category: 'Layout',
    icon: 'full-width',
    build: () => ({
      id: uid('container'),
      type: 'container',
      layout: 'full-width',
      layoutType: 'full-width',
      disclosureTitle: 'Full-Width Section',
      components: []
    })
  }
];

export const PAGE_BLUEPRINTS: PageBlueprint[] = [
  {
    id: 'ops-dashboard',
    name: 'Operational Dashboard',
    description: '3 KPI metric cards above a filterable AG Grid queue — ready to bind to your datasets.',
    badge: 'KPI + Grid',
    icon: 'kpi',
    build: () => [
      SECTION_BLUEPRINTS.find((b) => b.id === 'kpi-strip')!.build(),
      SECTION_BLUEPRINTS.find((b) => b.id === 'filter-table')!.build()
    ]
  },
  {
    id: 'ticket-triage',
    name: 'Support Ticket Triage',
    description: 'KPI strip on top plus a 2:1 Master-Detail split for working through a ticket queue.',
    badge: 'Master-Detail',
    icon: 'master-detail',
    build: () => [
      SECTION_BLUEPRINTS.find((b) => b.id === 'kpi-strip')!.build(),
      SECTION_BLUEPRINTS.find((b) => b.id === 'master-detail')!.build()
    ]
  },
  {
    id: 'data-entry',
    name: 'Data Entry & Review',
    description: 'Structured 2:1 form layout with contextual policy/audit rail.',
    badge: 'Form + Rail',
    icon: 'form',
    build: () => [
      SECTION_BLUEPRINTS.find((b) => b.id === 'form-context')!.build()
    ]
  },
  {
    id: 'blank-section',
    name: 'Blank 3-Column Section',
    description: 'Start clean with an empty 3-column grid and drag or click widgets in.',
    badge: 'Blank',
    icon: 'columns-3',
    build: () => [
      SECTION_BLUEPRINTS.find((b) => b.id === 'cols-3')!.build()
    ]
  }
];

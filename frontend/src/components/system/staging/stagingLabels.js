/** Verdict, object kind and notice arrive from the server as keys; these maps give them their default text. */
export const VERDICTS = {
  new: { text: 'New', toneStyle: 'cx-badge cx-badge--ok' },
  changed: { text: 'Changed', toneStyle: 'cx-badge cx-badge--warn' },
  unchanged: { text: 'Unchanged', toneStyle: 'cx-badge' },
  present: { text: 'Already there', toneStyle: 'cx-badge' },
  missing: { text: 'Missing here', toneStyle: 'cx-badge cx-badge--danger' },
  unreadable: { text: 'Unreadable', toneStyle: 'cx-badge cx-badge--danger' },
  obsolete: { text: 'Removed on source', toneStyle: 'cx-badge cx-badge--danger' },
  // Neither an error nor a change: the repository carries something this environment deliberately does not take.
  unknown: { text: 'Not imported', toneStyle: 'cx-badge' }
};

export const KINDS = {
  applications: 'Application', pages: 'Page', 'pages/layout': 'Page layout',
  workflows: 'Workflow', 'workflows/graph': 'Workflow graph', menu: 'Menu item',
  'mapping-lists': 'Mapping list', calendars: 'Calendar', dialogs: 'Dialog',
  datasets: 'Dataset', queries: 'Query', 'custom-widgets': 'Custom component',
  'action-buttons': 'Action button', datasources: 'Datasource',
  'service-connections': 'Service connection', environment: 'Environment value',
  scripts: 'Script',
  tenants: 'Tenant', roles: 'Role', groups: 'Group',
  'schema-models': 'Schema model'
};

export const HINTS = {
  draft: 'Arrives as a draft - nothing is published',
  willPublish: 'Will be published right away',
  draftWithPage: 'Page is created first, layout arrives as a draft',
  draftWithWorkflow: 'Workflow is created first, graph arrives as a draft',
  willCreate: 'Will be created',
  describesOnly: 'Changes the description only - no schema is touched here',
  enterManually: 'Enter address and credentials here by hand',
  keepConnection: 'Address and credentials stay untouched',
  willCreateNeedsValues: 'Will be created - address and credentials are needed here',
  settingsChanged: 'Settings change - address and credentials stay untouched',
  needsValue: 'A value is needed in this environment',
  tenant: 'Tenant {{value}}',
  onlyHere: 'Only here - would be deleted',
  moduleNotInstalled: 'This module is not installed here',
  unchanged: 'Identical',
  unreadable: '{{value}}'
};

export const verdictLabel = (t, verdict) =>
  t(`staging.verdict.${verdict}`, { defaultValue: (VERDICTS[verdict] || {}).text || verdict });

export const kindLabel = (t, kind) => t(`staging.kind.${kind}`, { defaultValue: KINDS[kind] || kind });

export const verdictTone = (verdict) => (VERDICTS[verdict] || {}).toneStyle || 'cx-badge';

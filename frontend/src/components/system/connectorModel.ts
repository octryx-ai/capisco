import type { TFunc } from '../../utils/translateFunction';
/** Connector administration model: the form drafts, their conversion to and from server JSON, and error texts. */
export type Kind = 'READ' | 'WRITE';
/** A parameter row; type is integer, number or boolean ('' = text), extra keeps other declared keys (options, maxLength ...). */
export type ParamRow = { name: string; required: boolean; pattern: string; label: string; type?: string; extra?: Record<string, unknown> };
export type ColumnRow = { name: string; pointer: string; type: string; label: string };
export type Pair = { name: string; value: string };
export type OperationDraft = {
  id: string;
  kind: Kind;
  label: string;
  method: string;
  path: string;
  query: Pair[];
  headers: Pair[];
  params: ParamRow[];
  /** "name=type" lines as typed; applied to the parameters when saving. */
  paramTypes: string;
  rows: string;
  responseChecks: string;
  columns: ColumnRow[];
  body: string;
  result: Pair[];
};
export type Definition = {
  targetRef: string;
  uuid: string;
  connector: string;
  label: string;
  serviceConnection: string;
  operations: Record<string, unknown>[];
  readRoles: string[];
  writeRoles: string[];
  active: boolean;
  revision: number;
  updatedBy: string;
  updatedAt: string;
};
export type Draft = {
  targetRef: string;
  connector: string;
  label: string;
  serviceConnection: string;
  readRoles: string;
  writeRoles: string;
  active: boolean;
  revision: number;
  operations: OperationDraft[];
  /** Connector types with operations of their own: the ids switched on. */
  enabled: string[];
};
export type TargetView = {
  targetRef: string;
  connector: string;
  label: string;
  problem: string | null;
  source: 'DEPLOYMENT' | 'PLATFORM';
  serviceConnection: string | null;
  active: boolean;
};
export type Policy = {
  allowExternal: boolean;
  allowHttpExternal: boolean;
  allowedHosts: string[];
  deniedHosts: string[];
  internalHosts: string[];
  loopbackHosts?: string[];
};
export type FixedOperation = { id: string; kind: Kind; label: string };
export type ConnectorType = { id: string; label: string; authModes: string[]; fixedOperations: FixedOperation[] };
export type Catalogue = {
  connectors?: ConnectorType[];
  targets: TargetView[];
  operations: { id: string; targetRef: string; kind: Kind; label: string; params: { name: string; required: boolean; label: string }[] }[];
  policy: Policy | null;
};
export type Proposal = {
  id: string;
  kind: Kind;
  method: string;
  path: string;
  summary: string;
  importable: boolean;
  operation: Record<string, unknown>;
  warnings: string[];
};
export type ImportPreview = { title: string; version: string; basePath: string; operations: Proposal[]; warnings: string[] };
export type ServiceConnection = { id: number; name: string; baseUrl: string; authMode: string; active: boolean };
export type TestResult = { operation: string; columns: string[]; rows: Record<string, unknown>[]; hasMore: boolean };


/** Error codes of the connector administration (backend) -> text; the code is the translation key. */
export const MESSAGES: Record<string, (t: TFunc) => string> = {
  'connectorAdmin.policyDenied': t =>
    t('connectorAdmin.policyDenied', { defaultValue: "The service connection's address is not allowed by this installation's policy." }),
  'connectorAdmin.serviceConnectionMissing': t =>
    t('connectorAdmin.serviceConnectionMissing', { defaultValue: 'The selected service connection does not exist.' }),
  'connectorAdmin.invalidRef': t =>
    t('connectorAdmin.invalidRef', { defaultValue: 'Name: lowercase letters, digits and dashes, starting with a letter (not "rest").' }),
  'connectorAdmin.refTaken': t => t('connectorAdmin.refTaken', { defaultValue: 'This name is already used.' }),
  'connectorAdmin.revisionConflict': t =>
    t('connectorAdmin.revisionConflict', { defaultValue: 'Someone else changed this connector meanwhile. Please reload.' }),
  'connectorAdmin.invalidOperations': t => t('connectorAdmin.invalidOperations', { defaultValue: 'An operation is invalid:' }),
  'connectorAdmin.invalidResponseChecks': t =>
    t('connectorAdmin.invalidResponseChecks', {
      defaultValue:
        'Response checks: enter a JSON object with JSON pointers (empty or starting with /) and text, numbers, true/false or null as expected values.'
    }),
  'connectorAdmin.invalidRoles': t => t('connectorAdmin.invalidRoles', { defaultValue: 'Roles: capitals, digits and _ (e.g. USER, EDITOR).' }),
  'connectorAdmin.authModeUnsupported': t =>
    t('connectorAdmin.authModeUnsupported', { defaultValue: 'This connector type does not support the service connection’s login.' }),
  'connectorAdmin.denied': t => t('connectorAdmin.denied', { defaultValue: 'Not allowed.' }),
  'connectorAdmin.openapiEmpty': t => t('connectorAdmin.openapiEmpty', { defaultValue: 'No OpenAPI document given.' }),
  'connectorAdmin.openapiTooLarge': t => t('connectorAdmin.openapiTooLarge', { defaultValue: 'The document is larger than 1 MiB.' }),
  'connectorAdmin.openapiInvalid': t => t('connectorAdmin.openapiInvalid', { defaultValue: 'The document is neither valid JSON nor YAML.' }),
  'connectorAdmin.openapiUnsupported': t => t('connectorAdmin.openapiUnsupported', { defaultValue: 'Only OpenAPI 3 is supported (not Swagger 2).' }),
  'connectorAdmin.invalidPath': t => t('connectorAdmin.invalidPath', { defaultValue: 'The path must start with / and stay below the service address.' }),
  'connectorAdmin.upstreamStatus': t => t('connectorAdmin.upstreamStatus', { defaultValue: 'The service did not deliver the document.' })
};

export const MAX_SPEC_BYTES = 1_048_576;

export const blankOperation = (): OperationDraft => ({
  id: '',
  kind: 'READ',
  label: '',
  method: 'GET',
  path: '/',
  query: [],
  headers: [],
  params: [],
  paramTypes: '',
  rows: '',
  responseChecks: '',
  columns: [{ name: '', pointer: '', type: 'string', label: '' }],
  body: '',
  result: []
});

export const fresh = (): Draft => ({
  targetRef: '',
  connector: 'rest',
  label: '',
  serviceConnection: '',
  readRoles: '',
  writeRoles: '',
  active: true,
  revision: 0,
  operations: [blankOperation()],
  enabled: []
});

/** Adds imported proposals to the form; ids already present are skipped (returned for the notice). */
export const mergeImported = (current: OperationDraft[], imported: Record<string, unknown>[]): { operations: OperationDraft[]; skipped: string[] } => {
  const kept = current.filter(o => o.id.trim() || o.path.trim() !== '/');
  const taken = new Set(kept.map(o => o.id.trim()));
  const skipped: string[] = [];
  const added = imported.map(toDraftOperation).filter(o => {
    if (taken.has(o.id)) {
      skipped.push(o.id);
      return false;
    }
    taken.add(o.id);
    return true;
  });
  return { operations: [...kept, ...added], skipped };
};

export const text = (v: unknown) => (v === undefined || v === null ? '' : String(v));

/** Server JSON (REST schema) -> form rows. */
export const toDraftOperation = (o: Record<string, unknown>): OperationDraft => withTypeText({
  id: text(o.id),
  kind: o.kind === 'WRITE' ? 'WRITE' : 'READ',
  label: text(o.label),
  method: text(o.method) || (o.kind === 'WRITE' ? 'POST' : 'GET'),
  path: text(o.path) || '/',
  query: Object.entries((o.query as Record<string, unknown>) || {}).map(([name, value]) => ({ name, value: text(value) })),
  headers: Object.entries((o.headers as Record<string, unknown>) || {}).map(([name, value]) => ({ name, value: text(value) })),
  params: ((o.params as Record<string, unknown>[]) || []).map(({ name, required, pattern, label, type, ...extra }) => ({
    name: text(name),
    required: required === true,
    pattern: text(pattern),
    label: text(label),
    type: text(type),
    extra
  })),
  rows: text(o.rows),
  responseChecks: o.responseChecks === undefined ? '' : JSON.stringify(o.responseChecks, null, 2),
  columns: ((o.columns as Record<string, unknown>[]) || []).map(c => ({
    name: text(c.name),
    pointer: text(c.pointer),
    type: text(c.type) || 'string',
    label: text(c.label)
  })),
  body: o.body === undefined || o.body === null ? '' : JSON.stringify(o.body, null, 2),
  result: Object.entries((o.result as Record<string, unknown>) || {}).map(([name, value]) => ({ name, value: text(value) }))
});

const withTypeText = (o: Omit<OperationDraft, 'paramTypes'>): OperationDraft => ({ ...o, paramTypes: paramTypeLines(o.params) });

export const parseResponseChecks = (value: string): Record<string, unknown> => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new Error('connectorAdmin.invalidResponseChecks');
  }
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    Array.isArray(parsed) ||
    Object.entries(parsed).some(
      ([pointer, expected]) =>
        (pointer !== '' && !pointer.startsWith('/')) ||
        (expected !== null && typeof expected !== 'string' && typeof expected !== 'boolean' && !(typeof expected === 'number' && Number.isFinite(expected)))
    )
  ) {
    throw new Error('connectorAdmin.invalidResponseChecks');
  }
  return parsed as Record<string, unknown>;
};

export const editorError = (error: unknown, t: TFunc): string => {
  const message = (error as Error).message;
  return (
    MESSAGES[message]?.(t) ||
    (error instanceof SyntaxError ? t('serviceIntegrations.invalidJson', { defaultValue: 'Invalid JSON: {{message}}', message }) : message)
  );
};

/** Form rows -> server JSON; empty optional fields are left out. Throws on invalid JSON/configuration. */
export const toServerOperation = (o: OperationDraft): Record<string, unknown> => {
  const out: Record<string, unknown> = { id: o.id.trim(), kind: o.kind, method: o.method, path: o.path.trim() };
  if (o.label.trim()) out.label = o.label.trim();
  const query = o.query.filter(q => q.name.trim());
  if (query.length) out.query = Object.fromEntries(query.map(q => [q.name.trim(), q.value]));
  const headers = (o.headers || []).filter(h => h.name.trim());
  if (headers.length) out.headers = Object.fromEntries(headers.map(h => [h.name.trim(), h.value]));
  const params = withParamTypes(o.params, o.paramTypes || '').filter(p => p.name.trim());
  if (params.length)
    out.params = params.map(p => ({
      ...(p.extra || {}),
      name: p.name.trim(),
      required: p.required,
      ...(p.pattern.trim() ? { pattern: p.pattern.trim() } : {}),
      ...(p.label.trim() ? { label: p.label.trim() } : {}),
      ...(p.type && p.type !== 'string' && p.type !== 'text' ? { type: p.type } : {})
    }));
  if (o.kind === 'READ') {
    if (o.rows.trim()) out.rows = o.rows.trim();
    if (o.responseChecks.trim()) out.responseChecks = parseResponseChecks(o.responseChecks);
    out.columns = o.columns
      .filter(c => c.name.trim())
      .map(c => ({
        name: c.name.trim(),
        type: c.type,
        ...(c.pointer.trim() ? { pointer: c.pointer.trim() } : {}),
        ...(c.label.trim() ? { label: c.label.trim() } : {})
      }));
  } else {
    if (o.body.trim()) out.body = JSON.parse(o.body);
    const result = o.result.filter(r => r.name.trim());
    if (result.length) out.result = Object.fromEntries(result.map(r => [r.name.trim(), r.value.trim()]));
  }
  return out;
};

/** "name=value" lines as pairs; a line without "=" is a name with an empty value. */
export const pairsOf = (value: string): Pair[] =>
  value.split('\n').map(line => {
    const i = line.indexOf('=');
    return i < 0 ? { name: line, value: '' } : { name: line.slice(0, i), value: line.slice(i + 1) };
  });

export const pairLines = (pairs: Pair[]) => pairs.map(p => `${p.name}=${p.value}`).join('\n');

/** "name=type" lines onto the parameters (integer, number or boolean; no line is text); the server checks the type. */
export const withParamTypes = (params: ParamRow[], value: string): ParamRow[] => {
  const types = new Map(pairsOf(value).map(p => [p.name.trim(), p.value.trim().toLowerCase()]));
  return params.map(p => ({ ...p, type: types.get(p.name.trim()) || '' }));
};

export const paramTypeLines = (params: ParamRow[]) =>
  params.filter(p => p.type && p.type !== 'string').map(p => `${p.name}=${p.type}`).join('\n');

export const roles = (value: string) =>
  value
    .split(',')
    .map(r => r.trim())
    .filter(Boolean);

/** An i18n key: dotted, no spaces (the same rule the server applies). */
export const LABEL_KEY = /^[a-z][A-Za-z0-9_-]*(\.[A-Za-z0-9_-]+)+$/;

/** A label that is English text or an i18n key, in the reader's language; text and unknown keys as written. */
export const labelText = (t: TFunc, value: string): string => (value && LABEL_KEY.test(value) ? t(value, { defaultValue: value }) : value);

/* What the object runtime answers (ai.octryx.capisco.ontology.runtime.ObjectViewModel). */

export type PropertyKind = 'TIME' | 'AMOUNT' | 'STATUS' | 'COUNTRY' | 'TEXT' | 'KEY';

export interface TypeInfo {
  key: string;
  name: string;
  plural: string;
  icon: string;
  page?: string | null;
  /** The super type in the is-a hierarchy. */
  parent?: string | null;
  abstractType?: boolean;
}

export interface ConceptStep {
  code: string;
  label: string;
}

/** The concept a classified value names, with its broader concepts, root first. */
export interface ConceptPath {
  taxonomy: string;
  taxonomyName: string;
  property: string;
  path: ConceptStep[];
}

export interface PropertyValue {
  column: string;
  label: string;
  kind: PropertyKind;
  value: unknown;
  concept?: ConceptPath | null;
}

export interface ObjectRef {
  type: string;
  id: string;
  title: string | null;
  properties: PropertyValue[];
}

export interface SearchHit {
  type: TypeInfo;
  id: string;
  title: string | null;
  properties: PropertyValue[];
}

export interface RelatedColumn {
  column: string;
  label: string;
  kind: PropertyKind;
}

export interface RelatedObjects {
  relation: string;
  name: string;
  direction: 'forward' | 'backward';
  type: TypeInfo;
  items: ObjectRef[];
  more: boolean;
  unavailable: boolean;
  total: number;
  columns: RelatedColumn[];
}

export interface TimelineEntry {
  event: string;
  name: string;
  time: unknown;
  title: unknown;
}

export interface ActionInfo {
  key: string;
  label: string;
  icon?: string | null;
}

export interface ObjectView {
  type: TypeInfo;
  lineage: TypeInfo[];
  id: string;
  title: string | null;
  properties: PropertyValue[];
  concepts: ConceptPath[];
  relations: RelatedObjects[];
  timeline: TimelineEntry[];
  actions: ActionInfo[];
}

export interface ObjectLinkTarget {
  type: string;
  page?: string | null;
}

export interface FacetNode {
  code: string;
  label: string;
  parent?: string | null;
  count: number;
  total: number;
}

export interface Facet {
  taxonomy: string;
  name: string;
  nodes: FacetNode[];
  unmapped: number;
}

export interface TaxonomyInfo {
  key: string;
  name: string;
  description?: string | null;
  concepts: number;
  types: string[];
}

/** The signed-in user's explorer around one object: relation steps replayed on reload, and card positions. */
export interface ExplorerStep {
  from: string;
  relation: string;
  direction: string;
}

export interface ExplorerLayout {
  limit: number;
  steps: ExplorerStep[];
  positions: Record<string, { x: number; y: number }>;
}

export type FieldKind = 'TEXT' | 'NUMBER' | 'DATE' | 'FLAG' | 'CHOICE' | 'OBJECT' | 'USER';

export interface FieldInfo {
  key: string;
  label: string;
  kind: FieldKind;
  targetType?: string;
  required: boolean;
  help?: string;
  options?: { value: string; label: string }[];
  editable: boolean;
}

/** A record field with its stored value and what to show: a choice's label, the title of the object it points at. */
export interface FieldValue {
  field: FieldInfo;
  value?: string | null;
  display?: string | null;
}

export interface ObjectFieldsView {
  type: string;
  id: string;
  fields: FieldValue[];
  workflow?: string;
}

export interface FieldHistoryEntry {
  field: string;
  label: string;
  kind?: FieldKind;
  before?: string | null;
  after?: string | null;
  by?: string | null;
  at: string;
  source?: string | null;
}

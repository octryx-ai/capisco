/* The ontology model as the backend stores it (ai.octryx.capisco.ontology.model). */

export type SuggestionStatus = 'SUGGESTED' | 'ACCEPTED' | 'REJECTED';
export type Cardinality = 'ONE_TO_ONE' | 'MANY_TO_ONE' | 'MANY_TO_MANY';
export type PropertyKind = 'TIME' | 'AMOUNT' | 'STATUS' | 'COUNTRY' | 'TEXT' | 'KEY';

export const PROPERTY_KINDS: PropertyKind[] = ['TEXT', 'KEY', 'TIME', 'AMOUNT', 'STATUS', 'COUNTRY'];

export interface Provenance {
  signals: string[];
  score: number;
  matchRate?: number | null;
  confirmedBy?: string | null;
  confirmedAt?: string | null;
}

export interface ObjectProperty {
  column: string;
  label: string;
  kind: PropertyKind;
  visible: boolean;
  dataType?: string | null;
  /** Key of the taxonomy whose concepts this column's values name. */
  taxonomy?: string | null;
}

export interface ObjectAction {
  key?: string | null;
  label: string;
  workflow: string;
  icon?: string | null;
}

export type FieldKind = 'TEXT' | 'NUMBER' | 'DATE' | 'FLAG' | 'CHOICE' | 'OBJECT' | 'USER';
export type FieldAudience = 'MEMBERS' | 'BUILDERS';

/** A record field stored by Capisco for the objects of a type; its key never changes once published. */
export interface ObjectField {
  key?: string | null;
  label: string;
  kind: FieldKind;
  taxonomy?: string | null;
  targetType?: string | null;
  required?: boolean;
  readers?: FieldAudience;
  editors?: FieldAudience;
  retired?: boolean;
  help?: string | null;
}

export interface ObjectType {
  key: string;
  name: string;
  plural: string;
  icon: string;
  datasetKey?: string | null;
  dataSourceName?: string | null;
  table?: string | null;
  keyColumn: string;
  titleColumn: string;
  page?: string | null;
  properties: ObjectProperty[];
  status: SuggestionStatus;
  provenance?: Provenance | null;
  abstractType?: boolean;
  actions?: ObjectAction[];
  fields?: ObjectField[];
  /** The workflow that saves the record fields from the object page. */
  fieldsWorkflow?: string | null;
}

export interface RelationType {
  key?: string | null;
  sourceType: string;
  targetType: string;
  sourceColumn: string;
  targetColumn: string;
  cardinality: Cardinality;
  linkDatasetKey?: string | null;
  linkTable?: string | null;
  linkSourceColumn?: string | null;
  linkTargetColumn?: string | null;
  forwardName: string;
  backwardName: string;
  status: SuggestionStatus;
  provenance?: Provenance | null;
}

export interface TimeEvent {
  key: string;
  name: string;
  datasetKey?: string | null;
  dataSourceName?: string | null;
  table?: string | null;
  timeColumn: string;
  objectType: string;
  objectColumn: string;
  targetColumn: string;
  titleColumn?: string | null;
  status: SuggestionStatus;
  provenance?: Provenance | null;
}

export interface Concept {
  code: string;
  label: string;
  altLabels: string[];
  description?: string | null;
  parent?: string | null;
}

export interface TaxonomySource {
  kind: 'TREE' | 'LOOKUP' | 'VALUES';
  dataSourceName?: string | null;
  table?: string | null;
  codeColumn?: string | null;
  labelColumn?: string | null;
  parentColumn?: string | null;
}

export interface Taxonomy {
  key?: string | null;
  name: string;
  description?: string | null;
  concepts: Concept[];
  source?: TaxonomySource | null;
  status: SuggestionStatus;
  provenance?: Provenance | null;
}

/** An is-a link: subType extends superType. */
export interface Specialization {
  key?: string | null;
  subType: string;
  superType: string;
  status: SuggestionStatus;
  provenance?: Provenance | null;
}

export interface OntologyModel {
  objectTypes: ObjectType[];
  relations: RelationType[];
  timeEvents: TimeEvent[];
  taxonomies: Taxonomy[];
  specializations: Specialization[];
}

export type VersionState = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

export interface OntologyVersion {
  versionNumber: number;
  state: VersionState;
  createdAt?: string;
  createdBy?: string;
  updatedAt?: string;
  publishedAt?: string | null;
  publishedBy?: string | null;
  acceptedTypes: number;
  acceptedRelations: number;
  acceptedTimeEvents: number;
  acceptedTaxonomies?: number;
  openSuggestions: number;
  model?: OntologyModel;
}

export interface DetectionJob {
  id: string;
  workspace: string;
  dataSourceName: string;
  state: 'RUNNING' | 'DONE' | 'FAILED' | 'CANCELLED';
  phase: string;
  message?: string | null;
  queries: number;
  tables: number;
  newTypes: number;
  newRelations: number;
  newTimeEvents: number;
  newTaxonomies?: number;
  newSpecializations?: number;
}

export interface OntologyScope {
  key: string;
  name: string;
  global: boolean;
  hasOntology?: boolean;
}

/** The workspaces the Global ontology is assigned to; one with its own ontology keeps using that. */
export interface GlobalAssignment {
  ontologyId: number | null;
  workspaces: { id: number; key: string; name: string; assigned: boolean; ownOntology: boolean }[];
}

export interface OntologyOverview {
  scope: OntologyScope;
  draft: OntologyVersion | null;
  versions: OntologyVersion[];
  published: OntologyModel;
}

export interface VersionChange {
  kind: ElementKind;
  key: string;
  name: string;
  change: 'added' | 'removed' | 'changed';
  fields: string[];
}

export interface ClassifiedValue {
  value: string;
  count: number;
  concept?: string | null;
  conceptLabel?: string | null;
  via?: 'code' | 'label' | 'synonym' | null;
}

export interface ClassificationReview {
  taxonomy: string;
  column: string;
  mapped: ClassifiedValue[];
  unmapped: ClassifiedValue[];
}

export interface NavigationEntry {
  title: string;
  path: string;
  icon: string;
  present: boolean;
}

export interface WorkflowChoice {
  id: number;
  name: string;
  active: boolean;
}

export interface DetectionSource {
  id: number;
  name: string;
  overlapCheck: boolean;
  sampleSize: number;
}

export type ElementKind = 'type' | 'relation' | 'timeEvent' | 'taxonomy' | 'specialization';

/** The Global ontology's scope key; workspace keys cannot start with an underscore. */
export const GLOBAL_SCOPE = '_global';

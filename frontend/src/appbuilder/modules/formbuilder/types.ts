export type FormFieldType =
  | 'hidden'
  | 'text'
  | 'textarea'
  | 'number'
  | 'date'
  | 'datetime'
  | 'select'
  | 'multiselect'
  | 'toggle'
  | 'slider'
  | 'rating'
  | 'tags'
  | 'signature'
  | 'autocomplete';

export interface FormFieldOption {
  label: string;
  value: string;
}

export interface FormFieldDefinition {
  id: string;
  label: string;
  type: FormFieldType;
  required?: boolean;
  readOnly?: boolean;
  /** Bound fields are immutable inputs from a complete context query. */
  contextField?: string;
  generated?: 'commandId';
  /** Explicit UTC wall-clock display; workflow value is canonical ISO Z. */
  datetimeValue?: 'iso-utc';
  /**
   * With datetimeValue 'iso-utc': IANA zone (e.g. Europe/Paris) in which the user sees and types the time;
   * the submitted value stays canonical ISO ...
   */
  timeZone?: string;
  maxLength?: number;
  placeholder?: string;
  helpText?: string;
  columnSpan?: number;
  defaultValue?: any;
  min?: number;
  max?: number;
  step?: number;
  options?: FormFieldOption[];
  /** Options come only from a registered named page query. */
  optionsQuery?: string;
  optionsContextField?: string;
  optionsValueField?: string;
  optionsLabelField?: string;
  optionsContextMatch?: Record<string, string>;
  optionsEndpoint?: string;
  debounceMs?: number;
  multiSelectDelimiter?: string;
  ratingMax?: number;
  /** The label comes from this column of the context row (e.g. a question text); `label` is the fallback. */
  labelContextField?: string;
  /** With labelContextField: the field is not shown (and not checked) while that column is empty. */
  hideWithoutContextLabel?: boolean;
  /**
   * With labelContextField: the label is generated content (e.g. an AI-generated question) and is shown machine-translated
   * into the viewer's language - the same translation a grid column or summary field with "translate" shows; the
   * original until the translation arrives or when it fails. The context value itself (what a hidden field sends) stays.
   */
  translateLabel?: boolean;
  /** select only: 'buttons' shows the options as a row of buttons (one active; clicking it again clears it). */
  display?: 'buttons';
  tags?: string[];
}

export interface FormSubmitAction {
  label: string;
  values: Record<string, unknown>;
  tone?: 'primary' | 'secondary';
}

export interface FormSchema {
  title?: string;
  description?: string;
  submitLabel?: string;
  /**
   * Several submit buttons instead of the one submitLabel button: each submits the form at once with its own fixed
   * values (e.g. {kind: 'analysis'} / {kind: 'case'}) - one form, two real actions. values name fields of the form
   * (not context-bound ones); the first button is the main one unless a tone says otherwise.
   */
  submitActions?: FormSubmitAction[];
  /** Footer button that closes the drawer without submitting; rendered only with closeDrawerOnSuccess. */
  cancelLabel?: string;
  /**
   * After a successful submit (and the context/refreshQueries reload) close a
   * drawer container: its id, or true = the drawer this form sits in.
   */
  closeDrawerOnSuccess?: string | boolean;
  columns?: number;
  workflowName?: string;
  workflowId?: string;
  workflowPayloadVariable?: string;
  prefillVariable?: string;
  exposeAsVariable?: string;
  /** Optional guarded workflow form. Missing/ambiguous/loading contexts cannot submit. */
  context?: {
    queryName: string;
    keyFields: string[];
    revisionField: string;
    minRevision?: number;
    matchParams: Record<string, string>;
    selection?: {owner: string; matchFields: Record<string, string>};
  };
  refreshQueries?: string[];
  fields: FormFieldDefinition[];
}

export interface FormBuilderPropertiesShape {
  schema: string;
}

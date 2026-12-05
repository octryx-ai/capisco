/** inline: no padding - a link-like button inside text (e.g. a table cell). */
export type ButtonSize = 'sm' | 'md' | 'lg' | 'inline';
export type ButtonVariant = 'primary' | 'secondary' | 'success' | 'danger' | 'outline' | 'ghost' | 'custom';
export type IconPosition = 'left' | 'right' | 'only';

export interface ButtonStyleConfig {
  variant: ButtonVariant;
  backgroundColor: string;
  textColor: string;
  borderColor?: string;
  hoverBackgroundColor?: string;
  icon?: string;
  iconPosition?: IconPosition;
  size?: ButtonSize;
  /** Optional font weight, e.g. 600 for a link-like row title. */
  fontWeight?: number | string;
  borderRadius?: string;
  fullWidth?: boolean;
}

export interface WorkflowTriggerConfig {
  workflowId?: string;
  workflowName?: string;
  workflowLabel?: string;
  /** Optional transient result binding for existing workflow buttons (no change when absent). */
  resultVariable?: string;
  /** Optional user-facing success message; existing messages remain the default. */
  successText?: string;
  dataVariable?: string;
  inputVariableName?: string;
  additionalPayload?: string;
  requiresSelection?: boolean;
  allowMultiSelect?: boolean;
  confirmationRequired?: boolean;
  /** Show the result dialog after execution (default: true) */
  showResultDialog?: boolean;
  confirmationMessage?: string;
  payloadTemplate?: string;
  /** JSON array of input fields asked for before the run, the same shape as a grid action button's requestFields. */
  requestFields?: string;
  /** A managed dialog asked for before the run; wins over requestFields. */
  requestDialogId?: number;
}

export interface ButtonSubAction extends WorkflowTriggerConfig {
  id: string;
  label: string;
  icon?: string;
}

export interface ButtonModuleProperties {
  style?: ButtonStyleConfig;
  mainAction?: WorkflowTriggerConfig;
  subActions?: ButtonSubAction[];
  dropdownBehavior?: 'menu' | 'split';
}

export const DEFAULT_DATA_VARIABLE_SINGLE = 'capiscoSelectedRow';
export const DEFAULT_DATA_VARIABLE_MULTI = 'capiscoSelectedRows';

/**
 * A new button: transparent with a discreet border. A filled surface is a promise ("this is THE action
 * here").
 */
export const createDefaultStyleConfig = (): ButtonStyleConfig => ({
  variant: 'ghost',
  backgroundColor: 'transparent',
  hoverBackgroundColor: 'var(--apb-hover, rgba(127,127,127,0.12))',
  textColor: 'var(--apb-text, #4a5058)',
  borderColor: 'var(--apb-border, #e8e9ec)',
  iconPosition: 'left',
  size: 'md',
  borderRadius: 'var(--apb-radius)'
});

export const createDefaultMainAction = (): WorkflowTriggerConfig => ({
  requiresSelection: false,
  allowMultiSelect: false,
  dataVariable: DEFAULT_DATA_VARIABLE_SINGLE,
  inputVariableName: 'selectedRow'
});

export const createDefaultButtonProperties = (): ButtonModuleProperties => ({
  style: createDefaultStyleConfig(),
  mainAction: createDefaultMainAction(),
  subActions: [],
  dropdownBehavior: 'menu'
});

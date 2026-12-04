import React, { useId } from 'react';

export interface PropFieldProps {
  label: React.ReactNode;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  /** Fixed id for the control; generated otherwise. */
  id?: string;
  /** Unit shown after the control, e.g. "px" - the unit belongs here, not in the label. */
  unit?: string;
  /** Extra content on the label line (e.g. a reset link). */
  aside?: React.ReactNode;
  /** One control element; it receives id / aria-describedby / aria-invalid. */
  children: React.ReactElement;
}

/**
 * A labelled control, wired together: the label points at the control through
 * an id, hint and error are announced as its description. The compact port of
 * the app-wide components/ui/Field for the properties panel.
 */
export const PropField: React.FC<PropFieldProps> = ({ label, hint, error, id, unit, aside, children }) => {
  const generated = useId();
  const fieldId = id || children.props.id || generated;
  const hintId = `${fieldId}-hint`, errorId = `${fieldId}-error`;
  const describedBy = [children.props['aria-describedby'], hint && !error && hintId, error && errorId]
    .filter(Boolean).join(' ') || undefined;
  const control = React.cloneElement(children, {
    id: fieldId,
    'aria-describedby': describedBy,
    'aria-invalid': error ? true : children.props['aria-invalid']
  });

  return (
    <div className="apb-prop-field" data-prop-field>
      <div className="apb-prop-field__labelrow">
        <label htmlFor={fieldId} className="apb-prop-field__label" data-prop-label>{label}</label>
        {aside}
      </div>
      {unit ? <div className="apb-prop-field__unit-wrap">{control}<span className="apb-prop-field__unit" aria-hidden="true">{unit}</span></div> : control}
      {hint && !error && <p id={hintId} className="apb-prop-field__hint">{hint}</p>}
      {error && <p id={errorId} role="alert" className="apb-prop-field__error">{error}</p>}
    </div>
  );
};

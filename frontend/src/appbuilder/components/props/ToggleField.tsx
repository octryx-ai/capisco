import React, { useId } from 'react';

export interface ToggleFieldProps {
  label: React.ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  hint?: React.ReactNode;
  disabled?: boolean;
}

/** An on/off setting: a checkbox drawn as a switch, its label to the right. */
export const ToggleField: React.FC<ToggleFieldProps> = ({ label, checked, onChange, hint, disabled }) => {
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <div className="apb-prop-toggle" data-prop-field>
      <input id={id} type="checkbox" className="apb-switch" checked={checked} disabled={disabled}
        aria-describedby={hint ? hintId : undefined} onChange={event => onChange(event.target.checked)} />
      <div className="apb-prop-toggle__text">
        <label htmlFor={id} className="apb-prop-toggle__label" data-prop-label>{label}</label>
        {hint && <p id={hintId} className="apb-prop-field__hint">{hint}</p>}
      </div>
    </div>
  );
};

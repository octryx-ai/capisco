import React, { useId } from 'react';

export interface SegmentOption<V extends string> {
  value: V;
  label: React.ReactNode;
  /** Accessible name when the visible label is abbreviated (e.g. "H2"). */
  ariaLabel?: string;
}

export interface SegmentedControlProps<V extends string> {
  label: string;
  value: V;
  options: Array<SegmentOption<V>>;
  onChange: (value: V) => void;
  /** "stacked" for options with long labels (one per line). */
  layout?: 'row' | 'stacked';
  hint?: React.ReactNode;
}

/**
 * Two to six mutually exclusive options with a visible selected state.
 * Native radio inputs inside a radiogroup: arrow keys, focus and the checked
 * state come from the browser, the look comes from props.css.
 */
export function SegmentedControl<V extends string>({ label, value, options, onChange, layout = 'row', hint }: SegmentedControlProps<V>) {
  const name = useId();
  const hintId = `${name}-hint`;
  return (
    <fieldset role="radiogroup" className={`apb-segmented apb-segmented--${layout}`} data-prop-field
      aria-describedby={hint ? hintId : undefined}>
      <legend className="apb-prop-field__label" data-prop-label>{label}</legend>
      <div className="apb-segmented__options">
        {options.map(option => (
          <label key={option.value} className="apb-segmented__option">
            <input type="radio" name={name} value={option.value} checked={option.value === value}
              aria-label={option.ariaLabel} onChange={() => onChange(option.value)} />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
      {hint && <p id={hintId} className="apb-prop-field__hint">{hint}</p>}
    </fieldset>
  );
}

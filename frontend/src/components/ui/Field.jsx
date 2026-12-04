import React, { useId } from 'react';

/**
 * A labelled input: the label points at the field through a generated id, so clicking it moves focus
 * and a screen reader announces both as one. The error is announced when it appears, not only coloured.
 */
export const Field = ({ label, hint = undefined, error = undefined, required = false, children, id = undefined }) => {
  const generated = useId();
  const fieldId = id || generated;
  const describedBy = [hint && `${fieldId}-hint`, error && `${fieldId}-error`]
    .filter(Boolean).join(' ') || undefined;

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={fieldId}
             style={{ fontSize: '12px', fontWeight: 500, color: 'var(--apb-text)' }}>
        {label}{required && <span aria-hidden="true" style={{ color: 'var(--apb-muted)' }}> *</span>}
      </label>
      {React.isValidElement(children)
        ? React.cloneElement(children, {
            id: fieldId,
            'aria-describedby': describedBy,
            'aria-invalid': error ? true : undefined,
            'aria-required': required || undefined,
            // The field marks itself at the edge as well, for the reader who
            // does not hear the announcement and does not see red.
            ...(error && children.type === Input ? { invalid: true } : {}),
          })
        : children}
      {hint && !error && (
        <span id={`${fieldId}-hint`} style={{ fontSize: '11px', color: 'var(--apb-muted)' }}>{hint}</span>
      )}
      {error && (
        <span id={`${fieldId}-error`} role="alert"
              className="text-red-700 dark:text-red-300" style={{ fontSize: '11px' }}>{error}</span>
      )}
    </div>
  );
};

/**
 * The input itself, rendered with the shared .input class. A component deciding its own look beside
 * the class would drift from it.
 */
export const Input = ({ className = '', invalid = false, ...rest }) => (
  <input
    {...rest}
    className={['input', invalid && 'input-invalid', className].filter(Boolean).join(' ')}
  />
);

export default Field;

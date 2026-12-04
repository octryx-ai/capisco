import React from 'react';

/**
 * The four buttons a tool needs: primary for the one action a screen is for, default beside it,
 * ghost for quiet row actions and danger for what cannot be undone. It renders the .btn-* classes, so
 * the look is decided in one place.
 */
const KINDS = {
  primary: 'btn-primary',
  default: 'btn-secondary',
  ghost:   'btn-ghost',
  /*
   * The fourth is not a fourth style, it is the primary saying that this one
   * does not come back. It appears only in a confirmation, never in a row or
   * a toolbar - a screen full of red teaches people to click through red.
   */
  danger:  'btn-danger',
};

export const Button = ({ kind = 'default', size = undefined, className = '', children, ...rest }) => (
  <button
    {...rest}
    className={[KINDS[kind] || KINDS.default, size === 'sm' && 'btn-sm', className]
      .filter(Boolean).join(' ')}
  >
    {children}
  </button>
);

export default Button;

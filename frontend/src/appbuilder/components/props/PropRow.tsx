import React from 'react';

/**
 * Small fields side by side: 2, 3 or 4 equal columns. Rows of 2 and 3 fall back
 * to one column when the panel is narrow (container query in props.css).
 */
export const PropRow: React.FC<{ cols?: 1 | 2 | 3 | 4; children: React.ReactNode }> = ({ cols = 2, children }) => (
  <div className="apb-prop-row" data-cols={cols} data-prop-row>{children}</div>
);

/**
 * A titled block inside a section (e.g. "Position & size" inside "Layout &
 * visibility"). A named group, so assistive technology - and tests - can find it.
 */
export const PropGroup: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => {
  const titleId = React.useId();
  return (
    <div role="group" aria-labelledby={titleId} className="apb-prop-group" data-prop-group>
      <div id={titleId} className="apb-prop-group__title" data-prop-group-title>{title}</div>
      {children}
    </div>
  );
};

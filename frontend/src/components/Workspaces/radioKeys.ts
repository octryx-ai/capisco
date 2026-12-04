import type React from 'react';

/** Arrow keys move the choice inside a radio group; only the chosen option is a tab stop. */
export const radioKeys = <T,>(options: readonly T[], current: T, choose: (value: T) => void, columns = 1) =>
  (event: React.KeyboardEvent<HTMLElement>) => {
    const step = { ArrowRight: 1, ArrowDown: columns, ArrowLeft: -1, ArrowUp: -columns }[event.key as 'ArrowRight'];
    if (!step) return;
    event.preventDefault();
    const index = Math.max(0, options.indexOf(current));
    const next = Math.min(options.length - 1, Math.max(0, index + step));
    choose(options[next]);
    const group = event.currentTarget;
    window.requestAnimationFrame(() => (group.querySelector('[aria-checked="true"]') as HTMLElement | null)?.focus());
  };

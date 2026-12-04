import React from 'react';
import { Terminal } from 'lucide-react';

/** Toolbar button that toggles the debug console tab, with a badge counting logged errors. */
export const DebugConsoleButton: React.FC<{
  active: boolean;
  errorCount: number;
  title: string;
  onToggle: () => void;
}> = ({ active, errorCount, title, onToggle }) => (
  <button
    type="button"
    className="ab-btn ab-btn-icon"
    data-active={active || undefined}
    onClick={onToggle}
    title={title}
  >
    <Terminal size={14} />
    {errorCount > 0 && (
      <span className="ab-badge-dot">{errorCount > 99 ? '99+' : errorCount}</span>
    )}
  </button>
);

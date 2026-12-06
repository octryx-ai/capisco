import React from 'react';
import { render, screen } from '@testing-library/react';
import ScriptNodePanel from '../editor/inspector/ScriptNodePanel';

/** The script node says where the run's variables are and how a script answers. */
it('documents input and return in the inspector', () => {
  const ctx = {
    selectedNode: { data: { linkedScriptId: 4, linkedScriptName: 'Score' } },
    setIsScriptSelectModalOpen: () => undefined,
    translate: (_key, fallback) => fallback
  };
  render(<ScriptNodePanel ctx={ctx} />);
  const help = screen.getByTestId('script-input-help').textContent;
  expect(help).toContain('input.amount');
  expect(help).toContain('return { ... }');
});

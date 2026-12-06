import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import ExtensionPaletteGroup, { extensionMatches } from '../ExtensionPaletteGroup';
import { extensionNodeData } from '../editor/useWorkflowExtensionNodes';
import { getValidationMessageFor } from '../editor/nodeValidation';

afterEach(cleanup);

const addMessage = {
  id: 'conversation.add-message',
  label: 'Add message',
  description: 'Stores a message in a conversation',
  settings: [
    { name: 'conversation', label: 'Conversation', type: 'TEXT', required: false, options: [] },
    { name: 'kind', label: 'Kind', type: 'SELECT', required: true, options: ['out', 'in'], defaultValue: 'out' },
    { name: 'text', label: 'Text', type: 'MULTILINE', required: true, options: [] }
  ]
};

const translate = (_key: string, fallback: string, options?: Record<string, string>) =>
  Object.entries(options || {}).reduce((text, [k, v]) => text.replace(`{{${k}}}`, v), fallback);

it('a dropped extension node carries its type, label, defaults and required settings', () => {
  expect(extensionNodeData(addMessage)).toEqual({
    extensionType: 'conversation.add-message',
    label: 'Add message',
    requiredSettings: ['text'],
    configuration: { kind: 'out' }
  });
});

it('the palette search finds extension nodes by label, description or id', () => {
  expect(extensionMatches([addMessage], 'conversation')).toHaveLength(1);
  expect(extensionMatches([addMessage], 'stores a')).toHaveLength(1);
  expect(extensionMatches([addMessage], 'timer')).toHaveLength(0);
});

it('dragging a palette entry hands the definition to the editor', () => {
  const onDragStart = vi.fn();
  render(<ExtensionPaletteGroup nodes={[addMessage]} query="" title="Extensions" onDragStart={onDragStart} />);
  fireEvent.dragStart(screen.getByText('Add message'));
  expect(onDragStart).toHaveBeenCalledWith(expect.anything(), 'extensionNode', addMessage);
});

it('an extension node is configured once its required settings are filled', () => {
  const node = { type: 'extensionNode', data: { ...extensionNodeData(addMessage) } };
  expect(getValidationMessageFor(node, translate)).toBe('Required: text');
  node.data.configuration = { kind: 'out', text: '${input.text}' } as never;
  expect(getValidationMessageFor(node, translate)).toBeNull();
  expect(getValidationMessageFor({ type: 'extensionNode', data: {} }, translate)).toBe('The node type is missing.');
});

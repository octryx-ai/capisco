import { Zap, Play, Send, Rocket, Bell, Database, FileCode } from 'lucide-react';

// Icons an admin can pick for a button
export const ICONS = { zap: Zap, play: Play, send: Send, rocket: Rocket, bell: Bell, database: Database, code: FileCode };

// Accent colors an admin can pick for a button
export const COLORS = {
  blue: 'bg-blue-600 hover:bg-blue-700 border-blue-700',
  green: 'bg-green-600 hover:bg-green-700 border-green-700',
  red: 'bg-red-600 hover:bg-red-700 border-red-700',
  purple: 'bg-node-people-600 hover:bg-node-people-700 border-node-people-700',
  orange: 'bg-amber-600 hover:bg-amber-700 border-amber-700',
  gray: 'bg-gray-600 hover:bg-gray-700 border-gray-700'
};

export const emptyForm = {
  name: '',
  label: '',
  description: '',
  icon: 'zap',
  color: 'blue',
  workflowId: '',
  executeDraft: false,
  inputTemplate: '',
  allowedRoles: '',
  enabled: true,
  requiresConfirmation: false
};

/** The button's input template as a plain object; anything else yields {}. */
export const parseTemplate = (button) => {
  try {
    const parsed = JSON.parse(button.inputTemplate || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch (error) {
    return {};
  }
};

/** The edit form for an existing button: ids as strings, roles as a comma list. */
export const toEditForm = (button) => ({
  ...button,
  workflowId: String(button.workflowId),
  inputTemplate: button.inputTemplate || '',
  allowedRoles: button.allowedRoles
    ? (JSON.parse(button.allowedRoles) || []).join(', ')
    : ''
});

/** The payload the server expects for a create or update of the edit form. */
export const buildButtonPayload = (editForm) => ({
  ...editForm,
  workflowId: Number(editForm.workflowId),
  inputTemplate: editForm.inputTemplate?.trim() || null,
  allowedRoles: editForm.allowedRoles?.trim()
    ? JSON.stringify(editForm.allowedRoles.split(',').map((r) => r.trim()).filter(Boolean))
    : null
});

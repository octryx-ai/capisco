import { describe, expect, it } from 'vitest';
import { cellText, groupSections, groupTabId, returnInput, safeRedirect } from '../moduleSectionModel';
import type { ModuleSection } from '../moduleSectionModel';

const section = (id: string, group: string): ModuleSection => ({
  id, group, label: id, description: '', audience: 'ADMIN', fields: [], columns: [], actions: []
});

describe('moduleSectionModel', () => {
  it('groups sections by tab in the order the server lists them', () => {
    const groups = groupSections([section('a', 'Mail'), section('b', 'Chat'), section('c', 'Mail')]);
    expect(groups.map(g => [g.group, g.sections.map(s => s.id)])).toEqual([['Mail', ['a', 'c']], ['Chat', ['b']]]);
    expect(groupTabId('Mail & Chat')).toBe('module-mail-chat');
  });

  it('passes only plain return values on and only https redirects', () => {
    expect(returnInput('?code=abc&state=xyz&bad%20key=1')).toEqual({ code: 'abc', state: 'xyz' });
    expect(safeRedirect('https://login.example.test/authorize?x=1')).toBe('https://login.example.test/authorize?x=1');
    expect(safeRedirect('http://127.0.0.1:8080/a')).toBe('http://127.0.0.1:8080/a');
    expect(safeRedirect('javascript:alert(1)')).toBeNull();
    expect(safeRedirect('http://login.example.test/a')).toBeNull();
    expect(safeRedirect(null)).toBeNull();
  });

  it('shows cells as text', () => {
    expect(cellText(['a', 'b'])).toBe('a, b');
    expect(cellText('')).toBe('—');
    expect(cellText(3)).toBe('3');
  });
});

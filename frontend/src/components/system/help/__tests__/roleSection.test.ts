import { Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Callout } from '../editor/callout';
import { RoleSection, normalizeRoles } from '../editor/roleSection';
import { sanitizeHelpHtml } from '../../../../help/sanitize';

const editor = (content: string) => new Editor({ extensions: [StarterKit, Callout, RoleSection], content });
// StarterKit keeps an empty paragraph after a last block so the cursor can leave it; not part of the question here.
const html = (e: Editor) => e.getHTML().replace(/(<p><\/p>)+$/, '');

describe('the role section', () => {
  it('reads and writes exactly the markup the allow-lists keep, with headings, lists and notes inside', () => {
    const src = '<div data-roles="ADMIN,REPORT_ADMIN"><h2>Ops</h2><ul><li><p>one</p></li></ul>'
      + '<div data-callout="warning"><p>careful</p></div></div>';
    const e = editor(src);
    expect(html(e)).toBe(src);
    expect(sanitizeHelpHtml(html(e))).toBe(html(e));
    expect(e.getJSON().content?.[0]).toMatchObject({ type: 'roleSection', attrs: { roles: 'ADMIN,REPORT_ADMIN' } });
    e.destroy();
  });

  it('wraps the selection for ADMIN, changes the roles and lets go again', () => {
    const e = editor('<p>Only for some</p>');
    e.commands.setTextSelection(2);
    e.commands.setRoleSection();
    expect(html(e)).toBe('<div data-roles="ADMIN"><p>Only for some</p></div>');
    e.commands.setRoleSection('role_data_editor, ADMIN');
    expect(html(e)).toBe('<div data-roles="DATA_EDITOR,ADMIN"><p>Only for some</p></div>');
    e.commands.unsetRoleSection();
    expect(html(e)).toBe('<p>Only for some</p>');
    e.destroy();
  });

  it('removes the restriction of the section at a position, keeping all of its content', () => {
    const e = editor('<p>a</p><div data-roles="ADMIN"><p>b</p><p>c</p></div>');
    let at = -1;
    e.state.doc.descendants((n, pos) => { if (n.type.name === 'roleSection') at = pos; });
    expect(e.commands.unsetRoleSection(at)).toBe(true);
    expect(html(e)).toBe('<p>a</p><p>b</p><p>c</p>');
    expect(e.commands.unsetRoleSection(0)).toBe(false);
    e.destroy();
  });

  it('never stores a bad role list: normalised like the server, empty means ADMIN', () => {
    expect(normalizeRoles(' admin, ROLE_report_admin ,ADMIN')).toBe('ADMIN,REPORT_ADMIN');
    expect(normalizeRoles('a b,x"onclick=y,REP-ORT')).toBe('ADMIN');
    expect(normalizeRoles('')).toBe('ADMIN');
    const e = editor('<div data-roles="x&quot;y, data_editor"><p>x</p></div>');
    expect(html(e)).toBe('<div data-roles="DATA_EDITOR"><p>x</p></div>');
    e.destroy();
  });

  it('the reader side drops a role list it does not trust, and data-roles off a div', () => {
    expect(sanitizeHelpHtml('<div data-roles="ADMIN&quot; onclick=&quot;x"><p>x</p></div>')).toBe('<div><p>x</p></div>');
    expect(sanitizeHelpHtml('<div data-roles="admin"><p>x</p></div>')).toBe('<div><p>x</p></div>');
    expect(sanitizeHelpHtml('<p data-roles="ADMIN">x</p>')).toBe('<p>x</p>');
    expect(sanitizeHelpHtml('<div data-roles="ADMIN,DATA_EDITOR"><p>x</p></div>')).toBe('<div data-roles="ADMIN,DATA_EDITOR"><p>x</p></div>');
  });
});

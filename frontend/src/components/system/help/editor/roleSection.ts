import { Node, mergeAttributes } from '@tiptap/react';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    roleSection: {
      /** Wraps the selection in a section for some roles (ADMIN unless told otherwise), or changes the roles of the one it is in. */
      setRoleSection: (roles?: string) => ReturnType;
      /** Takes the restriction away again: the section at pos, or the one around the selection, becomes ordinary content. */
      unsetRoleSection: (pos?: number) => ReturnType;
    };
  }
}

const ROLE = /^[A-Z0-9_]{1,64}$/;

/**
 * The same normalisation the server applies (HelpRoleSections): upper case,
 * without ROLE_, each role once, nothing but [A-Z0-9_]. An empty list is ADMIN -
 * a section meant to be restricted never opens up to everybody.
 */
export function normalizeRoles(value: string | string[] | null | undefined): string {
  const parts = Array.isArray(value) ? value : String(value ?? '').split(',');
  const out: string[] = [];
  for (const part of parts) {
    const role = String(part).trim().toUpperCase().replace(/^ROLE_/, '');
    if (ROLE.test(role) && !out.includes(role)) out.push(role);
  }
  return out.length ? out.join(',') : 'ADMIN';
}

export const splitRoles = (value: string | null | undefined) => normalizeRoles(value).split(',');

/** Role sections hold ordinary help blocks. The server removes sections from readers without a listed role and allows ADMIN to see all sections. */
export const RoleSection = Node.create({
  name: 'roleSection',
  group: 'block',
  content: 'block+',
  defining: true,
  // A click on the bar of the section must not select the whole section.
  selectable: false,

  addAttributes() {
    return {
      roles: {
        default: 'ADMIN',
        parseHTML: (el: HTMLElement) => normalizeRoles(el.getAttribute('data-roles')),
        renderHTML: (attrs: { roles?: string }) => ({ 'data-roles': normalizeRoles(attrs.roles) }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-roles]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes), 0];
  },

  addCommands() {
    return {
      setRoleSection: (roles) => ({ editor, commands }) => {
        if (editor.isActive(this.name)) return roles ? commands.updateAttributes(this.name, { roles: normalizeRoles(roles) }) : true;
        return commands.wrapIn(this.name, { roles: normalizeRoles(roles) });
      },
      unsetRoleSection: (pos) => ({ state, tr, dispatch }) => {
        let at = typeof pos === 'number' ? pos : -1;
        let section = at >= 0 ? state.doc.nodeAt(at) : null;
        if (at < 0) {
          const { $from } = state.selection;
          for (let depth = $from.depth; depth > 0; depth--) {
            if ($from.node(depth).type.name === this.name) { at = $from.before(depth); section = $from.node(depth); break; }
          }
        }
        if (!section || section.type.name !== this.name) return false;
        if (dispatch) tr.replaceWith(at, at + section.nodeSize, section.content);
        return true;
      },
    };
  },
});

export default RoleSection;

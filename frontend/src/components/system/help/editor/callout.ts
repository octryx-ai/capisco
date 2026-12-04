import { Node, mergeAttributes } from '@tiptap/react';

export type CalloutKind = 'info' | 'warning' | 'success';
export const CALLOUT_KINDS: CalloutKind[] = ['info', 'warning', 'success'];

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    callout: {
      /** Wraps the selection in a note, or changes the kind of the one it is in. */
      setCallout: (kind: CalloutKind) => ReturnType;
      /** Takes the selection out of its note again. */
      unsetCallout: () => ReturnType;
    };
  }
}

/**
 * The note box `<div data-callout="info|warning|success">`, exactly the markup the server's allow-list keeps and the
 * prose styles colour. It holds ordinary blocks, so a note can carry a list or several paragraphs.
 */
export const Callout = Node.create({
  name: 'callout',
  group: 'block',
  content: 'block+',
  defining: true,

  addAttributes() {
    return {
      kind: {
        default: 'info',
        parseHTML: (el: HTMLElement) => {
          const v = el.getAttribute('data-callout');
          return CALLOUT_KINDS.includes(v as CalloutKind) ? v : 'info';
        },
        renderHTML: (attrs: { kind?: string }) => ({ 'data-callout': attrs.kind || 'info' }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-callout]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes), 0];
  },

  addCommands() {
    return {
      setCallout: (kind) => ({ editor, commands }) => {
        if (editor.isActive(this.name)) return commands.updateAttributes(this.name, { kind });
        return commands.wrapIn(this.name, { kind });
      },
      unsetCallout: () => ({ commands }) => commands.lift(this.name),
    };
  },
});

export default Callout;

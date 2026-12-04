import { Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Callout } from '../editor/callout';
import { sanitizeHelpHtml } from '../../../../help/sanitize';

const editor = (content: string) => new Editor({ extensions: [StarterKit, Callout], content });
// StarterKit keeps an empty paragraph after a last block so the cursor can leave it; not part of the question here.
const html = (e: Editor) => e.getHTML().replace(/(<p><\/p>)+$/, '');

describe('the callout node', () => {
  it('reads and writes exactly the markup the allow-list keeps', () => {
    const e = editor('<div data-callout="warning"><p>Careful</p></div>');
    expect(e.getHTML()).toBe('<div data-callout="warning"><p>Careful</p></div>');
    expect(sanitizeHelpHtml(e.getHTML())).toBe(e.getHTML());
    expect(e.getJSON().content?.[0]).toMatchObject({ type: 'callout', attrs: { kind: 'warning' } });
    e.destroy();
  });

  it('wraps the selection, changes its kind and lets go again', () => {
    const e = editor('<p>Note this</p>');
    e.commands.setTextSelection(2);
    e.commands.setCallout('info');
    expect(html(e)).toBe('<div data-callout="info"><p>Note this</p></div>');
    e.commands.setCallout('success');
    expect(html(e)).toBe('<div data-callout="success"><p>Note this</p></div>');
    e.commands.unsetCallout();
    expect(html(e)).toBe('<p>Note this</p>');
    e.destroy();
  });

  it('falls back to info for a kind it does not know', () => {
    const e = editor('<div data-callout="shout"><p>x</p></div>');
    expect(e.getHTML()).toBe('<div data-callout="info"><p>x</p></div>');
    e.destroy();
  });
});

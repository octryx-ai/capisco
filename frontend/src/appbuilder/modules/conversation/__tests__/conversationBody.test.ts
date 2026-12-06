/** Bodies reach the page only as React text or as Markdown through the shared sanitiser; quotes fold, long bodies too. */
import { bodyHtml, isLongBody, markdownToHtml, splitQuoted } from '../conversationBody';

const asDom = (html: string) => {
  const box = document.createElement('div');
  box.innerHTML = html;
  return box;
};

test('HTML inside a Markdown body is shown as text, never as markup', () => {
  const html = bodyHtml('Hi <img src=x onerror="alert(1)"> <script>alert(2)</script> <b>bold</b>', 'markdown')!;
  const dom = asDom(html);
  expect(dom.querySelector('img, script, b')).toBeNull();
  expect(dom.textContent).toContain('<img src=x onerror="alert(1)">');
  expect(html).not.toMatch(/<img|<script/i);
});

test('links only for safe schemes, and they open without the opener', () => {
  const dom = asDom(bodyHtml('[bad](javascript:alert(1)) [data](data:text/html,x) [ok](https://example.com/a?b=1&c=2) see https://example.org/x.', 'markdown')!);
  const links = [...dom.querySelectorAll('a')];
  expect(links.map(a => a.getAttribute('href'))).toEqual(['https://example.com/a?b=1&c=2', 'https://example.org/x']);
  links.forEach(a => expect(a.getAttribute('rel')).toBe('noopener noreferrer'));
  expect(dom.textContent).toContain('[bad](javascript:alert(1))');
});

test('an attribute cannot be broken out of through a link address', () => {
  const dom = asDom(bodyHtml('[x](https://example.com/"onmouseover="alert(1))', 'markdown')!);
  dom.querySelectorAll('a').forEach(a => expect(a.getAttribute('onmouseover')).toBeNull());
});

test('the Markdown subset: emphasis, code, lists, quotes, headings and fenced code', () => {
  const html = markdownToHtml('# Title\n**bold** and *it* and `a<b`\n\n- one\n- two\n\n1. first\n\n> quoted\n\n```\n<raw>\n```');
  expect(html).toContain('<h3>Title</h3>');
  expect(html).toContain('<strong>bold</strong> and <em>it</em> and <code>a&lt;b</code>');
  expect(html).toContain('<ul><li>one</li><li>two</li></ul>');
  expect(html).toContain('<ol><li>first</li></ol>');
  expect(html).toContain('<blockquote>quoted</blockquote>');
  expect(html).toContain('<pre><code>&lt;raw&gt;</code></pre>');
});

test('plain text bodies are never turned into HTML', () => {
  expect(bodyHtml('<b>x</b>', 'text')).toBeNull();
});

test('quoted lines and the line that introduces them fold into one block', () => {
  expect(splitQuoted('Thanks!\n\nOn 3 May, Sam wrote:\n> first\n> second\n\nRegards')).toEqual([
    { quoted: false, text: 'Thanks!' },
    { quoted: true, text: 'On 3 May, Sam wrote:\nfirst\nsecond' },
    { quoted: false, text: 'Regards' }
  ]);
  expect(splitQuoted('No quote here')).toEqual([{ quoted: false, text: 'No quote here' }]);
});

test('long bodies start folded', () => {
  expect(isLongBody('a\n'.repeat(13), 12)).toBe(true);
  expect(isLongBody('short', 12)).toBe(false);
  expect(isLongBody('x'.repeat(1300), 12, 1200)).toBe(true);
});

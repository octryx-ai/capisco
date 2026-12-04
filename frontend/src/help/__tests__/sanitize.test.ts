import { sanitizeHelpHtml, safeHref } from '../sanitize';

const clean = (html: string) => {
  const box = document.createElement('div');
  box.innerHTML = sanitizeHelpHtml(html);
  return box;
};

describe('help HTML on the way to the screen', () => {
  it('removes scripts, event handlers and javascript: links', () => {
    const box = clean('<p onclick="x()">a<script>alert(1)</script></p><img src="/api/help/assets/abc" onerror="alert(1)"><a href="javascript:alert(1)">x</a>');
    expect(box.querySelector('script')).toBeNull();
    expect(box.querySelector('[onclick]')).toBeNull();
    expect(box.querySelector('img')?.getAttribute('onerror')).toBeNull();
    expect(box.querySelector('a')?.getAttribute('href')).toBeNull();
  });

  it('keeps only images from the help store or relative ones', () => {
    const box = clean(
      '<img src="https://evil.example/x.png" alt="a"><img src="/api/help/assets/a1b2" alt="b"><img src="/capisco/api/help/assets/c3" alt="c"><img src="data:image/png;base64,AAA" alt="d">'
    );
    expect([...box.querySelectorAll('img')].map(i => i.getAttribute('alt'))).toEqual(['b', 'c']);
  });

  it('keeps the three callouts and nothing else as a div attribute', () => {
    const box = clean('<div data-callout="warning"><p>w</p></div><div data-callout="evil" data-x="1"><p>e</p></div><div style="color:red">s</div>');
    const divs = box.querySelectorAll('div');
    expect(divs[0].getAttribute('data-callout')).toBe('warning');
    expect(divs[1].getAttribute('data-callout')).toBeNull();
    expect(divs[1].getAttribute('data-x')).toBeNull();
    expect(divs[2].getAttribute('style')).toBeNull();
  });

  it('opens https links in a new tab without an opener and leaves internal ones alone', () => {
    const box = clean('<a href="https://docs.example">d</a><a href="/help/limits" target="_blank">h</a><a href="mailto:ops@example.com">m</a>');
    const [ext, help, mail] = [...box.querySelectorAll('a')];
    expect(ext.getAttribute('target')).toBe('_blank');
    expect(ext.getAttribute('rel')).toBe('noopener noreferrer');
    expect(help.getAttribute('target')).toBeNull();
    expect(mail.getAttribute('href')).toBe('mailto:ops@example.com');
  });

  it('accepts https, mailto and relative addresses only', () => {
    expect(safeHref('https://x.example')).toBe(true);
    expect(safeHref('/help/a')).toBe(true);
    expect(safeHref('#top')).toBe(true);
    expect(safeHref('http://x.example')).toBe(false);
    expect(safeHref('//x.example')).toBe(false);
    expect(safeHref('JavaScript:alert(1)')).toBe(false);
    expect(safeHref('data:text/html,x')).toBe(false);
  });
});

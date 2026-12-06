import { escapeHtml, safeUrl, sanitizeHtml } from '../../utils/safeHtml';

export type BodyFormat = 'text' | 'markdown';

export interface BodySegment {
  quoted: boolean;
  text: string;
}

/** A line that introduces a quote in most mail programs, e.g. "On 3 May, Sam wrote:". */
const QUOTE_INTRO = /\b(wrote|writes)\s*:\s*$/i;
const QUOTED_LINE = /^\s*>/;

/**
 * The body split into own text and quoted blocks ("> " lines plus the intro line before them).
 * Quoted blocks lose their "> " markers so they read as plain text when unfolded.
 */
export const splitQuoted = (body: string): BodySegment[] => {
  const lines = String(body ?? '').replace(/\r\n?/g, '\n').split('\n');
  const segments: BodySegment[] = [];
  const push = (quoted: boolean, line: string) => {
    const last = segments[segments.length - 1];
    if (last && last.quoted === quoted) last.text += `\n${line}`;
    else segments.push({ quoted, text: line });
  };
  lines.forEach((line, i) => {
    const intro = QUOTE_INTRO.test(line) && QUOTED_LINE.test(lines[i + 1] || '');
    if (QUOTED_LINE.test(line)) push(true, line.replace(/^\s*>\s?/, ''));
    else push(intro, line);
  });
  return segments
    .map(s => ({ ...s, text: s.quoted ? s.text : s.text.replace(/^\n+|\n+$/g, '') }))
    .filter(s => s.text.trim() !== '');
};

/** Long enough to start folded: more lines or characters than the limits. */
export const isLongBody = (body: string, maxLines = 12, maxChars = 1200): boolean => {
  const text = String(body ?? '');
  return text.length > maxChars || text.split('\n').length > maxLines;
};

/** Inline Markdown on already escaped text: code, bold, italic, links and bare web addresses. */
const inline = (escaped: string): string => {
  const codes: string[] = [];
  let html = escaped.replace(/`([^`]+)`/g, (_m, code) => {
    codes.push(`<code>${code}</code>`);
    return `\u0000${codes.length - 1}\u0000`;
  });
  html = html
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
    .replace(/(^|[^\w])_([^_\s][^_]*)_(?!\w)/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (match, label, href) => {
      const url = safeUrl(href.replace(/&amp;/g, '&'));
      return url ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${label}</a>` : match;
    })
    .replace(/(^|[\s(])(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g, (_m, lead, href) => {
      const url = safeUrl(href.replace(/&amp;/g, '&'));
      return url ? `${lead}<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${href}</a>` : `${lead}${href}`;
    });
  return html.replace(/\u0000(\d+)\u0000/g, (_m, i) => codes[Number(i)]);
};

type Block = { tag: 'p' | 'ul' | 'ol' | 'blockquote' | 'pre' | 'h'; level?: number; lines: string[] };

/** Line blocks of a Markdown text: paragraphs, lists, quotes, fenced code and headings. */
const blocksOf = (source: string): Block[] => {
  const blocks: Block[] = [];
  let fence: Block | null = null;
  for (const line of source.replace(/\r\n?/g, '\n').split('\n')) {
    if (/^\s*```/.test(line)) {
      if (fence) fence = null;
      else blocks.push((fence = { tag: 'pre', lines: [] }));
      continue;
    }
    if (fence) {
      fence.lines.push(line);
      continue;
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    const tag: Block['tag'] | null = !line.trim() ? null : heading ? 'h' : /^\s*[-*+]\s+/.test(line) ? 'ul'
      : /^\s*\d+[.)]\s+/.test(line) ? 'ol' : /^\s*&gt;/.test(line) ? 'blockquote' : 'p';
    const last = blocks[blocks.length - 1];
    if (!tag) blocks.push({ tag: 'p', lines: [] });
    else if (tag === 'h') blocks.push({ tag, level: heading![1].length, lines: [heading![2]] });
    else if (last && last.tag === tag && last.lines.length) last.lines.push(line);
    else blocks.push({ tag, lines: [line] });
  }
  return blocks.filter(b => b.lines.length);
};

/** A small Markdown subset as HTML; the source is escaped first (backticks stay, they only matter inside attributes). */
export const markdownToHtml = (source: string): string =>
  blocksOf(escapeHtml(source).replace(/&#96;/g, '`'))
    .map(block => {
      if (block.tag === 'pre') return `<pre><code>${block.lines.join('\n')}</code></pre>`;
      if (block.tag === 'h') return `<h${Math.min(6, (block.level || 1) + 2)}>${inline(block.lines[0])}</h${Math.min(6, (block.level || 1) + 2)}>`;
      if (block.tag === 'ul' || block.tag === 'ol') {
        const items = block.lines.map(l => `<li>${inline(l.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, ''))}</li>`).join('');
        return `<${block.tag}>${items}</${block.tag}>`;
      }
      if (block.tag === 'blockquote') return `<blockquote>${block.lines.map(l => inline(l.replace(/^\s*&gt;\s?/, ''))).join('<br>')}</blockquote>`;
      return `<p>${block.lines.map(inline).join('<br>')}</p>`;
    })
    .join('');

/** Markdown bodies as cleaned HTML (the shared sanitiser is the second lock); plain text is never turned into HTML. */
export const bodyHtml = (body: string, format: BodyFormat): string | null =>
  format === 'markdown' ? sanitizeHtml(markdownToHtml(body)) : null;

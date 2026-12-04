/*
 * Lossless JSON <-> YAML serializer & parser tailored for Capisco App Builder
 * layout documents (containers, widgets, bindings like {{queries.x.data}},
 * and multi-line SQL queries / HTML bodies).
 *
 * JSON remains the canonical persistence format in the backend; YAML is an
 * ergonomic human-editable projection in the Studio Code tab.
 */

export class YamlParseError extends Error {
  line: number;
  constructor(message: string, line: number) {
    super(`Line ${line}: ${message}`);
    this.name = 'YamlParseError';
    this.line = line;
  }
}

const RESERVED_PLAIN = /^(?:true|false|null|~|yes|no|on|off|y|n|\.[a-z]+|[+-]?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?|0x[0-9a-fA-F]+|0o[0-7]+)$/i;

const needsQuoting = (str: string): boolean => {
  if (str.length === 0) return true;
  if (/^\s|\s$/.test(str)) return true;
  if (RESERVED_PLAIN.test(str)) return true;
  // Leading YAML indicators, templates like {{...}}, inline comments, colons, quotes, control chars
  if (/^[-?:,[\]{}#&*!|>'"%@`]/.test(str)) return true;
  if (/[:#[\]{}\t\r]/.test(str)) return true;
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(str)) return true;
  return false;
};

const formatKey = (key: string): string => {
  if (/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(key) && !RESERVED_PLAIN.test(key)) {
    return key;
  }
  return JSON.stringify(key);
};

const serializeScalar = (value: unknown, indent: number): string => {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'boolean' || typeof value === 'number') {
    return Number.isFinite(value as number) || typeof value === 'boolean' ? String(value) : 'null';
  }
  if (typeof value === 'string') {
    if (value.includes('\n')) {
      // Fall back to quoted JSON string when value has CR, is all-whitespace,
      // or contains space-only lines so round-tripping stays 100% lossless.
      if (value.includes('\r') || !value.trim() || /(^|\n) +(?=\n|$)/.test(value)) {
        return JSON.stringify(value);
      }
      let trailingNl = 0;
      for (let i = value.length - 1; i >= 0 && value[i] === '\n'; i--) {
        trailingNl++;
      }
      const chomp = trailingNl === 0 ? '-' : trailingNl === 1 ? '' : '+';
      const body = trailingNl > 0 ? value.slice(0, -1) : value;
      const bodyLines = body.split('\n');
      const firstNonEmpty = bodyLines.find((line) => line.length > 0) || '';
      const indentIndicator = firstNonEmpty.startsWith(' ') ? '2' : '';
      const pad = ' '.repeat(indent + 2);
      const lines = bodyLines.map((line) => (line.length > 0 ? `${pad}${line}` : ''));
      return `|${indentIndicator}${chomp}\n${lines.join('\n')}`;
    }
    return needsQuoting(value) ? JSON.stringify(value) : value;
  }
  return JSON.stringify(value);
};

const serializeNode = (value: unknown, indent: number): string => {
  if (value === null || value === undefined || typeof value !== 'object') {
    return serializeScalar(value, indent);
  }

  const pad = ' '.repeat(indent);

  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    return value
      .map((item) => {
        if (item !== null && typeof item === 'object' && !Array.isArray(item)) {
          const entries = Object.entries(item as Record<string, unknown>).filter(([, v]) => v !== undefined);
          if (entries.length === 0) return `${pad}- {}`;
          const [firstKey, firstVal] = entries[0];
          const firstRendered = renderEntry(firstKey, firstVal, indent + 2);
          const rest = entries.slice(1).map(([k, v]) => `${' '.repeat(indent + 2)}${renderEntry(k, v, indent + 2)}`);
          return [`${pad}- ${firstRendered}`, ...rest].join('\n');
        }
        if (Array.isArray(item)) {
          if (item.length === 0) return `${pad}- []`;
          return `${pad}-\n${serializeNode(item, indent + 2)}`;
        }
        return `${pad}- ${serializeScalar(item, indent)}`;
      })
      .join('\n');
  }

  const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined);
  if (entries.length === 0) return '{}';
  return entries
    .map(([k, v]) => `${pad}${renderEntry(k, v, indent)}`)
    .join('\n');
};

const renderEntry = (key: string, val: unknown, indent: number): string => {
  const k = formatKey(key);
  if (val !== null && typeof val === 'object') {
    if (Array.isArray(val) && val.length === 0) return `${k}: []`;
    if (!Array.isArray(val) && Object.keys(val as Record<string, unknown>).filter((x) => (val as any)[x] !== undefined).length === 0) {
      return `${k}: {}`;
    }
    return `${k}:\n${serializeNode(val, indent + 2)}`;
  }
  return `${k}: ${serializeScalar(val, indent)}`;
};

export const toYaml = (value: unknown): string => {
  if (value === null || value === undefined) return 'null\n';
  return `${serializeNode(value, 0)}\n`;
};

/* ── Parser ─────────────────────────────────────────────────────────── */

interface RawLine {
  num: number;
  raw: string;
  indent: number;
  text: string;
}

const stripInlineComment = (text: string): string => {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inDouble) {
      if (ch === '\\') { i++; continue; }
      if (ch === '"') inDouble = false;
    } else if (inSingle) {
      if (ch === "'" && text[i + 1] === "'") { i++; continue; }
      if (ch === "'") inSingle = false;
    } else {
      if (ch === '"') inDouble = true;
      else if (ch === "'") inSingle = true;
      else if (ch === '#' && (i === 0 || /\s/.test(text[i - 1]))) {
        return text.slice(0, i).trimEnd();
      }
    }
  }
  return text.trimEnd();
};

const findMappingColon = (text: string): number => {
  let inSingle = false;
  let inDouble = false;
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inDouble) {
      if (ch === '\\') { i++; continue; }
      if (ch === '"') inDouble = false;
    } else if (inSingle) {
      if (ch === "'" && text[i + 1] === "'") { i++; continue; }
      if (ch === "'") inSingle = false;
    } else {
      if (ch === '"') inDouble = true;
      else if (ch === "'") inSingle = true;
      else if (ch === '[' || ch === '{') depth++;
      else if (ch === ']' || ch === '}') depth = Math.max(0, depth - 1);
      else if (ch === ':' && depth === 0 && (i + 1 === text.length || /\s/.test(text[i + 1]))) {
        return i;
      }
    }
  }
  return -1;
};

const parseScalar = (raw: string, lineNum: number): unknown => {
  const s = stripInlineComment(raw).trim();
  if (s === '' || s === 'null' || s === '~') return null;
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (s === '[]') return [];
  if (s === '{}') return {};

  if (s.startsWith('"')) {
    try {
      return JSON.parse(s);
    } catch {
      throw new YamlParseError(`Invalid double-quoted string: ${s}`, lineNum);
    }
  }

  if (s.startsWith("'") && s.endsWith("'") && s.length >= 2) {
    return s.slice(1, -1).replace(/''/g, "'");
  }

  if ((s.startsWith('[') && s.endsWith(']')) || (s.startsWith('{') && s.endsWith('}'))) {
    try {
      return JSON.parse(s);
    } catch {
      // Fall back to lightweight YAML flow collection parsing
      return parseFlowCollection(s, lineNum);
    }
  }

  if (/^[+-]?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?$/.test(s)) {
    const n = Number(s);
    if (Number.isFinite(n)) return n;
  }

  return s;
};

const splitFlowItems = (inner: string): string[] => {
  const items: string[] = [];
  let current = '';
  let inSingle = false;
  let inDouble = false;
  let depth = 0;
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (inDouble) {
      current += ch;
      if (ch === '\\' && i + 1 < inner.length) { current += inner[++i]; continue; }
      if (ch === '"') inDouble = false;
    } else if (inSingle) {
      current += ch;
      if (ch === "'" && inner[i + 1] === "'") { current += inner[++i]; continue; }
      if (ch === "'") inSingle = false;
    } else {
      if (ch === '"') { inDouble = true; current += ch; }
      else if (ch === "'") { inSingle = true; current += ch; }
      else if (ch === '[' || ch === '{') { depth++; current += ch; }
      else if (ch === ']' || ch === '}') { depth--; current += ch; }
      else if (ch === ',' && depth === 0) {
        items.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
  }
  if (current.trim().length > 0) items.push(current.trim());
  return items;
};

const parseFlowCollection = (s: string, lineNum: number): unknown => {
  if (s.startsWith('[')) {
    const inner = s.slice(1, -1).trim();
    if (!inner) return [];
    return splitFlowItems(inner).map((item) => parseScalar(item, lineNum));
  }
  if (s.startsWith('{')) {
    const inner = s.slice(1, -1).trim();
    if (!inner) return {};
    const obj: Record<string, unknown> = {};
    for (const pair of splitFlowItems(inner)) {
      const idx = findMappingColon(pair);
      if (idx === -1) throw new YamlParseError(`Expected key: value inside flow object: ${pair}`, lineNum);
      const key = String(parseScalar(pair.slice(0, idx), lineNum));
      const val = parseScalar(pair.slice(idx + 1), lineNum);
      obj[key] = val;
    }
    return obj;
  }
  return s;
};

const parseKey = (rawKey: string, lineNum: number): string => {
  const k = rawKey.trim();
  if (k.startsWith('"')) {
    try {
      return String(JSON.parse(k));
    } catch {
      throw new YamlParseError(`Invalid quoted key: ${k}`, lineNum);
    }
  }
  if (k.startsWith("'") && k.endsWith("'") && k.length >= 2) {
    return k.slice(1, -1).replace(/''/g, "'");
  }
  return k;
};

export const fromYaml = (source: string): unknown => {
  const normalized = source.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const trimmedEof = normalized.endsWith('\n') ? normalized.slice(0, -1) : normalized;
  const rawLines = trimmedEof.split('\n');
  const lines: RawLine[] = rawLines.map((raw, idx) => {
    const match = raw.match(/^( *)/);
    const indent = match ? match[1].length : 0;
    return { num: idx + 1, raw, indent, text: raw.slice(indent) };
  });

  let pos = 0;

  const skipEmpty = () => {
    while (pos < lines.length) {
      const t = lines[pos].text.trim();
      if (t === '' || t.startsWith('#') || t === '---' || t === '...') {
        pos++;
      } else {
        break;
      }
    }
  };

  const BLOCK_HEADER_RE = /^[|>](?:[1-9][+-]?|[+-]?[1-9]?)$/;

  const readBlockScalar = (header: string, parentIndent: number): string => {
    const style = header[0]; // '|' or '>'
    const chomp = header.includes('-') ? 'strip' : header.includes('+') ? 'keep' : 'clip';
    const explicitIndentMatch = header.match(/([1-9])/);
    const collected: string[] = [];
    let blockIndent: number | null = explicitIndentMatch
      ? parentIndent + Number(explicitIndentMatch[1])
      : null;

    while (pos < lines.length) {
      const line = lines[pos];
      if (line.raw.trim() === '') {
        collected.push('');
        pos++;
        continue;
      }
      if (line.indent <= parentIndent) break;
      if (blockIndent === null) blockIndent = line.indent;
      if (line.indent < blockIndent) break;
      collected.push(line.raw.slice(blockIndent));
      pos++;
    }

    // Remove trailing empty lines before applying chomping
    let trailingBlanks = 0;
    while (collected.length > 0 && collected[collected.length - 1] === '') {
      collected.pop();
      trailingBlanks++;
    }

    let joined: string;
    if (style === '>') {
      joined = collected.reduce((acc, cur, idx) => {
        if (idx === 0) return cur;
        if (cur === '' || collected[idx - 1] === '') return `${acc}\n${cur}`;
        return `${acc} ${cur}`;
      }, '');
    } else {
      joined = collected.join('\n');
    }

    if (chomp === 'strip') return joined;
    if (chomp === 'keep') {
      if (collected.length === 0) return '\n'.repeat(trailingBlanks);
      return `${joined}\n${'\n'.repeat(trailingBlanks)}`;
    }
    return collected.length > 0 ? `${joined}\n` : '';
  };

  const parseBlock = (expectedIndent: number): unknown => {
    skipEmpty();
    if (pos >= lines.length) return null;
    const current = lines[pos];
    if (current.indent < expectedIndent) return null;

    const clean = stripInlineComment(current.text);
    if (clean === '-' || clean.startsWith('- ')) {
      return parseSequence(current.indent);
    }
    if (findMappingColon(current.text) !== -1) {
      return parseMapping(current.indent);
    }
    pos++;
    return parseScalar(current.text, current.num);
  };

  const parseSequence = (seqIndent: number): unknown[] => {
    const arr: unknown[] = [];
    while (pos < lines.length) {
      skipEmpty();
      if (pos >= lines.length) break;
      const line = lines[pos];
      if (line.indent < seqIndent) break;
      if (line.indent > seqIndent) {
        throw new YamlParseError('Unexpected indentation inside list', line.num);
      }
      if (!(line.text === '-' || line.text.startsWith('- '))) break;

      const rest = line.text.length > 2 ? line.text.slice(2) : '';
      const trimmedRest = stripInlineComment(rest).trim();
      pos++;

      if (trimmedRest === '') {
        skipEmpty();
        if (pos < lines.length && lines[pos].indent > seqIndent) {
          arr.push(parseBlock(lines[pos].indent));
        } else {
          arr.push(null);
        }
        continue;
      }

      if (BLOCK_HEADER_RE.test(trimmedRest)) {
        arr.push(readBlockScalar(trimmedRest, seqIndent));
        continue;
      }

      const colonIdx = findMappingColon(rest);
      if (colonIdx !== -1 && !trimmedRest.startsWith('{') && !trimmedRest.startsWith('[')) {
        // Inline mapping entry starting on the `- ` line (e.g. `- id: card-1`)
        const itemIndent = seqIndent + 2;
        const obj: Record<string, unknown> = {};
        const key = parseKey(rest.slice(0, colonIdx), line.num);
        const valStr = rest.slice(colonIdx + 1).trim();
        obj[key] = parseMappingValue(valStr, itemIndent, line.num);
        // Read any sibling keys at itemIndent
        parseMappingInto(obj, itemIndent);
        arr.push(obj);
        continue;
      }

      arr.push(parseScalar(rest, line.num));
    }
    return arr;
  };

  const parseMappingValue = (valStr: string, parentIndent: number, lineNum: number): unknown => {
    const cleanVal = stripInlineComment(valStr).trim();
    if (BLOCK_HEADER_RE.test(cleanVal)) {
      return readBlockScalar(cleanVal, parentIndent);
    }
    if (cleanVal === '') {
      skipEmpty();
      if (pos < lines.length && lines[pos].indent > parentIndent) {
        return parseBlock(lines[pos].indent);
      }
      return null;
    }
    return parseScalar(valStr, lineNum);
  };

  const parseMappingInto = (obj: Record<string, unknown>, mapIndent: number) => {
    while (pos < lines.length) {
      skipEmpty();
      if (pos >= lines.length) break;
      const line = lines[pos];
      if (line.indent < mapIndent) break;
      if (line.indent > mapIndent) {
        throw new YamlParseError('Unexpected indentation inside object', line.num);
      }
      if (line.text === '-' || line.text.startsWith('- ')) break;

      const colonIdx = findMappingColon(line.text);
      if (colonIdx === -1) {
        throw new YamlParseError(`Expected "key: value" mapping entry, got: ${line.text}`, line.num);
      }
      const key = parseKey(line.text.slice(0, colonIdx), line.num);
      const valStr = line.text.slice(colonIdx + 1);
      pos++;
      obj[key] = parseMappingValue(valStr, mapIndent, line.num);
    }
  };

  const parseMapping = (mapIndent: number): Record<string, unknown> => {
    const obj: Record<string, unknown> = {};
    parseMappingInto(obj, mapIndent);
    return obj;
  };

  skipEmpty();
  if (pos >= lines.length) return {};
  return parseBlock(lines[pos].indent);
};

import { fromYaml, toYaml, YamlParseError } from '../../../utils/layoutYaml';

export type CodeFormat = 'json' | 'yaml';

export interface ValidationResult {
  ok: boolean;
  parsed?: Record<string, any>;
  error?: string;
  line?: number;
}

export const extractJsonErrorLine = (raw: string, errMessage: string): number | undefined => {
  const lineMatch = errMessage.match(/line\s+(\d+)/i);
  if (lineMatch) return Number(lineMatch[1]);
  const posMatch = errMessage.match(/position\s+(\d+)/i);
  if (posMatch) {
    const pos = Number(posMatch[1]);
    return raw.slice(0, pos).split('\n').length;
  }
  return undefined;
};

export const validateDocument = (raw: string, format: CodeFormat): ValidationResult => {
  try {
    const parsed = format === 'yaml' ? fromYaml(raw) : JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Root layout must be an object.', line: 1 };
    }
    const doc = parsed as Record<string, any>;
    if (doc.containers !== undefined && !Array.isArray(doc.containers)) {
      return { ok: false, error: '"containers" must be a list/array.', line: 1 };
    }
    if (doc.settings !== undefined && (typeof doc.settings !== 'object' || Array.isArray(doc.settings))) {
      return { ok: false, error: '"settings" must be an object.', line: 1 };
    }
    return { ok: true, parsed: doc };
  } catch (err: any) {
    if (err instanceof YamlParseError) {
      return { ok: false, error: err.message, line: err.line };
    }
    const msg = err?.message || `Invalid ${format.toUpperCase()} syntax.`;
    return {
      ok: false,
      error: msg,
      line: format === 'json' ? extractJsonErrorLine(raw, msg) : undefined
    };
  }
};

export const serializeDocument = (obj: unknown, format: CodeFormat): string => {
  return format === 'yaml' ? toYaml(obj) : JSON.stringify(obj, null, 2);
};

/**
 * A small expression language for bindings and conditions, evaluated without eval: no assignments, no functions, only
 * listed calls. It supports literals, scope names, member access, unary, arithmetic, comparison and logical operators,
 * nullish coalescing and the conditional operator.
 */

type Token = { kind: 'num' | 'str' | 'name' | 'op'; value: string };

const OPERATORS = ['===', '!==', '?.', '??', '==', '!=', '<=', '>=', '&&', '||',
  '<', '>', '+', '-', '*', '/', '%', '!', '?', ':', '.', ',', '(', ')', '[', ']'];

const tokenize = (source: string): Token[] => {
  const tokens: Token[] = [];
  let i = 0;
  while (i < source.length) {
    const ch = source[i];
    if (/\s/.test(ch)) { i++; continue; }
    const num = /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(source.slice(i));
    if (num && !(ch === '.' && tokens.length && tokens[tokens.length - 1].kind === 'name')) {
      tokens.push({ kind: 'num', value: num[0] }); i += num[0].length; continue;
    }
    if (ch === '"' || ch === "'") {
      let j = i + 1; let text = '';
      while (j < source.length && source[j] !== ch) {
        if (source[j] === '\\' && j + 1 < source.length) {
          const next = source[j + 1];
          text += next === 'n' ? '\n' : next === 't' ? '\t' : next;
          j += 2;
        } else {
          text += source[j++];
        }
      }
      if (j >= source.length) throw new Error('Unterminated string');
      tokens.push({ kind: 'str', value: text }); i = j + 1; continue;
    }
    const name = /^[A-Za-z_$][\w$]*/.exec(source.slice(i));
    if (name) { tokens.push({ kind: 'name', value: name[0] }); i += name[0].length; continue; }
    // "?." followed by a digit is a conditional with a number ("a ?.5 : 1"), not optional chaining.
    const op = OPERATORS.find(o => source.startsWith(o, i) && !(o === '?.' && /\d/.test(source[i + 2] || '')));
    if (!op) throw new Error(`Unexpected character "${ch}"`);
    tokens.push({ kind: 'op', value: op }); i += op.length;
  }
  return tokens;
};

/** Properties that would lead from data to code or to the prototype chain. */
const BLOCKED = new Set(['constructor', '__proto__', 'prototype', '__defineGetter__', '__defineSetter__',
  '__lookupGetter__', '__lookupSetter__']);

const STRING_METHODS = ['toUpperCase', 'toLowerCase', 'trim', 'trimStart', 'trimEnd', 'includes', 'startsWith',
  'endsWith', 'slice', 'substring', 'indexOf', 'lastIndexOf', 'split', 'padStart', 'padEnd', 'charAt', 'at',
  'toString', 'toLocaleUpperCase', 'toLocaleLowerCase', 'localeCompare', 'replaceAll', 'replace', 'concat', 'repeat'];
const NUMBER_METHODS = ['toFixed', 'toPrecision', 'toString', 'toLocaleString'];
const ARRAY_METHODS = ['includes', 'indexOf', 'lastIndexOf', 'join', 'slice', 'at', 'concat', 'toString'];

/** The built-in a call may reach: only these, never a function found in the data. */
const builtinMethod = (target: unknown, name: string): ((...a: unknown[]) => unknown) | null => {
  if (typeof target === 'string' && STRING_METHODS.includes(name)) return (String.prototype as any)[name];
  if (typeof target === 'number' && NUMBER_METHODS.includes(name)) return (Number.prototype as any)[name];
  if (typeof target === 'boolean' && name === 'toString') return Boolean.prototype.toString;
  if (Array.isArray(target) && ARRAY_METHODS.includes(name)) return (Array.prototype as any)[name];
  return null;
};

const plainKeys = (o: unknown) => (o && typeof o === 'object' ? Object.keys(o) : []);
const GLOBALS: Record<string, Record<string, (...a: any[]) => unknown> | ((...a: any[]) => unknown)> = {
  Object: { keys: plainKeys, values: (o: unknown) => (o && typeof o === 'object' ? Object.values(o) : []) },
  Array: { isArray: (a: unknown) => Array.isArray(a) },
  Math: { round: Math.round, floor: Math.floor, ceil: Math.ceil, abs: Math.abs, min: Math.min, max: Math.max },
  JSON: { stringify: (v: unknown) => JSON.stringify(v) },
  Number: (v: unknown) => Number(v), String: (v: unknown) => String(v), Boolean: (v: unknown) => Boolean(v),
  parseInt: (v: unknown, r?: number) => parseInt(String(v), r), parseFloat: (v: unknown) => parseFloat(String(v)),
  isNaN: (v: unknown) => isNaN(Number(v))
};

const member = (target: any, key: unknown): unknown => {
  if (target === null || target === undefined) throw new TypeError(`Cannot read "${String(key)}" of ${target}`);
  const name = String(key);
  if (BLOCKED.has(name)) return undefined;
  if (typeof target === 'string' && name === 'length') return target.length;
  if (typeof target !== 'object') return undefined;
  return Object.prototype.hasOwnProperty.call(target, name) || (Array.isArray(target) && name === 'length')
    ? target[name] : undefined;
};

/* A reference that a call can use: the receiver and the member name, or a listed global. */
type Ref = { value: unknown; receiver?: unknown; name?: string; global?: (...a: unknown[]) => unknown };
const SHORT = Symbol('short-circuit');

class Parser {
  private pos = 0;
  constructor(private tokens: Token[], private scope: Record<string, unknown>) {}

  private peek(value?: string) {
    const t = this.tokens[this.pos];
    return t && t.kind === 'op' && (value === undefined || t.value === value) ? t : null;
  }
  private take(value: string) {
    if (!this.peek(value)) throw new Error(`Expected "${value}"`);
    this.pos++;
  }

  parse(): unknown {
    const value = this.conditional();
    if (this.pos < this.tokens.length) throw new Error(`Unexpected "${this.tokens[this.pos].value}"`);
    return value;
  }

  private conditional(): unknown {
    const test = this.binary(0);
    if (!this.peek('?')) return test;
    this.pos++;
    const yes = this.conditional();
    this.take(':');
    const no = this.conditional();
    return test ? yes : no;
  }

  private static LEVELS = [['??'], ['||'], ['&&'], ['==', '!=', '===', '!=='], ['<', '<=', '>', '>='], ['+', '-'], ['*', '/', '%']];

  private binary(level: number): unknown {
    if (level >= Parser.LEVELS.length) return this.unary();
    let left = this.binary(level + 1);
    let op;
    while ((op = this.tokens[this.pos]) && op.kind === 'op' && Parser.LEVELS[level].includes(op.value)) {
      this.pos++;
      const right = this.binary(level + 1);
      left = apply(op.value, left, right);
    }
    return left;
  }

  private unary(): unknown {
    if (this.peek('!')) { this.pos++; return !this.unary(); }
    if (this.peek('-')) { this.pos++; return -(this.unary() as number); }
    if (this.peek('+')) { this.pos++; return +(this.unary() as number); }
    const ref = this.postfix();
    return ref.value === SHORT ? undefined : ref.value;
  }

  private postfix(): Ref {
    let ref = this.primary();
    for (;;) {
      const optional = !!this.peek('?.');
      if (optional || this.peek('.')) {
        this.pos++;
        if (this.peek('(') || this.peek('[')) { ref = this.index(ref, optional); continue; }
        const t = this.tokens[this.pos++];
        if (!t || t.kind !== 'name') throw new Error('Expected a property name');
        ref = this.access(ref, t.value, optional);
      } else if (this.peek('[')) {
        ref = this.index(ref, false);
      } else if (this.peek('(')) {
        ref = this.call(ref);
      } else {
        return ref;
      }
    }
  }

  private index(ref: Ref, optional: boolean): Ref {
    if (this.peek('(')) return this.call(ref);
    this.take('[');
    const key = this.conditional();
    this.take(']');
    return this.access(ref, key, optional);
  }

  private access(ref: Ref, key: unknown, optional: boolean): Ref {
    if (ref.value === SHORT || (optional && (ref.value === null || ref.value === undefined))) return { value: SHORT };
    const global = typeof ref.value === 'object' && ref.value && (Object.values(GLOBALS) as unknown[]).includes(ref.value)
      ? (ref.value as any)[String(key)] : undefined;
    if (typeof global === 'function') return { value: undefined, global };
    return { value: member(ref.value, key), receiver: ref.value, name: String(key) };
  }

  private call(ref: Ref): Ref {
    this.take('(');
    const args: unknown[] = [];
    while (!this.peek(')')) {
      args.push(this.conditional());
      if (!this.peek(')')) this.take(',');
    }
    this.take(')');
    if (ref.value === SHORT) return ref;
    if (ref.global) return { value: ref.global(...args) };
    const fn = ref.name !== undefined ? builtinMethod(ref.receiver, ref.name) : null;
    if (!fn) throw new Error(`"${ref.name ?? 'value'}" cannot be called here`);
    return { value: fn.apply(ref.receiver, args) };
  }

  private primary(): Ref {
    const t = this.tokens[this.pos++];
    if (!t) throw new Error('Unexpected end of expression');
    if (t.kind === 'num') return { value: Number(t.value) };
    if (t.kind === 'str') return { value: t.value };
    if (t.kind === 'name') {
      const literals: Record<string, unknown> = { true: true, false: false, null: null, undefined: undefined };
      if (t.value in literals) return { value: literals[t.value] };
      if (Object.prototype.hasOwnProperty.call(this.scope, t.value)) return { value: this.scope[t.value] };
      const global = GLOBALS[t.value];
      if (typeof global === 'function') return { value: undefined, global };
      if (global) return { value: global };
      throw new ReferenceError(`${t.value} is not defined`);
    }
    if (t.value === '(') { const v = this.conditional(); this.take(')'); return { value: v }; }
    if (t.value === '[') {
      const items: unknown[] = [];
      while (!this.peek(']')) { items.push(this.conditional()); if (!this.peek(']')) this.take(','); }
      this.take(']');
      return { value: items };
    }
    throw new Error(`Unexpected "${t.value}"`);
  }
}

const apply = (op: string, a: any, b: any): unknown => {
  switch (op) {
    case '??': return a ?? b;
    case '||': return a || b;
    case '&&': return a && b;
    case '==': return a == b;
    case '!=': return a != b;
    case '===': return a === b;
    case '!==': return a !== b;
    case '<': return a < b;
    case '<=': return a <= b;
    case '>': return a > b;
    case '>=': return a >= b;
    case '+': return a + b;
    case '-': return a - b;
    case '*': return a * b;
    case '/': return a / b;
    case '%': return a % b;
    default: throw new Error(`Unknown operator ${op}`);
  }
};

/** Evaluates one expression against the named values in scope; throws on syntax errors and unknown names. */
export const evaluateSafeExpression = (expression: string, scope: Record<string, unknown>): unknown =>
  new Parser(tokenize(expression), scope).parse();

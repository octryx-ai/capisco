/**
 * Reads what the i18n tests compare: the translation calls in the sources (via the TypeScript parser, to see their
 * arguments) and the English seed that ships with the backend.
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import ts from 'typescript';

/** Everything the user can be shown lives under src/. */
const SOURCE_ROOT = resolve(process.cwd(), 'src');

/** Module bundles write their keys into the same seed; absent module directories are fine, unreadable ones fail. */
const MODULE_ROOTS = (): string[] => {
  const modules = resolve(process.cwd(), '..', 'modules');
  if (!existsSync(modules)) return [];
  return readdirSync(modules, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => join(modules, entry.name, 'frontend', 'src'))
    .filter(existsSync);
};

/** The backend's seed directory (override: CAPISCO_I18N_SEED_DIR); a missing seed fails instead of skipping. */
export const seedDirectory = (): string =>
  process.env.CAPISCO_I18N_SEED_DIR ||
  resolve(process.cwd(), '..', 'backend', 'src', 'main', 'resources', 'i18n');

/** English seed rows of all namespaces in one map (i18n/en/<namespace>/<area>.json); i18n.js merges `core` too. */
export const seedTranslations = (language: 'en' = 'en'): Record<string, string> => {
  const root = join(seedDirectory(), language);
  if (!existsSync(root)) {
    throw new Error(
      `Seed directory not found: ${root}\n` +
      'The i18n checks read the seed that ships with the backend; set CAPISCO_I18N_SEED_DIR to its i18n resource directory.'
    );
  }
  const texts: Record<string, string> = {};
  for (const namespace of readdirSync(root).sort()) {
    for (const file of readdirSync(join(root, namespace)).filter(f => f.endsWith('.json')).sort()) {
      Object.assign(texts, JSON.parse(readFileSync(join(root, namespace, file), 'utf8')));
    }
  }
  return texts;
};

/** Source files a user-facing text can come from. Tests and typings are not. */
const sourceFiles = (): string[] => {
  const found: string[] = [];
  const walk = (directory: string): void => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const full = join(directory, entry.name);
      if (entry.isDirectory()) {
        if (!/^(node_modules|__tests__|__mocks__)$/.test(entry.name)) walk(full);
      } else if (/\.(tsx?|jsx?)$/.test(entry.name) && !/\.(test|spec)\.|\.d\.ts$/.test(entry.name)) {
        found.push(full);
      }
    }
  };
  walk(SOURCE_ROOT);
  MODULE_ROOTS().forEach(walk);
  return found;
};

/**
 * Legacy from Create React App: many .js files contain JSX. They are parsed as
 * JSX, otherwise every second file would break off at the first tag.
 */
const scriptKind = (file: string): ts.ScriptKind =>
  file.endsWith('.tsx') ? ts.ScriptKind.TSX
    : file.endsWith('.ts') ? ts.ScriptKind.TS
      : ts.ScriptKind.JSX;

/**
 * Option names i18next reads itself. They are settings of the call, not values
 * for a placeholder - `count` is both and therefore counts as supplied.
 */
const I18NEXT_OPTIONS = new Set([
  'defaultValue', 'context', 'ns', 'lng', 'lngs', 'fallbackLng', 'replace',
  'interpolation', 'returnObjects', 'skipInterpolation', 'keySeparator', 'nsSeparator'
]);

/** One t()/translate() call with a key that is fixed in the source. */
export interface LiteralCall {
  key: string;
  /** English default of the call, or null when it passes none. */
  defaultValue: string | null;
  /** Names the call supplies for interpolation. */
  supplied: Set<string>;
  where: string;
}

/** One call whose key is only assembled while the program runs. */
export interface RuntimeCall {
  /** Static beginning of a template literal, e.g. "palette.type." - else null. */
  prefix: string | null;
  /** Source text of the key expression, for the failure message. */
  expression: string;
  hasDefault: boolean;
  where: string;
}

export interface Corpus {
  files: number;
  literal: LiteralCall[];
  runtime: RuntimeCall[];
}

/**
 * Every `t`/`translate` call (also `i18n.t(...)`) in the frontend sources.
 * A key that is a conditional between two fixed texts counts as two fixed keys.
 */
export const translationCorpus = (): Corpus => {
  const files = sourceFiles();
  const literal: LiteralCall[] = [];
  const runtime: RuntimeCall[] = [];

  for (const file of files) {
    const source = ts.createSourceFile(
      file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, scriptKind(file)
    );
    const shortName = relative(SOURCE_ROOT, file);

    const visit = (node: ts.Node): void => {
      if (ts.isCallExpression(node)) {
        const callee = node.expression;
        const name = ts.isIdentifier(callee) ? callee.text
          : ts.isPropertyAccessExpression(callee) ? callee.name.text : '';
        const first = node.arguments[0];
        if ((name === 't' || name === 'translate') && first) {
          const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
          const where = `${shortName}:${line + 1}`;

          // The remaining arguments carry the English default and the values.
          // Both call shapes appear: t(key, { defaultValue, ...values }) and
          // translate(key, 'default', { ...values }).
          let defaultValue: string | null = null;
          const supplied = new Set<string>();
          for (const argument of node.arguments.slice(1)) {
            if (ts.isStringLiteral(argument) || ts.isNoSubstitutionTemplateLiteral(argument)) {
              if (defaultValue === null) defaultValue = argument.text;
            } else if (ts.isObjectLiteralExpression(argument)) {
              for (const property of argument.properties) {
                if (!property.name) continue;
                const propertyName = property.name.getText(source).replace(/['"]/g, '');
                if (propertyName === 'defaultValue' && ts.isPropertyAssignment(property)
                    && (ts.isStringLiteral(property.initializer)
                        || ts.isNoSubstitutionTemplateLiteral(property.initializer))) {
                  defaultValue = property.initializer.text;
                } else if (!I18NEXT_OPTIONS.has(propertyName)) {
                  supplied.add(propertyName);
                }
                if (propertyName === 'count') supplied.add('count');
              }
            }
          }
          const hasDefault = defaultValue !== null
            || node.arguments.slice(1).some(a => ts.isObjectLiteralExpression(a)
              && a.properties.some(p => !!p.name
                && p.name.getText(source).replace(/['"]/g, '') === 'defaultValue'));

          const takeKey = (expression: ts.Node): boolean => {
            if (ts.isStringLiteral(expression) || ts.isNoSubstitutionTemplateLiteral(expression)) {
              literal.push({ key: expression.text, defaultValue, supplied, where });
              return true;
            }
            if (ts.isConditionalExpression(expression)) {
              return takeKey(expression.whenTrue) && takeKey(expression.whenFalse);
            }
            return false;
          };

          if (!takeKey(first)) {
            runtime.push({
              prefix: ts.isTemplateExpression(first) ? first.head.text : null,
              expression: first.getText(source).slice(0, 80),
              hasDefault,
              where
            });
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }

  return { files: files.length, literal, runtime };
};

/** The `{{name}}` placeholders of a text; the older single brace is not interpolation (see i18nPlaceholders.test.ts). */
export const placeholdersOf = (text: string): string[] =>
  [...new Set([...String(text).matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map(match => match[1]))].sort();

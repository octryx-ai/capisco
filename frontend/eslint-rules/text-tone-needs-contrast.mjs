/**
 * ESLint rule: an unprefixed `text-<colour>-<shade>` on an element with text must reach 3:1 on white; the tone values
 * are read from tailwind.config.js so the rule follows the palette. Variants, icon-only elements, classes with their
 * own dark background and runtime-assembled class names are not judged (unclear cases take an eslint-disable-next-line
 * with a reason).
 */

import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

/** The lightest surface the application paints. Anything lighter does not exist. */
const LIGHTEST_SURFACE = [255, 255, 255];

/**
 * The floor is 3:1, the bar for any visible thing, so a tone below it is wrong whatever it paints. Tones between 3:1
 * and 4.5:1 are a judgement for review, not for a rule.
 */
const REQUIRED_RATIO = 3;

const hexToRgb = (hex) => {
  const value = hex.replace('#', '');
  const full = value.length === 3 ? value.split('').map(c => c + c).join('') : value;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  return [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16));
};

const relativeLuminance = ([r, g, b]) => {
  const [rs, gs, bs] = [r, g, b].map(channel => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
};

const contrast = (a, b) => {
  const [la, lb] = [relativeLuminance(a), relativeLuminance(b)];
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

/**
 * Every `text-*` token of the project's palette that cannot reach the standard
 * on white. Read from tailwind.config.js, not written down here: a changed
 * palette has to change the rule, otherwise this would be the stale copy the
 * comment above warns about.
 */
let bannedTones = null;
const banned = () => {
  if (bannedTones) return bannedTones;
  bannedTones = new Map();
  let palette;
  try {
    const resolveConfig = require('tailwindcss/resolveConfig');
    palette = resolveConfig(require(process.cwd() + '/tailwind.config.js')).theme.colors;
  } catch {
    return bannedTones; // no config readable: the rule stays silent rather than guessing
  }
  for (const [name, shades] of Object.entries(palette)) {
    if (typeof shades !== 'object' || shades === null) continue;
    for (const [shade, hex] of Object.entries(shades)) {
      if (typeof hex !== 'string') continue;
      const rgb = hexToRgb(hex);
      if (!rgb) continue;
      const ratio = contrast(rgb, LIGHTEST_SURFACE);
      if (ratio < REQUIRED_RATIO) bannedTones.set(`text-${name}-${shade}`, { hex, ratio });
    }
  }
  return bannedTones;
};

/** A background dark enough that the calculation against white does not apply. */
const DARK_BACKGROUND = /(^|\s)bg-(?:black|(?:\w+)-(?:[6-9]00|950))(?=\s|$)/;

/** Class tokens of a string, without any that carry a variant prefix. */
const bareTokens = (text) =>
  String(text).split(/\s+/).filter(token => token && !token.includes(':'));

/**
 * Whether the element carries text of its own: an icon is a component, or a wrapper whose only child is one. Anything
 * else counts as text, because it can be.
 */
/** SVG is a drawing, never a line of text - no matter what sits inside it. */
const GRAPHIC_ELEMENTS = new Set(['svg', 'path', 'circle', 'rect', 'line', 'polygon', 'g']);

/** `<Search/>`, `<step.icon/>`, `<Lucide.Check/>`: a component, i.e. an icon here. */
const isComponent = (name) => {
  if (!name) return false;
  if (name.type === 'JSXIdentifier') return /^[A-Z]/.test(name.name);
  if (name.type === 'JSXMemberExpression') return true;
  return false;
};

/** Is this expression nothing but components - `{open ? <Down/> : <Right/>}`? */
const onlyComponents = (expression) => {
  if (!expression) return false;
  if (expression.type === 'JSXElement') return isComponent(expression.openingElement?.name);
  if (expression.type === 'ConditionalExpression') {
    return onlyComponents(expression.consequent) && onlyComponents(expression.alternate);
  }
  if (expression.type === 'LogicalExpression') return onlyComponents(expression.right);
  return false;
};

/**
 * Whether the element carries text of its own: an icon is a component, a wrapper whose only child is one, or an inline
 * <svg>. Anything else counts as text, because it can be.
 */
const carriesText = (attribute) => {
  // className -> JSXOpeningElement -> JSXElement, which is the one with children.
  const element = attribute.parent;
  const tag = element?.name;
  if (tag?.type === 'JSXIdentifier' && GRAPHIC_ELEMENTS.has(tag.name)) return false;
  const children = element?.parent?.children;
  if (!children || children.length === 0) return false;
  return children.some(child => {
    if (child.type === 'JSXText') return child.value.trim().length > 0;
    if (child.type === 'JSXExpressionContainer') return !onlyComponents(child.expression);
    if (child.type === 'JSXElement') {
      const name = child.openingElement?.name;
      if (name?.type === 'JSXIdentifier' && GRAPHIC_ELEMENTS.has(name.name)) return false;
      return !isComponent(name);
    }
    return false;
  });
};

export default {
  meta: {
    type: 'problem',
    docs: { description: 'A text tone has to be readable on the lightest surface' },
    schema: [],
    messages: {
      tooPale:
        '"{{token}}" is {{hex}} and reaches only {{ratio}}:1 on white - below 3:1, ' +
        'which is the floor for anything visible at all. Use a darker step ' +
        '(index.css lightens it again in dark mode, so no dark: variant is needed). ' +
        'If the tone paints something that carries no meaning, disable this line ' +
        'with a reason.'
    }
  },
  create(context) {
    const tones = banned();
    if (tones.size === 0) return {};

    const report = (node, text, element) => {
      const tokens = bareTokens(text);
      if (tokens.some(token => DARK_BACKGROUND.test(token))) return;
      if (DARK_BACKGROUND.test(String(text))) return;
      for (const token of tokens) {
        const hit = tones.get(token);
        if (!hit) continue;
        if (!carriesText(element)) return;
        context.report({
          node,
          messageId: 'tooPale',
          data: { token, hex: hit.hex, ratio: hit.ratio.toFixed(2) }
        });
        return;
      }
    };

    /** Walks the shapes a className is written in; anything else is left alone. */
    const walk = (node, element) => {
      if (!node) return;
      if (node.type === 'Literal' && typeof node.value === 'string') {
        report(node, node.value, element);
      } else if (node.type === 'TemplateLiteral') {
        node.quasis.forEach(part => report(part, part.value.cooked ?? '', element));
        node.expressions.forEach(expression => walk(expression, element));
      } else if (node.type === 'ConditionalExpression') {
        walk(node.consequent, element);
        walk(node.alternate, element);
      } else if (node.type === 'LogicalExpression') {
        walk(node.left, element);
        walk(node.right, element);
      }
    };

    return {
      JSXAttribute(node) {
        if (node.name?.name !== 'className') return;
        const value = node.value;
        if (!value) return;
        if (value.type === 'Literal') walk(value, node);
        else if (value.type === 'JSXExpressionContainer') walk(value.expression, node);
      }
    };
  }
};

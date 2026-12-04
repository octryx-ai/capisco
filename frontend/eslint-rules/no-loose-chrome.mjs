/**
 * ESLint rule: outside src/components/ui no shadow-*, no `uppercase tracking-wider` headers and no rounded-lg/xl/2xl
 * (the house radius is --apb-radius; rounded-md and rounded-full stay allowed). Use the primitives (Panel, Dialog,
 * Table, TH) or add the new case there; a genuine one-off disables the line with a reason.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FORBIDDEN_RADIUS = /\brounded-(lg|xl|2xl|3xl)\b/;
/*
 * The house table density: a header, a body row and a compact row for a nested table. These three paddings are the
 * whole vocabulary.
 */
const CELL_PADDING = /\bpx-\d[\d.]* py-\d[\d.]*\b/;
const ALLOWED_CELL = new Set(['px-4 py-2', 'px-4 py-2.5', 'px-3 py-1.5']);
const SHADOW = /\bshadow(-(sm|md|lg|xl|2xl))?\b(?!-)/;
/*
 * The rhythm between blocks (mb/mt/gap/space-y) on five steps; padding inside a control is governed by the density rule
 * above. mt-0.5 stays allowed as optical alignment of an icon on a text baseline.
 */
const RHYTHM = /\b(mb|mt|gap|space-y)-(\d(?:\.\d)?)\b/g;
const RHYTHM_OK = new Set(['0', '1', '2', '3', '4', '6']);
/*
 * The house palette is parsed from tailwind.config.js and index.css instead of being repeated here. A colour added
 * there is accepted by the rule; nowhere else.
 */
const HOUSE_HEX = (() => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const set = new Set(['#ffffff', '#000000', '#fff', '#000']);
  for (const file of ['../tailwind.config.js', '../src/index.css']) {
    try {
      const text = readFileSync(path.join(here, file), 'utf8');
      for (const m of text.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) set.add(m[0].toLowerCase());
    } catch {
      /* a missing file must not turn the rule into a wall of errors */
    }
  }
  return set;
})();
/*
 * The colour families the house owns: gray/slate for structure and text, blue as the accent, green/red/amber (yellow
 * maps to amber) for states, node-* and accent-* as the six-hue categorical palette. Any other Tailwind family is a
 * colour nobody chose.
 */
const HOUSE_FAMILY = /^(gray|slate|blue|green|red|amber|yellow|white|black|transparent|current|inherit|node-(flow|data|io|control|people|logic)|accent-[1-6])$/;
// border-t-, divide-x-, ring-offset- and friends sit between the property
// and the family, so they have to be skipped rather than read as one.
const COLOUR_VARIANTS = '(?:dark:|hover:|focus:|group-hover:|focus-visible:|disabled:|active:)*';
const COLOUR_UTILITIES = '(?:bg|text|border|ring|divide|from|to|via|placeholder|decoration|outline|fill|stroke|accent|caret|shadow)';
const COLOUR = new RegExp(`\\b${COLOUR_VARIANTS}${COLOUR_UTILITIES}(?:-(?:t|r|b|l|x|y|s|e|offset))?-([a-z]+(?:-[a-z0-9]+)*?)-(?:50|\\d00|950)\\b`, 'g');

export default {
  meta: {
    type: 'problem',
    docs: { description: 'Keep shadows, caps headers and large radius inside the primitives' },
    schema: [],
    messages: {
      shadow:
        'A surface lying still does not cast a shadow - "{{cls}}". Use Panel from components/ui, ' +
        'or Dialog if it genuinely floats. If this one really has to, disable this line with a reason.',
      caps: 'Letterspaced capitals are the signature of an enterprise suite from 2016. Use TH from ' + 'components/ui, which sets the house header tone.',
      density:
        'A table cell uses one of three paddings - "px-4 py-2" for a header, "px-4 py-2.5" for a ' +
        'row, "px-3 py-1.5" when compact. "{{cls}}" is a fourth. Use TD or TH from components/ui, ' +
        'or one of the three. A cell that is genuinely different (an empty state, an inline ' +
        'editor) disables this line with a reason.',
      radius: 'The house radius is 6px (--apb-radius) - "{{cls}}" is 8px or more and reads as an app. ' + 'Use rounded-md, or a primitive.',
      inlineRadius:
        'A radius is one of two named values - var(--apb-radius) for a container, ' +
        'var(--apb-radius-sm) for a control - not "{{cls}}". 613 places had typed 4px and 34 ' +
        'had typed 8px, which is how a product ends up with three corner rounds. Round stays ' +
        'round: 50%, 999px and 0 are fine, because there the shape is the meaning.',
      inlineType:
        'The type scale has five steps - 11, 12, 14, 16, 18 - and "{{cls}}" is not one of them. ' +
        '240 places had typed 13px next to 14px, which is not a decision, it is two people ' +
        'typing what looked right. Use the nearest step.',
      rhythm:
        '"{{cls}}" is not a step of the rhythm. The space between blocks is 4, 8, 12, 16 or 24 ' +
        '- mb/mt/gap/space-y of 1, 2, 3, 4 or 6. Padding inside a control is a different ' +
        'question and not this rule. An icon nudged 2px onto a text baseline is optical ' +
        'alignment: mt-0.5 is fine.',
      palette:
        '"{{cls}}" is not a house colour. The palette is gray/slate for structure, blue for the ' +
        'accent, green/red/amber for the four states, and node-*/accent-1..6 when the point is ' +
        'only that these are different categories. A hue outside it is one nobody chose - say ' +
        'what it means and use the family that means it.'
    }
  },
  create(context) {
    const file = context.filename || context.getFilename();
    // The primitives are where form is decided. Everywhere else consumes it.
    if (file.replace(/\\/g, '/').includes('/src/components/ui/')) {
      return {};
    }
    /*
     * The same palette, radius and scale rules applied to inline styles. The App Builder modules write style={{ ... }}
     * instead of classes, so className checks alone would miss them.
     */
    const RADIUS_OK = /^(var\(--apb-radius(-sm)?\)|50%|999px|0|0px)$/;
    const TYPE_OK = new Set(['11px', '12px', '14px', '16px', '18px', '24px', '48px']); // the scale in index.css
    const checkStyleProperty = node => {
      const key = node.key && (node.key.name || node.key.value);
      if (!key || !node.value || node.value.type !== 'Literal') return;
      const value = String(node.value.value);
      if (key === 'borderRadius') {
        // a per-corner value is four values; each part is checked on its own
        const parts = (/^\d+(\.\d+)?$/.test(value.trim()) ? `${value.trim()}px` : value.trim()).split(/\s+/);
        if (parts.some(p => !RADIUS_OK.test(p))) {
          context.report({ node, messageId: 'inlineRadius', data: { cls: value } });
        }
      }
      // fontSize: 13 and fontSize: '13px' are the same statement
      const asPx = /^\d+(\.\d+)?$/.test(value) ? `${value}px` : value;
      if (key === 'fontSize' && /^\d/.test(asPx) && !/(em|rem|%)$/.test(asPx) && !TYPE_OK.has(asPx)) {
        context.report({ node, messageId: 'inlineType', data: { cls: value } });
      }
      if (
        (key === 'color' || key === 'backgroundColor' || key === 'borderColor') &&
        /^#[0-9a-fA-F]{3,8}$/.test(value.trim()) &&
        !HOUSE_HEX.has(value.trim().toLowerCase())
      ) {
        // a literal outside the palette walks past the remap entirely
        context.report({ node, messageId: 'palette', data: { cls: value } });
      }
    };

    const check = (node, value, tag) => {
      if (typeof value !== 'string') return;
      if ((tag === 'td' || tag === 'th') && CELL_PADDING.test(value)) {
        const found = value.match(CELL_PADDING)[0];
        if (!ALLOWED_CELL.has(found)) {
          context.report({ node, messageId: 'density', data: { cls: found } });
        }
      }
      if (SHADOW.test(value)) {
        context.report({ node, messageId: 'shadow', data: { cls: value.match(SHADOW)[0] } });
      }
      if (value.includes('uppercase') && value.includes('tracking-wider')) {
        context.report({ node, messageId: 'caps' });
      }
      if (FORBIDDEN_RADIUS.test(value)) {
        context.report({ node, messageId: 'radius', data: { cls: value.match(FORBIDDEN_RADIUS)[0] } });
      }
      RHYTHM.lastIndex = 0;
      for (let m = RHYTHM.exec(value); m; m = RHYTHM.exec(value)) {
        // the optical nudge, and only for mt
        if (m[2] === '0.5' && m[1] === 'mt') continue;
        if (!RHYTHM_OK.has(m[2])) {
          context.report({ node, messageId: 'rhythm', data: { cls: m[0] } });
        }
      }
      COLOUR.lastIndex = 0;
      for (let m = COLOUR.exec(value); m; m = COLOUR.exec(value)) {
        if (!HOUSE_FAMILY.test(m[1])) {
          context.report({ node, messageId: 'palette', data: { cls: m[0] } });
        }
      }
    };
    return {
      Property: checkStyleProperty,
      JSXAttribute(node) {
        const name = node.name && node.name.name;
        if (name !== 'className' && name !== 'class') return;
        const v = node.value;
        if (!v) return;
        /*
         * className can also be a function - Headless UI passes the state in and
         * lets the caller return the classes. Six shadows on selected tabs hid
         * there until somebody grepped for them by hand, so the walk below goes
         * into arrow bodies as well.
         */
        const tag = node.parent && node.parent.name && node.parent.name.name;
        if (v.type === 'Literal') check(v, v.value, tag);
        if (v.type === 'JSXExpressionContainer') {
          // template strings and plain strings inside class={...}
          const walk = n => {
            if (!n) return;
            if (n.type === 'Literal') check(n, n.value, tag);
            if (n.type === 'TemplateLiteral') {
              n.quasis.forEach(q => check(q, q.value.raw, tag));
              // Template literal expressions are walked too, because the classes that change live in their branches.
              n.expressions.forEach(walk);
            }
            if (n.type === 'ConditionalExpression') {
              walk(n.consequent);
              walk(n.alternate);
            }
            if (n.type === 'LogicalExpression') {
              walk(n.left);
              walk(n.right);
            }
            if (n.type === 'BinaryExpression') {
              walk(n.left);
              walk(n.right);
            }
            if (n.type === 'ArrowFunctionExpression') {
              walk(n.body);
            }
            if (n.type === 'BlockStatement') {
              n.body.forEach(walk);
            }
            if (n.type === 'ReturnStatement') {
              walk(n.argument);
            }
            if (n.type === 'CallExpression') {
              (n.arguments || []).forEach(walk);
            }
            if (n.type === 'ArrayExpression') {
              (n.elements || []).forEach(walk);
            }
          };
          walk(v.expression);
        }
      }
    };
  }
};

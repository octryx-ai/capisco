/**
 * ESLint rule: whoever sets a FIXED background colour in a style object also sets the text colour, otherwise dark mode
 * inherits near-white text on a light surface. Theme variables, transparent/inherit/none and data-driven values are not
 * reported; pure graphics without text take an eslint-disable-next-line with a reason.
 */

const BACKGROUND = new Set(['backgroundColor', 'background']);
const NOT_A_SURFACE = new Set(['transparent', 'inherit', 'none', 'initial', 'unset', 'currentColor']);

/** Does the value carry a fixed, visible colour? */
const isFixedColor = (text) => {
  if (typeof text !== 'string') return false;
  // Everything inside var(--...) follows the theme - including the fallback.
  const withoutVar = text.replace(/var\([^)]*\)/g, '');
  if (/#[0-9a-fA-F]{3,8}/.test(withoutVar)) return true;
  const words = withoutVar.match(/[a-zA-Z]+/g) || [];
  return words.some(w => !NOT_A_SURFACE.has(w) && COLOR_NAMES.has(w.toLowerCase()));
};

// Only the names that really occur in the code base - a complete list of all
// CSS colour names would also catch words like "red" inside identifiers.
const COLOR_NAMES = new Set(['white', 'black', 'red', 'green', 'blue', 'yellow', 'orange', 'gray', 'grey', 'silver', 'lightgray', 'lightgrey', 'whitesmoke']);

/** The source text of a value, as far as it can be determined statically. */
const valueText = (node, source) => {
  if (!node) return null;
  if (node.type === 'Literal') return String(node.value);
  if (node.type === 'TemplateLiteral' || node.type === 'ConditionalExpression' ||
      node.type === 'LogicalExpression') {
    return source.getText(node);
  }
  return null; // variable, function call, member: cannot be judged
};

export default {
  meta: {
    type: 'problem',
    docs: { description: 'Whoever sets the background sets the text colour' },
    schema: [],
    messages: {
      missingTextColor:
        'Background "{{value}}" without a text colour. In dark mode the text ' +
        'inherits --apb-text (nearly white) and becomes unreadable on a light ' +
        "background. Either use backgroundColor: 'var(--apb-surface, …)', or add " +
        'color: as well (for meaning-carrying light tones TEXT_ON_TONE from ' +
        'utils/surface).'
    }
  },
  create(context) {
    const source = context.sourceCode ?? context.getSourceCode();

    const check = (object) => {
      let bg = null;
      let hasTextColor = false;
      let hasSpread = false;
      for (const prop of object.properties) {
        if (prop.type === 'SpreadElement' || prop.type === 'ExperimentalSpreadProperty') {
          hasSpread = true;
          continue;
        }
        if (prop.type !== 'Property' || prop.computed) continue;
        const name = prop.key.type === 'Identifier' ? prop.key.name
          : prop.key.type === 'Literal' ? String(prop.key.value) : null;
        if (!name) continue;
        if (name === 'color') hasTextColor = true;
        if (BACKGROUND.has(name)) bg = prop;
      }
      if (!bg || hasTextColor) return;
      // A spread can bring the text colour along (e.g. ...inputStyle). When in
      // doubt stay silent: a broken colour choice would be worse than a missed
      // place.
      if (hasSpread) return;

      const text = valueText(bg.value, source);
      if (!text || !isFixedColor(text)) return;
      context.report({
        node: bg,
        messageId: 'missingTextColor',
        data: { value: text.replace(/\s+/g, ' ').slice(0, 60) }
      });
    };

    return {
      // style={{ ... }}
      JSXAttribute(node) {
        if (node.name?.name !== 'style') return;
        const value = node.value;
        if (value?.type !== 'JSXExpressionContainer') return;
        if (value.expression?.type !== 'ObjectExpression') return;
        check(value.expression);
      },
      // const x: React.CSSProperties = { ... }
      VariableDeclarator(node) {
        const annotation = node.id?.typeAnnotation?.typeAnnotation;
        const name = annotation?.typeName;
        const text = name
          ? (name.type === 'Identifier' ? name.name : source.getText(name))
          : null;
        if (!text || !/CSSProperties$/.test(text)) return;
        if (node.init?.type !== 'ObjectExpression') return;
        check(node.init);
      }
    };
  }
};

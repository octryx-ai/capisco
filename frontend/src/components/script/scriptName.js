/**
 * The script name rule, same as the server's ScriptNameRule: scripts are JavaScript, so a name has no extension or ".js".
 * A trailing dot-segment counts as an extension only when it starts with a letter, so "Fee rule v1.2" stays valid.
 */
const EXTENSION = /\.([A-Za-z][A-Za-z0-9]{0,9})$/;

/** The refused extension (lower case, without the dot), or null when the name is fine. */
export const foreignExtension = (name) => {
  if (typeof name !== 'string') return null;
  const m = EXTENSION.exec(name.trim());
  if (!m) return null;
  const ext = m[1].toLowerCase();
  return ext === 'js' ? null : ext;
};

export const isJavaScriptName = (name) => foreignExtension(name) === null;

/** The sentence to show under a name field, or null. `translate(key, fallback)` is optional. */
export const scriptNameError = (name, translate) => {
  const ext = foreignExtension(name);
  if (!ext) return null;
  const tr = typeof translate === 'function' ? translate : (_k, fallback) => fallback;
  return tr(
    'componentProps.script.name.notJavaScript',
    'Scripts are JavaScript: use no extension or ".js" (not ".{ext}").'
  ).replace('{ext}', ext);
};

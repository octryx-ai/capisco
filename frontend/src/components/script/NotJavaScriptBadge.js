import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { isJavaScriptName, scriptNameError } from './scriptName';

/*
 * A name stored before the name rule (e.g. "test.py") still loads, but says
 * that it is wrong, so an admin can rename or delete it.
 */
export const NotJavaScriptBadge = ({ name, translate, fit = false }) => (isJavaScriptName(name) ? null : (
  <span
    className={`cx-badge cx-badge--warn cx-badge--sm ${fit ? 'cx-badge--fit' : 'shrink-0'}`}
    title={scriptNameError(name, translate) || undefined}
  >
    <AlertTriangle size={10} aria-hidden="true" className="shrink-0" />
    <span className="cx-badge__text">{translate('componentProps.script.name.notJavaScriptBadge', 'not a JavaScript name')}</span>
  </span>
));

export default NotJavaScriptBadge;

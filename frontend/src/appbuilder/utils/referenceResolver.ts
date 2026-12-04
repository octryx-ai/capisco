/**
 * Reference Resolution Engine
 *
 * Resolves {{...}} references in:
 * - {{variables.name}} - Globale Variablen
 * - {{components.id.property}} - Component States
 * - {{queries.id.data}} - Query Results
 * - {{globals.theme}} - Global System Values
 */

import type { GlobalStateSnapshot } from '../store/slices/globalStateSlice';
import { evaluateSafeExpression } from './safeExpression';

// Regex for the {{...}} syntax
const REFERENCE_REGEX = /\{\{([^}]+)\}\}/g;

/**
 * Check if string contains references
 */
export function hasReferences(value: any): boolean {
  if (typeof value !== 'string') {
    return false;
  }
  return REFERENCE_REGEX.test(value);
}

/**
 * Parse all references from a string
 *
 * @param code - String with {{...}} references
 * @returns Array of reference strings (without {{ }})
 */
export function parseReferences(code: string): string[] {
  const references: string[] = [];
  const regex = new RegExp(REFERENCE_REGEX);
  let match;

  while ((match = regex.exec(code)) !== null) {
    references.push(match[1].trim());
  }

  return references;
}

/**
 * Resolve single reference path
 *
 * @param path - Reference path (e.g. 'variables.userName')
 * @param globalState - Global state snapshot
 * @returns Resolved value
 */
export function resolveReference(path: string, globalState: GlobalStateSnapshot): any {
  const parts = path.split('.');

  if (parts.length === 0) {
    return undefined;
  }

  const rootKey = parts[0];

  switch (rootKey) {
    case 'variables':
      // {{variables.userName}}
      return resolveVariablePath(parts.slice(1), globalState.variables);

    case 'components':
      // {{components.button1.isClicked}}
      if (parts.length < 2) {
        return undefined;
      }
      const componentId = parts[1];
      const componentState = globalState.componentStates[componentId];
      if (!componentState) {
        return undefined;
      }
      return resolveVariablePath(parts.slice(2), componentState);

    case 'queries':
      // {{queries.fetchUsers.data}}
      if (parts.length < 2) {
        return undefined;
      }
      const queryId = parts[1];
      const queryState = globalState.queryStates[queryId];
      if (!queryState) {
        return undefined;
      }
      return resolveVariablePath(parts.slice(2), queryState);

    case 'globals':
      // {{globals.theme}}
      return resolveVariablePath(parts.slice(1), globalState.globals);

    default:
      console.warn(`[ReferenceResolver] Unknown root key: ${rootKey}`);
      return undefined;
  }
}

/**
 * Resolve nested property path
 *
 * @param parts - Property path parts
 * @param obj - Object to resolve from
 * @returns Resolved value
 */
function resolveVariablePath(parts: string[], obj: any): any {
  let current = obj;

  for (const part of parts) {
    if (current === null || current === undefined) {
      return undefined;
    }

    // Handle array access (e.g. data[0])
    const arrayMatch = part.match(/^(\w+)\[(\d+)\]$/);
    if (arrayMatch) {
      const [, key, index] = arrayMatch;
      current = current[key];
      if (Array.isArray(current)) {
        current = current[parseInt(index, 10)];
      } else {
        return undefined;
      }
      continue;
    }

    current = current[part];
  }

  return current;
}

/**
 * Resolve all references in a string
 *
 * @param code - String with {{...}} references
 * @param globalState - Global state snapshot
 * @returns Resolved string
 */
export function resolveString(code: string, globalState: GlobalStateSnapshot): string {
  if (typeof code !== 'string') {
    return code;
  }

  return code.replace(REFERENCE_REGEX, (match, refPath) => {
    const trimmedPath = refPath.trim();
    const value = resolveReference(trimmedPath, globalState);

    // Convert value to string
    if (value === undefined || value === null) {
      return '';
    }

    if (typeof value === 'object') {
      return JSON.stringify(value);
    }

    return String(value);
  });
}

/**
 * Resolve value (can be string with references, or direct value)
 *
 * @param value - Value to resolve
 * @param globalState - Global state snapshot
 * @returns Resolved value
 */
export function resolveValue(value: any, globalState: GlobalStateSnapshot): any {
  // If string with single reference and nothing else, return the actual value
  // e.g. "{{variables.count}}" -> 5 (number)
  if (typeof value === 'string') {
    const trimmed = value.trim();
    const match = trimmed.match(/^\{\{([^}]+)\}\}$/);
    if (match) {
      // Single reference, return actual value (preserve type)
      return resolveReference(match[1].trim(), globalState);
    }

    // Multiple references or mixed, resolve as string
    if (hasReferences(value)) {
      return resolveString(value, globalState);
    }
  }

  // Not a string or no references, return as-is
  return value;
}

/**
 * Evaluates a condition such as "{{variables.count}} > 0" or "{{variables.count > 0}}" against the global state
 * snapshot. References are evaluated as values by safeExpression and never spliced into code.
 */
export function evaluateCondition(condition: string, globalState: GlobalStateSnapshot): boolean {
  try {
    const expression = String(condition)
      // '{{a.b}}' compared as text: the reference's value as a string.
      .replace(/(['"])\{\{\s*([^{}]+?)\s*\}\}\1/g, (_m, _q, inner) => `String((${inner}) ?? '')`)
      .replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (_m, inner) => `(${inner})`);
    const scope = {
      variables: globalState?.variables ?? {},
      components: globalState?.componentStates ?? {},
      queries: globalState?.queryStates ?? {},
      globals: globalState?.globals ?? {}
    };
    return Boolean(evaluateSafeExpression(expression, scope));
  } catch (error) {
    console.error('[ReferenceResolver] Error evaluating condition:', condition, error);
    return false;
  }
}

/**
 * Resolve object with references (recursive)
 *
 * @param obj - Object with potential references
 * @param globalState - Global state snapshot
 * @returns Resolved object
 */
export function resolveObject(obj: any, globalState: GlobalStateSnapshot): any {
  if (obj === null || obj === undefined) {
    return obj;
  }

  if (Array.isArray(obj)) {
    return obj.map((item) => resolveObject(item, globalState));
  }

  if (typeof obj === 'object') {
    const resolved: any = {};
    for (const key in obj) {
      if (obj.hasOwnProperty(key)) {
        resolved[key] = resolveObject(obj[key], globalState);
      }
    }
    return resolved;
  }

  if (typeof obj === 'string' && hasReferences(obj)) {
    return resolveValue(obj, globalState);
  }

  return obj;
}

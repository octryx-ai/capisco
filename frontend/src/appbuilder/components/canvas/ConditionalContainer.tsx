import React from 'react';
import { resolveBindingString, useBindingContext } from '../../utils/binding';

/** Falsy results of a visibleWhen binding. */
export const isShown = (value: unknown): boolean => {
  if (value === undefined || value === null || value === false || value === 0) return false;
  const text = String(value).trim();
  return text !== '' && text !== 'false' && text !== '0' && text !== 'null' && text !== 'undefined';
};

/**
 * Container.visibleWhen: shows a container only while a binding over page
 * queries, parameters and variables is truthy - e.g. an empty state only when a
 * query has no rows, or an order card only when an order is selected. Pages
 * build "only when …" sections from ordinary containers instead of composites.
 */
export const ConditionalContainer: React.FC<{ when: string; children: React.ReactNode }> = ({ when, children }) => {
  const ctx = useBindingContext();
  const value = when.includes('{{') ? resolveBindingString(when, ctx) : when;
  return isShown(value) ? <>{children}</> : null;
};

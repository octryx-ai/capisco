/**
 * The central input-field rule in index.css must match every text-like input, including inputs without a type attribute
 * and url/tel/date/time. The test reads the selector from index.css and runs real elements against it with
 * Element.matches.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import colors from 'tailwindcss/colors';
import { contrastRatio } from '../appbuilder/utils/contrast';
import { readStylesheet } from './support/readStylesheet';

const css = readStylesheet('index.css');

/** The standard for body text. */
const STANDARD = 4.5;

/**
 * The rule's selector, exactly as it stands in index.css.
 *
 * We look for the rule that applies `@apply ... dark:bg-gray-900 ...` to input
 * fields - recognisable by the `input` in the selector.
 */
const selectorFromCss = (): string => {
  const match = css.match(/\n\s*(:where\(\s*input[\s\S]*?\))\s*\{\s*@apply/);
  if (!match) throw new Error('rule for input fields not found in index.css');
  return match[1].replace(/\s+/g, ' ').trim();
};

/** Builds an element and asks whether the selector matches it. */
const matches = (selector: string, tag: string, type?: string): boolean => {
  const el = document.createElement(tag);
  if (type !== undefined) el.setAttribute('type', type);
  return el.matches(selector);
};

/**
 * All types that are a text field - including those HTML got later. Exactly
 * this list grows, which is why it is NOT written out in the selector.
 */
const TEXT_LIKE = [
  'text', 'email', 'password', 'number', 'search',
  'url', 'tel', 'date', 'time', 'datetime-local', 'month', 'week'
];

/**
 * The kinds WITHOUT text-field character. This list is closed - HTML knows no
 * others - and that is why it stands in the selector.
 */
const NOT_A_TEXT_FIELD = [
  'checkbox', 'radio', 'range', 'color', 'file',
  'submit', 'button', 'reset', 'image', 'hidden'
];

describe('the central rule for input fields', () => {
  const selector = selectorFromCss();

  it('matches an input WITHOUT a type - the finding itself', () => {
    expect(matches(selector, 'input')).toBe(true);
  });

  it.each(TEXT_LIKE)('matches input[type=%s]', (type) => {
    expect(matches(selector, 'input', type)).toBe(true);
  });

  it('matches select and textarea', () => {
    expect(matches(selector, 'select')).toBe(true);
    expect(matches(selector, 'textarea')).toBe(true);
  });

  it.each(NOT_A_TEXT_FIELD)('leaves input[type=%s] alone', (type) => {
    expect(matches(selector, 'input', type)).toBe(false);
  });

  /**
   * The reason the rule is not written as a list: a list cannot know a future
   * type. The invented type here stands for exactly that case - a browser that
   * does not know it treats it as a text field anyway.
   */
  it('also matches a type that does not exist yet today', () => {
    expect(matches(selector, 'input', 'future-text-kind')).toBe(true);
  });

  /**
   * :where() keeps the selector at zero specificity, so a hand-written bg-gray-100 still wins. The rule should fill in
   * a missing background, never override a decision.
   */
  it('weighs nothing: the whole selector sits inside :where()', () => {
    expect(selector.startsWith(':where(')).toBe(true);
    // No part may sit outside - otherwise the rule counts again.
    expect(selector.endsWith(')')).toBe(true);
    expect(selector.slice(1).includes(':where(')).toBe(false);
  });
});

describe("the rule's colours carry in both modes", () => {
  /**
   * The dark background does NOT come from `dark:bg-gray-900` itself: the
   * surface table further down in index.css maps it onto --dark-page. What is
   * checked is the value that really applies - read from that same table.
   */
  const darkPage = (): string => {
    const m = css.match(/--dark-page:\s*(#[0-9a-f]{6})/i);
    if (!m) throw new Error('--dark-page not found in index.css');
    return m[1];
  };

  it('light mode: gray-900 on white', () => {
    expect(contrastRatio(colors.gray[900], '#ffffff')).toBeGreaterThanOrEqual(STANDARD);
  });

  it('dark mode: gray-100 on the page surface', () => {
    expect(contrastRatio(colors.gray[100], darkPage())).toBeGreaterThanOrEqual(STANDARD);
  });
});

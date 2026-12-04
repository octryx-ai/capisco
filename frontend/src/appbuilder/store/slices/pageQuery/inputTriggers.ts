import type { PageQueryDef } from './pageQueryDef';
import { templateOf } from './queryTriggers';

/** The input names a query binds via ${input.<name>}. */
export const inputDependenciesOf = (def: PageQueryDef): string[] =>
  [...templateOf(def).matchAll(/\$\{([^}]+)\}/g)].map(match=>match[1].trim()).filter(value=>value.startsWith('input.')).map(value=>value.slice(6));

/** True when inputMinChars is set and one bound input is shorter than it (the query then shows empty instead of running). */
export const inputsBelowMinimum = (def: PageQueryDef, dependencies: string[]): boolean => {
  const minimum=Math.max(0,Math.min(50,Number(def.inputMinChars)||0));
  const inputs=(window as any).appBuilderActionInputs || {};
  return Boolean(minimum) && dependencies.some(name=>String(inputs[name] ?? '').trim().length<minimum);
};

/** The debounce before an input change reruns the query: 0..2000 ms, default 250. */
export const inputDebounceOf = (def: PageQueryDef): number => {
  const raw=Number(def.inputDebounceMs ?? 250);
  return Number.isFinite(raw)?Math.max(0,Math.min(2000,Math.round(raw))):250;
};

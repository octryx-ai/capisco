import type { StringListFormatting } from './types';

const toAlphabetSequence = (index: number): string => {
  let value = '';
  let current = index;

  while (current >= 0) {
    value = String.fromCharCode(97 + (current % 26)) + value;
    current = Math.floor(current / 26) - 1;
  }

  return value;
};

export const getBulletSymbolForIndex = (index: number, config?: StringListFormatting): string | null => {
  if (config?.showBullet === false) {
    return null;
  }

  const symbol = config?.bulletSymbol ?? '▪';
  if (!symbol || symbol.trim().length === 0) {
    return null;
  }

  let result = symbol;

  if (result.includes('{index}')) {
    result = result.replace(/\{index\}/gi, `${index + 1}`);
  }

  if (result.includes('{letter}')) {
    result = result.replace(/\{letter\}/gi, toAlphabetSequence(index));
  }

  return result;
};

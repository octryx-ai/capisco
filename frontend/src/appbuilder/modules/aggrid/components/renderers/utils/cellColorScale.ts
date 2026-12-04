const clamp = (value: number, min: number, max: number): number => {
  if (!Number.isFinite(value)) return min;
  return Math.min(Math.max(value, min), max);
};

const parseHexChannel = (hex: string) => parseInt(hex, 16);

const normalizeHex = (hex: string): string | null => {
  if (!hex) return null;
  const sanitized = hex.replace('#', '').trim();
  if (sanitized.length === 3) {
    return sanitized
      .split('')
      .map((char) => `${char}${char}`)
      .join('');
  }
  if (sanitized.length === 6) {
    return sanitized;
  }
  return null;
};

const hexToRgb = (hex: string, fallback: [number, number, number]): [number, number, number] => {
  const normalized = normalizeHex(hex);
  if (!normalized) return fallback;

  return [
    parseHexChannel(normalized.substring(0, 2)),
    parseHexChannel(normalized.substring(2, 4)),
    parseHexChannel(normalized.substring(4, 6))
  ];
};

const interpolateColor = (startColor: string, endColor: string, ratio: number): string => {
  const start = hexToRgb(startColor, [34, 197, 94]);
  const end = hexToRgb(endColor, [239, 68, 68]);
  const clampedRatio = clamp(ratio, 0, 1);

  const channel = (index: number) =>
    Math.round(start[index] + (end[index] - start[index]) * clampedRatio);

  return `rgb(${channel(0)}, ${channel(1)}, ${channel(2)})`;
};

const relativeLuminance = ([r, g, b]: [number, number, number]): number => {
  const normalize = (value: number) => {
    const channel = value / 255;
    return channel <= 0.03928 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
  };

  const [nr, ng, nb] = [normalize(r), normalize(g), normalize(b)];
  return 0.2126 * nr + 0.7152 * ng + 0.0722 * nb;
};

const rgbStringToTuple = (color: string): [number, number, number] | null => {
  const match = color.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
  if (!match) return null;
  return [parseInt(match[1], 10), parseInt(match[2], 10), parseInt(match[3], 10)];
};

const getReadableTextColor = (color: string): string => {
  const rgb = rgbStringToTuple(color) ?? hexToRgb(color, [34, 197, 94]);
  const luminance = relativeLuminance(rgb);
  return luminance > 0.5 ? '#16181d' : '#ffffff';
};

export {
  clamp,
  hexToRgb,
  interpolateColor,
  getReadableTextColor
};

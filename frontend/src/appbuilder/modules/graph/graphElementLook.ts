import { svgDataUrl } from '../../icons/builtinIcons';

export interface ElementLook {
  data: Record<string, unknown>;
  image: boolean;
  icon: boolean;
  focus: boolean;
  glow?: boolean;
  status?: boolean;
  badge?: string;
  bundle?: boolean;
}

/** Pictures that many nodes share (glyph strokes, status marks, round flags): built once per key. */
const pictureCache = new Map<string, string>();
export const cachedPicture = (key: string, make: () => string): string => {
  let url = pictureCache.get(key);
  if (!url) {
    url = svgDataUrl(make());
    if (pictureCache.size > 2000) pictureCache.clear();
    pictureCache.set(key, url);
  }
  return url;
};

import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

/** Reads a stylesheet with its local @import files inlined in cascade order. */
export function readStylesheet(relativeToSrc: string): string {
  const inline = (file: string): string =>
    readFileSync(file, 'utf8').replace(/@import\s+['"](\.[^'"]+)['"];?/g, (_m, path: string) =>
      inline(join(dirname(file), path)));
  return inline(join(resolve(process.cwd(), 'src'), relativeToSrc));
}

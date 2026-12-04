export interface JsonDiffLine {
  type: 'unchanged' | 'added' | 'removed';
  content: string;
  lineNumber?: number;
}

const CONTEXT_LINES = 2;

/** Line-by-line diff of two JSON documents (pretty-printed), reduced to the changes plus two lines of context. */
export const jsonLineDiff = (oldJson: string, newJson: string): JsonDiffLine[] => {
  const oldLines = JSON.stringify(JSON.parse(oldJson), null, 2).split('\n');
  const newLines = JSON.stringify(JSON.parse(newJson), null, 2).split('\n');
  const diffLines: JsonDiffLine[] = [];
  const maxLines = Math.max(oldLines.length, newLines.length);

  for (let i = 0; i < maxLines; i++) {
    const oldLine = oldLines[i];
    const newLine = newLines[i];
    if (oldLine === newLine) {
      if (oldLine !== undefined) {
        diffLines.push({ type: 'unchanged', content: oldLine, lineNumber: i + 1 });
      }
    } else {
      if (oldLine !== undefined) {
        diffLines.push({ type: 'removed', content: oldLine, lineNumber: i + 1 });
      }
      if (newLine !== undefined) {
        diffLines.push({ type: 'added', content: newLine, lineNumber: i + 1 });
      }
    }
  }

  const filteredDiff: JsonDiffLine[] = [];
  const addContext = (j: number) => {
    if (diffLines[j].type === 'unchanged' && !filteredDiff.some(l => l.lineNumber === diffLines[j].lineNumber)) {
      filteredDiff.push(diffLines[j]);
    }
  };
  for (let i = 0; i < diffLines.length; i++) {
    const line = diffLines[i];
    if (line.type === 'unchanged') continue;
    for (let j = Math.max(0, i - CONTEXT_LINES); j < i; j++) addContext(j);
    filteredDiff.push(line);
    for (let j = i + 1; j <= Math.min(diffLines.length - 1, i + CONTEXT_LINES); j++) addContext(j);
  }
  return filteredDiff;
};

/** Every line of a JSON document marked as added, for a page that has no saved version yet. */
export const jsonAllAdded = (json: string): JsonDiffLine[] =>
  JSON.stringify(JSON.parse(json), null, 2).split('\n').map((line, index) => ({
    type: 'added' as const,
    content: line,
    lineNumber: index + 1
  }));

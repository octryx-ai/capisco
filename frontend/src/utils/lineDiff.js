/**
 * Utility functions for calculating and displaying code differences
 */

/**
 * Calculate line-by-line differences between two text contents
 * @param {string} oldContent - The original content
 * @param {string} newContent - The modified content
 * @returns {Object} Object containing arrays of line differences for both contents
 */
export const calculateLineDiff = (oldContent, newContent) => {
  const oldLines = oldContent.split('\n');
  const newLines = newContent.split('\n');
  
  // Initialize result arrays
  const oldResult = [];
  const newResult = [];
  
  // Create a map of line frequencies in both files
  const oldLineFreq = new Map();
  const newLineFreq = new Map();
  
  // Count occurrences of each line in old content
  oldLines.forEach(line => {
    oldLineFreq.set(line, (oldLineFreq.get(line) || 0) + 1);
  });
  
  // Count occurrences of each line in new content
  newLines.forEach(line => {
    newLineFreq.set(line, (newLineFreq.get(line) || 0) + 1);
  });
  
  // Process old content - mark lines that are missing or have fewer occurrences in new content
  oldLines.forEach((line, index) => {
    const oldCount = oldLineFreq.get(line);
    const newCount = newLineFreq.get(line) || 0;
    
    if (newCount < oldCount) {
      // This line has been removed or appears fewer times in new content
      oldResult.push({
        content: line,
        type: 'deletion',
        lineNumber: index + 1
      });
      
      // Decrement the count since we've processed this line
      oldLineFreq.set(line, oldLineFreq.get(line) - 1);
    } else {
      // This line is unchanged
      oldResult.push({
        content: line,
        type: 'unchanged',
        lineNumber: index + 1
      });
    }
  });
  
  // Process new content - mark lines that are new or have more occurrences than in old content
  newLines.forEach((line, index) => {
    const oldCount = oldLineFreq.get(line) || 0;
    const newCount = newLineFreq.get(line);
    
    if (oldCount < newCount) {
      // This line has been added or appears more times in new content
      newResult.push({
        content: line,
        type: 'addition',
        lineNumber: index + 1
      });
      
      // Decrement the count since we've processed this line
      newLineFreq.set(line, newLineFreq.get(line) - 1);
    } else {
      // This line is unchanged
      newResult.push({
        content: line,
        type: 'unchanged',
        lineNumber: index + 1
      });
    }
  });
  
  return {
    oldContent: oldResult,
    newContent: newResult
  };
};

/**
 * Creates an enhanced unified diff representation
 * @param {string} oldContent - The original content
 * @param {string} newContent - The modified content
 * @returns {string} Formatted unified diff
 */
export const createUnifiedDiff = (oldContent, newContent) => {
  const { oldContent: oldDiff, newContent: newDiff } = calculateLineDiff(oldContent, newContent);
  
  // Build a unified diff representation
  let unified = [];
  
  // Add header
  unified.push('--- Original');
  unified.push('+++ Modified');
  
  // Process line diffs and create unified format
  let hunkLines = [];
  let currentHunk = null;
  
  // Process old content first (deletions)
  oldDiff.forEach(line => {
    if (line.type === 'deletion') {
      hunkLines.push(`- ${line.content}`);
    }
  });
  
  // Then process new content (additions)
  newDiff.forEach(line => {
    if (line.type === 'addition') {
      hunkLines.push(`+ ${line.content}`);
    }
  });
  
  // Then process unchanged lines (context)
  oldDiff.forEach(line => {
    if (line.type === 'unchanged') {
      hunkLines.push(`  ${line.content}`);
    }
  });
  
  // Add all hunks to the unified diff
  if (hunkLines.length > 0) {
    unified.push(`@@ -1,${oldDiff.length} +1,${newDiff.length} @@`);
    unified = unified.concat(hunkLines);
  }
  
  return unified.join('\n');
};

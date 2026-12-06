const TYPESCRIPT_TEMPLATE = `// TypeScript script
// "input" holds the run's variables (in a workflow input.<node id> is a step's result).
// Answer with return { ... } or set "output"; each key becomes a run variable.

interface ProcessedResult {
  processed: boolean;
  result: number | null;
  timestamp: string;
}

try {
  // Example transformation
  const inputData: number = input.data;
  
  const result: ProcessedResult = {
    processed: true,
    result: inputData ? inputData * 2 : null,
    timestamp: new Date().toISOString()
  };
  
  output = result;
} catch (error) {
  console.log("Error processing data:", error);
  output = { error: error.message };
}`;

const JAVASCRIPT_TEMPLATE = `// JavaScript script
// "input" holds the run's variables (in a workflow input.<node id> is a step's result).
// Answer with return { ... } or set "output"; each key becomes a run variable.

try {
  // Example transformation
  output = {
    processed: true,
    result: input.data ? input.data * 2 : null,
    timestamp: new Date().toISOString()
  };
} catch (error) {
  console.log("Error processing data:", error);
  output = { error: error.message };
}`;

/** The starter content of a script created without content: TypeScript for 'typescript', otherwise JavaScript. */
export const getDefaultScript = (language) => (language === 'typescript' ? TYPESCRIPT_TEMPLATE : JAVASCRIPT_TEMPLATE);

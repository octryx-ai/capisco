import axios from 'axios';

/**
 * Runs a script on the backend: a stored script by id (active or draft version), otherwise the given source.
 * Failures come back as a result object, so the editor can show them like any other output.
 */
export const executeScriptOnBackend = async (scriptId, scriptContent, input, language, getBackendUrl, getApiHeaders, useDraftVersion = false) => {
  if (!getBackendUrl || !getApiHeaders) {
    throw new Error('Backend authentication functions are required');
  }
  const backendUrl = getBackendUrl();
  if (!backendUrl) {
    throw new Error('Backend URL is not available');
  }
  const url = scriptId
    ? `${backendUrl}/api/scripts/execute/${scriptId}${useDraftVersion ? '/draft' : ''}`
    : `${backendUrl}/api/scripts/execute`;
  const requestData = scriptId ? input : { script: scriptContent, input, language };
  try {
    const response = await axios.post(url, requestData, { headers: getApiHeaders() });
    if (response.data && response.data.output && !response.data.output._executedOn) {
      response.data.output._executedOn = 'backend-server';
    }
    return response.data;
  } catch (error) {
    return {
      success: false,
      error: error.response
        ? `Server error: ${error.response.status} - ${JSON.stringify(error.response.data)}`
        : `Connection error: ${error.message}`,
      output: { _executedOn: 'backend-server-error', error: error.message }
    };
  }
};

/** Names the script reads as input.name, input["name"] or input['name'], in order of appearance. */
export const detectInputVariables = (scriptContent) => {
  if (!scriptContent) return [];
  const variables = [];
  const add = (name) => {
    if (!variables.includes(name)) variables.push(name);
  };
  for (const match of scriptContent.matchAll(/input\.([a-zA-Z0-9_]+)/g)) add(match[1]);
  for (const match of scriptContent.matchAll(/input\[(["'])([a-zA-Z0-9_]+)\1\]/g)) add(match[2]);
  return variables;
};

/** The form field type a variable name suggests: date, number, boolean or text. */
export const guessVariableType = (varName) => {
  const lowerName = varName.toLowerCase();
  if (['date', 'time'].some(w => lowerName.includes(w))) return 'date';
  if (['num', 'count', 'amount', 'total', 'sum', 'price', 'age', 'qty', 'quantity'].some(w => lowerName.includes(w))) {
    return 'number';
  }
  if (['is', 'has', 'enable', 'active', 'valid', 'checked'].some(w => lowerName.includes(w))) return 'boolean';
  return 'text';
};

/** The initial form value for a variable of the guessed type. */
export const defaultInputValue = (varName) => {
  switch (guessVariableType(varName)) {
    case 'number': return 0;
    case 'boolean': return false;
    case 'date': return new Date().toISOString().split('T')[0];
    default: return '';
  }
};

/** Form values as script input: numbers and booleans converted by the guessed type. */
export const formValuesToInput = (formValues) => {
  const input = {};
  Object.entries(formValues).forEach(([key, value]) => {
    const varType = guessVariableType(key);
    if (varType === 'number' && !isNaN(parseFloat(value))) {
      input[key] = parseFloat(value);
    } else if (varType === 'boolean') {
      input[key] = value === 'true' || value === true;
    } else {
      input[key] = value;
    }
  });
  return input;
};

const TYPESCRIPT_TEMPLATE = `// TypeScript script - Executes on the backend server
// Use "input" to access input data and set "output" to specify the result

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

const JAVASCRIPT_TEMPLATE = `// JavaScript script - Executes on the backend server
// Use "input" to access input data and set "output" to specify the result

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

/** The starter script of a new editor: TypeScript or JavaScript. */
export const defaultScript = (lang) =>
  String(lang || '').toLowerCase() === 'typescript' ? TYPESCRIPT_TEMPLATE : JAVASCRIPT_TEMPLATE;

/** The Ace editor mode of a script language. */
export const aceMode = (lang) => (String(lang || '').toLowerCase() === 'typescript' ? 'typescript' : 'javascript');

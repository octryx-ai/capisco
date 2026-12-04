/**
 * Template utility functions for ResponseNode
 * Converts simple key-value format to JSON templates
 */

/**
 * Parse template string to JSON object
 * Format: "key: value" on each line, comma separates fields
 * @param {string} templateString - The template string to parse
 * @returns {object} - JSON object representation
 */
export const parseTemplateToJson = (templateString) => {
  if (!templateString || typeof templateString !== 'string') {
    return {};
  }

  const result = {};
  
  // Split by lines and process each line
  const lines = templateString.split('\n');
  
  for (const line of lines) {
    const trimmedLine = line.trim();
    
    // Skip empty lines and comments
    if (!trimmedLine || trimmedLine.startsWith('//') || trimmedLine.startsWith('#')) {
      continue;
    }
    
    // Find the first colon to split key and value
    const colonIndex = trimmedLine.indexOf(':');
    if (colonIndex === -1) {
      continue; // Skip lines without colon
    }
    
    const key = trimmedLine.substring(0, colonIndex).trim();
    let value = trimmedLine.substring(colonIndex + 1).trim();
    
    // Remove trailing comma if present
    if (value.endsWith(',')) {
      value = value.slice(0, -1).trim();
    }
    
    // Parse value type
    if (key && value) {
      result[key] = parseValue(value);
    }
  }
  
  return result;
};

/**
 * Parse individual value with type detection
 * @param {string} value - The value to parse
 * @returns {*} - Parsed value with correct type
 */
const parseValue = (value) => {
  // Handle template variables (keep as string)
  if (value.includes('${') && value.includes('}')) {
    return value;
  }
  
  // Handle boolean values
  if (value.toLowerCase() === 'true') return true;
  if (value.toLowerCase() === 'false') return false;
  
  // Handle null/undefined
  if (value.toLowerCase() === 'null') return null;
  if (value.toLowerCase() === 'undefined') return undefined;
  
  // Handle numbers
  if (/^-?\d+$/.test(value)) {
    return parseInt(value, 10);
  }
  if (/^-?\d*\.\d+$/.test(value)) {
    return parseFloat(value);
  }
  
  // Handle quoted strings (remove quotes)
  if ((value.startsWith('"') && value.endsWith('"')) || 
      (value.startsWith("'") && value.endsWith("'"))) {
    return value.slice(1, -1);
  }
  
  // Default to string
  return value;
};

/**
 * Convert JSON object back to template string format
 * @param {object} jsonObject - The JSON object to convert
 * @returns {string} - Template string representation
 */
export const jsonToTemplateString = (jsonObject) => {
  if (!jsonObject || typeof jsonObject !== 'object') {
    return '';
  }
  
  const lines = [];
  
  for (const [key, value] of Object.entries(jsonObject)) {
    const formattedValue = formatValue(value);
    lines.push(`${key}: ${formattedValue}`);
  }
  
  return lines.join('\n');
};

/**
 * Format value for template string representation
 * @param {*} value - The value to format
 * @returns {string} - Formatted string representation
 */
const formatValue = (value) => {
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (typeof value === 'boolean') return value.toString();
  if (typeof value === 'number') return value.toString();
  
  // For template variables, don't add quotes
  if (typeof value === 'string' && value.includes('${') && value.includes('}')) {
    return value;
  }
  
  // For regular strings, don't add quotes (keep it simple)
  return value.toString();
};

/**
 * Validate template string format
 * @param {string} templateString - The template string to validate
 * @returns {object} - Validation result with isValid and errors
 */
export const validateTemplateString = (templateString) => {
  const result = {
    isValid: true,
    errors: [],
    warnings: []
  };
  
  if (!templateString || typeof templateString !== 'string') {
    result.isValid = false;
    result.errors.push('Template string is required');
    return result;
  }
  
  const lines = templateString.split('\n');
  
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const lineNumber = i + 1;
    
    // Skip empty lines and comments
    if (!line || line.startsWith('//') || line.startsWith('#')) {
      continue;
    }
    
    // Check for colon
    if (!line.includes(':')) {
      result.warnings.push(`Line ${lineNumber}: Missing colon separator`);
      continue;
    }
    
    const colonIndex = line.indexOf(':');
    const key = line.substring(0, colonIndex).trim();
    const value = line.substring(colonIndex + 1).trim();
    
    // Validate key
    if (!key) {
      result.errors.push(`Line ${lineNumber}: Empty key`);
      result.isValid = false;
    }
    
    // Check for valid key format (no spaces, special chars except underscore)
    if (key && !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(key)) {
      result.warnings.push(`Line ${lineNumber}: Key "${key}" contains invalid characters. Use only letters, numbers, and underscores.`);
    }
    
    // Validate value
    if (!value) {
      result.warnings.push(`Line ${lineNumber}: Empty value for key "${key}"`);
    }
  }
  
  return result;
};

/**
 * Get example templates for different scenarios
 * @returns {object} - Example templates
 */
export const getExampleTemplates = () => {
  return {
    simple: `status: success
result: \${input.data}
message: Operation completed`,
    
    detailed: `success: true
operation: workflow_completed
result: \${input.result}
processing_time: \${context.processingTime}
user: \${input.user.name}
timestamp: \${context.timestamp}`,
    
    api_response: `status: ok
data: \${input.result}
meta: {
  request_id: \${context.requestId}
  execution_time: \${context.executionTime}
  version: 1.0
}`,
    
    notification: `success: true
message: Workflow completed successfully  
user_id: \${input.user.id}
notification_sent: true
result_summary: \${input.summary}
timestamp: \${context.timestamp}`
  };
};

/**
 * Pretty format JSON for preview
 * @param {object} jsonObject - The JSON object to format
 * @returns {string} - Pretty formatted JSON string
 */
export const formatJsonPreview = (jsonObject) => {
  try {
    return JSON.stringify(jsonObject, null, 2);
  } catch (error) {
    return '{}';
  }
};
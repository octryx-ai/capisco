/**
 * Utility for safe logging that respects the current environment configuration
 * Controlled by REACT_APP_ENABLE_LOGS in .env
 */

// Check if logging is explicitly enabled via environment variable
const isLoggingEnabled = () => {
  // Check our custom environment variable first
  const envSetting = process.env.REACT_APP_ENABLE_LOGS;
  if (envSetting !== undefined) {
    return envSetting.toLowerCase() === 'true';
  }
  // Fall back to NODE_ENV check if custom variable isn't set
  return process.env.NODE_ENV !== 'production';
};

// Safe object logger that filters sensitive fields
export const sanitizeObject = (obj) => {
  if (!obj || typeof obj !== 'object') return obj;
  
  // For arrays, sanitize each item
  if (Array.isArray(obj)) {
    return {
      type: 'array',
      length: obj.length,
      items: obj.length > 0 ? `${obj.length} items` : 'empty'
    };
  }

  // Safe shallow copy to avoid modifying the original
  const sanitized = {};
  
  // List of safe fields to include
  const safeFields = ['name', 'type', 'enabled', 'id'];
  
  // Only include safe fields
  safeFields.forEach(field => {
    if (obj[field] !== undefined) {
      sanitized[field] = obj[field];
    }
  });
  
  return sanitized;
};

/**
 * Development-only logger that only outputs when explicitly enabled
 * @param {string} message - The message to log
 * @param {any} data - Optional data to log with the message
 */
export const devLog = (message, data = null) => {
  if (isLoggingEnabled()) {
    if (data) {
      console.log(`[DEV] ${message}:`, Array.isArray(data) 
        ? `Array with ${data.length} items` 
        : (data instanceof Object ? sanitizeObject(data) : data)
      );
    } else {
      console.log(`[DEV] ${message}`);
    }
  }
};

/**
 * Error logger - always logs errors in development, but sanitizes in production
 * @param {string} message - Error message
 * @param {Error} error - Error object
 */
export const errorLog = (message, error = null) => {
  if (isLoggingEnabled()) {
    console.error(`[ERROR] ${message}:`, error);
  } else {
    // In production or when logging disabled, log without details
    console.error(`[ERROR] ${message}`);
  }
};

/**
 * Debug logger with extra level of control
 * Only logs when both REACT_APP_ENABLE_LOGS=true AND REACT_APP_DEBUG_MODE=true
 */
export const debugLog = (message, data = null) => {
  if (isLoggingEnabled() && process.env.REACT_APP_DEBUG_MODE === 'true') {
    if (data) {
      console.log(`[DEBUG] ${message}:`, data);
    } else {
      console.log(`[DEBUG] ${message}`);
    }
  }
};

export default {
  devLog,
  errorLog,
  debugLog,
  sanitizeObject
};

/**
 * Tests for template utility functions
 */
import {
  parseTemplateToJson,
  jsonToTemplateString,
  validateTemplateString,
  formatJsonPreview
} from './responseTemplateCodec';

describe('Template Utilities', () => {
  describe('parseTemplateToJson', () => {
    test('should parse simple key-value pairs', () => {
      const template = `success: true
message: Operation completed
data: \${input.result}`;
      
      const result = parseTemplateToJson(template);
      
      expect(result).toEqual({
        success: true,
        message: 'Operation completed',
        data: '${input.result}'
      });
    });

    test('should handle different value types', () => {
      const template = `success: true
count: 42
ratio: 3.14
name: John Doe
nullable: null
template_var: \${context.user}`;
      
      const result = parseTemplateToJson(template);
      
      expect(result).toEqual({
        success: true,
        count: 42,
        ratio: 3.14,
        name: 'John Doe',
        nullable: null,
        template_var: '${context.user}'
      });
    });

    test('should handle trailing commas', () => {
      const template = `success: true,
message: Done,
data: \${input.result},`;
      
      const result = parseTemplateToJson(template);
      
      expect(result).toEqual({
        success: true,
        message: 'Done',
        data: '${input.result}'
      });
    });

    test('should skip empty lines and comments', () => {
      const template = `success: true

// This is a comment
message: Operation completed
# Another comment style

data: \${input.result}`;
      
      const result = parseTemplateToJson(template);
      
      expect(result).toEqual({
        success: true,
        message: 'Operation completed',
        data: '${input.result}'
      });
    });

    test('should handle quoted strings', () => {
      const template = `message: "Hello World"
title: 'Response Title'
unquoted: Simple Text`;
      
      const result = parseTemplateToJson(template);
      
      expect(result).toEqual({
        message: 'Hello World',
        title: 'Response Title',
        unquoted: 'Simple Text'
      });
    });

    test('should return empty object for empty input', () => {
      expect(parseTemplateToJson('')).toEqual({});
      expect(parseTemplateToJson(null)).toEqual({});
      expect(parseTemplateToJson(undefined)).toEqual({});
    });
  });

  describe('jsonToTemplateString', () => {
    test('should convert JSON object to template string', () => {
      const json = {
        success: true,
        message: 'Operation completed',
        data: '${input.result}',
        count: 42
      };
      
      const result = jsonToTemplateString(json);
      
      expect(result).toBe(`success: true
message: Operation completed
data: \${input.result}
count: 42`);
    });

    test('should handle special values', () => {
      const json = {
        success: true,
        nullable: null,
        undefined_val: undefined,
        number: 3.14
      };
      
      const result = jsonToTemplateString(json);
      
      expect(result).toBe(`success: true
nullable: null
undefined_val: undefined
number: 3.14`);
    });

    test('should return empty string for invalid input', () => {
      expect(jsonToTemplateString(null)).toBe('');
      expect(jsonToTemplateString(undefined)).toBe('');
      expect(jsonToTemplateString('not an object')).toBe('');
    });
  });

  describe('validateTemplateString', () => {
    test('should validate correct template', () => {
      const template = `success: true
message: Operation completed
data: \${input.result}`;
      
      const result = validateTemplateString(template);
      
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    test('should detect missing colons', () => {
      const template = `success: true
message Operation completed
data: \${input.result}`;
      
      const result = validateTemplateString(template);
      
      expect(result.warnings).toContain('Line 2: Missing colon separator');
    });

    test('should detect empty keys', () => {
      const template = `: true
message: Operation completed`;
      
      const result = validateTemplateString(template);
      
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Line 1: Empty key');
    });

    test('should validate key format', () => {
      const template = `success-key: true
invalid key: Operation completed
valid_key: \${input.result}`;
      
      const result = validateTemplateString(template);
      
      expect(result.warnings.some(w => w.includes('invalid characters'))).toBe(true);
    });

    test('should handle empty template', () => {
      const result = validateTemplateString('');
      
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('Template string is required');
    });
  });

  describe('formatJsonPreview', () => {
    test('should format JSON object correctly', () => {
      const json = {
        success: true,
        message: 'Test',
        data: { id: 1, name: 'John' }
      };
      
      const result = formatJsonPreview(json);
      
      expect(result).toBe(`{
  "success": true,
  "message": "Test",
  "data": {
    "id": 1,
    "name": "John"
  }
}`);
    });

    test('should handle invalid input', () => {
      // Create a circular reference to cause JSON.stringify to fail
      const circular = {};
      circular.self = circular;
      
      const result = formatJsonPreview(circular);
      
      expect(result).toBe('{}');
    });
  });

  describe('Integration test', () => {
    test('should parse template and convert back consistently', () => {
      const originalTemplate = `success: true
message: Operation completed successfully
user_id: \${input.user.id}
timestamp: \${context.timestamp}
count: 42`;
      
      // Parse to JSON
      const json = parseTemplateToJson(originalTemplate);
      
      // Convert back to template
      const backToTemplate = jsonToTemplateString(json);
      
      // Parse again to verify consistency
      const jsonAgain = parseTemplateToJson(backToTemplate);
      
      expect(json).toEqual(jsonAgain);
      expect(json).toEqual({
        success: true,
        message: 'Operation completed successfully',
        user_id: '${input.user.id}',
        timestamp: '${context.timestamp}',
        count: 42
      });
    });
  });
});
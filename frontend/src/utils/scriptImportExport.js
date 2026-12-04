/**
 * Utilities for script import/export functionality
 */

/**
 * Export a script to a downloadable file
 * 
 * @param {Object} script - The script object to export
 * @param {boolean} includeMetadata - Whether to include metadata in the export
 */
export const exportScript = (script, includeMetadata = true) => {
  if (!script) return;
  
  try {
    // Prepare the script data for export
    const exportData = includeMetadata 
      ? {
          name: script.name,
          description: script.description,
          language: script.language,
          content: script.content,
          category: script.category,
          tags: script.tags,
          metadata: {
            exportedAt: new Date().toISOString(),
            version: '1.0'
          }
        }
      : script.content;
    
    // Convert to JSON or text based on includeMetadata
    const fileContent = includeMetadata 
      ? JSON.stringify(exportData, null, 2)
      : script.content;
    
    // Create filename based on script name without extension
    let fileName = script.name;
    
    // Remove existing file extensions if present
    const extensionMatch = fileName.match(/\.(js|ts|json|mcscript)$/i);
    if (extensionMatch) {
      fileName = fileName.substring(0, fileName.length - extensionMatch[0].length);
    }
    
    // Clean the filename (remove invalid characters)
    fileName = fileName
      .replace(/[^\w\-\.]/g, '_')
      .replace(/_{2,}/g, '_');
    
    // Determine file extension
    let fileExtension;
    if (includeMetadata) {
      fileExtension = '.mcscript';
    } else {
      // Use appropriate extension based on language
      fileExtension = script.language === 'typescript' ? '.ts' : '.js';
    }
    
    // Create final filename
    const finalFileName = fileName + fileExtension;
    
    // Create blob and trigger download
    const blob = new Blob([fileContent], { 
      type: includeMetadata ? 'application/json' : 'text/plain' 
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = finalFileName;
    document.body.appendChild(a);
    a.click();
    
    // Clean up
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 100);
    
    return true;
  } catch (error) {
    console.error('Error exporting script:', error);
    return false;
  }
};

/**
 * Export multiple scripts as a zip file
 * 
 * @param {Array<Object>} scripts - Array of script objects to export
 * @param {Array<Object>} folders - Array of folder objects
 * @param {boolean} includeMetadata - Whether to include metadata in the export
 * @returns {Promise<boolean>} - Promise resolving to success status
 */
export const exportScriptsAsZip = async (scripts, folders = [], includeMetadata = true) => {
  if (!scripts || scripts.length === 0) return false;
  
  try {
    // Dynamically import JSZip (load it only when needed)
    const JSZip = (await import('jszip')).default;
    const zip = new JSZip();
    
    // Add folder structure metadata if available
    if (folders && folders.length > 0) {
      const folderStructure = {
        folders: folders,
        timestamp: new Date().toISOString(),
        version: '1.0'
      };
      zip.file('_folderStructure.json', JSON.stringify(folderStructure, null, 2));
    }
    
    // Process each script
    scripts.forEach(script => {
      if (!script) return;
      
      // Clean the filename (remove invalid characters)
      let fileName = script.name;
      
      // Remove existing file extensions if present
      const extensionMatch = fileName.match(/\.(js|ts|json|mcscript)$/i);
      if (extensionMatch) {
        fileName = fileName.substring(0, fileName.length - extensionMatch[0].length);
      }
      
      fileName = fileName
        .replace(/[^\w\-\.]/g, '_')
        .replace(/_{2,}/g, '_');
      
      // Determine file extension and content
      let fileExtension, fileContent;
      
      if (includeMetadata) {
        fileExtension = '.mcscript';
        const exportData = {
          name: script.name,
          description: script.description,
          language: script.language,
          content: script.content,
          category: script.category,
          tags: script.tags,
          folderId: script.folderId, // Include folder reference
          metadata: {
            exportedAt: new Date().toISOString(),
            version: '1.0',
            id: script.id // Include original ID for importing
          }
        };
        fileContent = JSON.stringify(exportData, null, 2);
      } else {
        fileExtension = script.language === 'typescript' ? '.ts' : '.js';
        fileContent = script.content || '';
      }
      
      // Get folder path for this script
      let folderPath = "";
      if (script.folderId && folders && folders.length > 0) {
        folderPath = getFolderPathForScript(script.folderId, folders) + "/";
      }
      
      // Add to zip with appropriate filename and path
      zip.file(`${folderPath}${fileName}${fileExtension}`, fileContent);
    });
    
    // Get timestamp for zip filename
    const now = new Date();
    const timestamp = now.toISOString().replace(/[:.]/g, '-').substring(0, 19);
    
    // Generate zip file
    const content = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(content);
    
    // Create and click download link
    const a = document.createElement('a');
    a.href = url;
    a.download = `scripts-export-${timestamp}.zip`;
    document.body.appendChild(a);
    a.click();
    
    // Clean up
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 100);
    
    return true;
  } catch (error) {
    console.error('Error exporting scripts as zip:', error);
    return false;
  }
};

/**
 * Get the full path for a folder based on its ID
 * 
 * @param {string} folderId - ID of the folder
 * @param {Array<Object>} folders - Array of all folders
 * @returns {string} - Path string (folder1/folder2/folder3)
 */
export const getFolderPathForScript = (folderId, folders) => {
  if (!folderId || !folders || folders.length === 0) return "";
  
  const folder = folders.find(f => f.id === folderId);
  if (!folder) return "";
  
  const folderNames = [];
  let currentFolder = folder;
  
  // Build path from current folder up to root
  folderNames.unshift(sanitizeFolderName(currentFolder.name));
  
  while (currentFolder.parentId) {
    const parent = folders.find(f => f.id === currentFolder.parentId);
    if (!parent) break;
    
    folderNames.unshift(sanitizeFolderName(parent.name));
    currentFolder = parent;
  }
  
  return folderNames.join('/');
};

/**
 * Sanitize folder name for safe file paths
 * 
 * @param {string} name - Folder name
 * @returns {string} - Sanitized name
 */
export const sanitizeFolderName = (name) => {
  if (!name) return "unnamed";
  return name.replace(/[^\w\-\.]/g, '_').replace(/_{2,}/g, '_');
};

/**
 * Parse an imported script file
 * 
 * @param {File} file - The file object to parse
 * @returns {Promise<Object>} - Promise resolving to the parsed script data
 */
export const parseImportedScript = async (file) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    
    reader.onload = (event) => {
      try {
        const content = event.target.result;
        
        // Check if file is JSON (metadata included)
        if (file.name.endsWith('.json') || file.name.endsWith('.mcscript')) {
          try {
            const scriptData = JSON.parse(content);
            
            // Validate required fields
            if (!scriptData.content) {
              reject(new Error('Invalid script file: missing content'));
              return;
            }
            
            resolve({
              name: scriptData.name || file.name.replace(/\.[^/.]+$/, ''),
              description: scriptData.description || '',
              language: scriptData.language || detectLanguage(file.name, content),
              content: scriptData.content,
              category: scriptData.category || '',
              tags: scriptData.tags || []
            });
          } catch (jsonError) {
            reject(new Error('Invalid JSON format in script file'));
          }
        } else {
          // Treat as plain script content
          resolve({
            name: file.name.replace(/\.[^/.]+$/, ''),
            description: '',
            language: detectLanguage(file.name, content),
            content: content,
            category: '',
            tags: []
          });
        }
      } catch (error) {
        reject(error);
      }
    };
    
    reader.onerror = () => reject(new Error('Failed to read file'));
    
    reader.readAsText(file);
  });
};

/**
 * Detect script language based on file extension and content
 * 
 * @param {string} fileName - Name of the file
 * @param {string} content - Content of the file
 * @returns {string} - Detected language ('javascript' or 'typescript')
 */
export const detectLanguage = (fileName, content) => {
  // Check file extension first
  if (fileName.endsWith('.ts')) {
    return 'typescript';
  }
  
  if (fileName.endsWith('.js')) {
    return 'javascript';
  }
  
  // Analyze content for TypeScript indicators
  const tsIndicators = [
    /:\s*[a-zA-Z]+/,           // Type annotations like ": string"
    /<[a-zA-Z]+>/,             // Generic types like "<T>"
    /interface\s+\w+/,         // Interface declarations
    /type\s+\w+\s*=/           // Type declarations
  ];
  
  for (const regex of tsIndicators) {
    if (regex.test(content)) {
      return 'typescript';
    }
  }
  
  // Default to JavaScript
  return 'javascript';
};

/**
 * Validate imported script content
 * 
 * @param {string} content - Script content to validate
 * @param {string} language - Script language
 * @returns {Object} - Validation result
 */
export const validateScriptContent = (content, language) => {
  if (!content || content.trim() === '') {
    return { valid: false, error: 'Script content cannot be empty' };
  }
  
  try {
    // Basic syntax check
    if (language === 'javascript') {
      // Use Function constructor to check for syntax errors
      new Function(content);
    }
    // For TypeScript we would need a TypeScript parser
    // which is omitted here for simplicity
    
    return { valid: true };
  } catch (error) {
    return { 
      valid: false, 
      error: `Syntax error: ${error.message}` 
    };
  }
};

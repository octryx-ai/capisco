/**
 * Design configuration
 */
export interface DesignConfig {
    version: number;
    id: number;
    name: string;
    description: string;
    createdBy: string;
    lastModifiedBy: string;
    creationDate: string;
    lastModifiedDate: string;
    published: boolean;
    settings: Record<string, string>;
    pages: PageConfig[];
  }
  
  /**
   * Page configuration
   */
  export interface PageConfig {
    id: number;
    name: string;
    path: string;
    isHomePage: boolean;
    layoutType: string;
    layoutConfig: string; // JSON string of containers and components
  }
  
  /**
   * Revisions-Definition
   */
  export interface Revision {
    id: string;
    name: string;
    timestamp: string;
    author: string;
    comment: string;
  }
/**
 * Definition of the custom element and its methods
 */
export interface AppBuilderElement extends HTMLElement {
    designId?: string;
    mode?: 'edit' | 'preview' | 'code';
    layoutConfig?: string;
    saveDesign: () => void;
    loadDesign: () => void;
    refreshData: () => void;
  }
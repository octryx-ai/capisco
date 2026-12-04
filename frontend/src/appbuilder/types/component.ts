import type { EventHandler } from '../events/types';

/**
 * Basis-Komponententyp
 */
export interface Component {
    id: number | string;
    type: string;
    name: string;
    xPos: number;
    yPos: number;
    zIndex: number;
    width: number | string;
    height: number | string;
    styles: Record<string, string>;
    properties: Record<string, string>;
    actions: Action[];
    children: Component[];
  }

  /**
   * Container-Komponente
   */
  export interface ContainerComponent {
    id: string;
    type: string;
    content?: string;
    variant?: string;
    action?: string;
    dataset?: string;
    dataSource?: string;
    properties?: Record<string, any>;
    styles?: Record<string, string>;
    // Individual component sizing (legacy - percentage based)
    width?: number | string; // CSS width (px, %, auto)
    height?: number | string; // CSS height (px, %, auto)
    minWidth?: number; // Minimum width in px
    minHeight?: number; // Minimum height in px
    maxWidth?: number; // Maximum width in px
    maxHeight?: number; // Maximum height in px
    resizable?: boolean; // Enable individual resizing
    position?: {
      x?: number;
      y?: number;
    };
    // Grid positioning (absolute positioning)
    gridX?: number; // X position in pixels
    gridY?: number; // Y position in pixels
    gridWidth?: number; // Width in pixels
    gridHeight?: number; // Height in pixels
    // Explicit content height in flow layouts; absent means natural widget height.
    // Editor chrome is excluded so publishing does not change the authored size.
    flowHeight?: number;

    // Columns container only: the start column and the number of columns spanned; order within a stack follows
    // `components`, never pixels. Different spans give uneven layouts, and tiles with the same start and span stack.
    column?: number;
    columnSpan?: number;
    columnRow?: number;
    columnRowSpan?: number;

    // Event System
    events?: {
      [eventName: string]: EventHandler[];
    };

    // Component State (exposed variables)
    state?: Record<string, any>;
  }
  
  /**
   * Component type definition for the component palette
   */
  export interface ComponentType {
    type: string;
    icon: React.ReactNode;
    label: string;
    category: string;
  }
  
  /**
   * Action definition for components (e.g. button clicks)
   */
  export interface Action {
    id: number | string;
    type: string;
    name: string;
    event: string;
    parameters: Record<string, string>;
  }
  
  /**
   * Layout type for containers
   */
  export interface LayoutType {
    id: string;
    name: string;
    cols: number[];
  }

  export interface DataSource {
    id: string;
    name: string;
    type?: string;
    url?: string;
  }
  
  /**
   * Dataset-Definition
   */
  export interface Dataset {
    id: string;
    name: string;
    type?: string;
    dataSourceName?: string;
  }

  /**
   * DatasetColumn-Definition
   */
  export interface DatasetColumn {
    name: string;
    type: string;
  }

  /**
   * DatasetMetric-Definition
   */
  export interface DatasetMetric {
    name: string;
    expression: string;
  }

  /**
   * Dataset details with columns and metrics
   */
  export interface DatasetDetails {
    id: string;
    name: string;
    type: string;
    columns: DatasetColumn[];
    metrics: DatasetMetric[];
  }

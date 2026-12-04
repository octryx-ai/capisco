import { ContainerComponent } from './component';

/**
 * Grid layout position for components
 */
export interface GridPosition {
  i: string; // Component ID
  x: number; // Grid column position
  y: number; // Grid row position
  w: number; // Width in grid units
  h: number; // Height in grid units
  minW?: number; // Minimum width
  minH?: number; // Minimum height
  maxW?: number; // Maximum width
  maxH?: number; // Maximum height
  static?: boolean; // Cannot be dragged or resized
  isDraggable?: boolean; // Can be dragged
  isResizable?: boolean; // Can be resized
  resizeHandles?: string[]; // Which resize handles to show
}

/**
 * Container layout types: `absolute-grid` places components by pixel on a 43-column grid, `full-width` stacks them
 * across the full width, and `columns` uses N equal columns with a fixed gap. Use `columns` for detail areas with many
 * similar tiles, where pixel coordinates give unequal columns.
 */
export type ContainerLayoutType = 'absolute-grid' | 'full-width' | 'columns';

/**
 * Visibility of a container: empty means everyone, otherwise users holding at least one of the roles or groups. ADMIN
 * always sees everything.
 */
export interface ContainerVisibility {
  roles?: string[];
  groups?: string[];
}

/**
 * Container definition with grid layout (simplified)
 */
export interface Container {
  id: string;
  type: 'container';
  layout: string;
  layoutType?: ContainerLayoutType; // New: Layout type selection
  visibility?: ContainerVisibility; // visibility by roles/groups (empty = everyone)
  /** Behaviour on narrow viewports in display mode: 'stack' (the default)
   *  stacks the components below one another, 'keep' preserves the absolute
   *  layout. */
  mobileBehavior?: 'stack' | 'keep';
  components: ContainerComponent[];
  styles?: Record<string, string>;
  snapSize?: number; // Grid snap size in pixels for absolute layout
  autoCompact?: 'off' | 'vertical' | 'horizontal'; // Optional auto-compaction mode
  dockingEnabled?: boolean; // Enable edge docking while dragging
  dockingThreshold?: number; // Pixel threshold for docking
  // Only for layoutType 'columns': the number of columns (default 3) and the
  // The gap between them in pixels (default 12). The width below which
  // the columns slide below one another is minColumnWidth (see below) - the
  // same meaning as in the column mode of absolute-grid.
  columnCount?: number;
  /** Rows supports a context rail spanning multiple content rows; default remains stacks. */
  columnFlow?: 'stacks' | 'rows' | 'regions';
  /** First column of the independent context region (zero-based). */
  contextColumn?: number;
  /** Optional configured sections; unassigned children remain visible. */
  sectionTabs?: string;
  tableViewportHeight?: number;
  defaultSectionTab?: string;
  /**
   * How section tabs show their widgets: 'tabs' (default) one tab at a time;
   * 'sections' every tab's widgets one below the other on one scrolling page -
   * the tab bar follows the scroll position and a click scrolls to the section
   * (deep link "#<tab id>"). Widgets without a tab come first.
   */
  sectionMode?: 'tabs' | 'sections';
  /** Tab bar stays at the top while the page scrolls (default: on in 'sections', off in 'tabs'). */
  sectionTabsSticky?: boolean;
  /** 'sections': the tab label as a heading above each section (default on). */
  sectionHeadings?: boolean;
  /** 'sections': a section mounts its widgets (and starts their queries) only near the viewport (default on). */
  sectionLazy?: boolean;
  /**
   * Where the tabs' content scrolls: 'page' (default) - the whole page scrolls,
   * the tab bar sticks; 'area' - the container fills the rest of the window and
   * only the part below its tab bar scrolls (own scroll container), so what is
   * above it (a case header) and the tab bar never move. Viewer and preview only.
   */
  sectionScroll?: 'page' | 'area';
  /** 'area': the scrolling part is never lower than this (px, default 320); a short window scrolls the page instead. */
  areaMinHeight?: number;
  /**
   * Sticky top container: once the page (or an area below it) has scrolled
   * past collapseThreshold px, the container turns compact - less padding,
   * widgets marked hideWhenCompact disappear, widgets marked showWhenCompact
   * appear - with a small toggle to open it again.
   */
  collapseOnScroll?: boolean;
  /** Scroll distance in px before a collapseOnScroll container turns compact (default 120). */
  collapseThreshold?: number;
  /** columnFlow 'regions': the context column stays in view while the content beside it scrolls. */
  stickyContext?: boolean;
  /**
   * The container stays at the top or bottom edge while the page scrolls.
   * Several sticky containers stack (each starts where the previous one ends).
   */
  sticky?: 'top' | 'bottom';
  /** Extra gap in px before a sticky container (default 0). */
  stickyOffset?: number;
  /** Stacking order of a sticky container (default 30). */
  stickyZ?: number;
  columnGap?: number;
  /** Viewer look: plain (default), card, panel, row, list-head (utils/containerAppearance). */
  appearance?: string;
  /** Columns only: vertical gap in px between tiles of one column (default: columnGap). */
  stackGap?: number;
  /** Columns only: relative column widths, e.g. "2,1,4,1.3" (one per column). */
  columnWidths?: string;
  /** Repeat the container once per row of this named page query; widgets read {{row.x}}. */
  repeatQuery?: string;
  /** Field giving each instance a stable identity (default: row position). */
  repeatKeyField?: string;
  /** At most this many instances (default 50, max 500). */
  repeatLimit?: number;
  /** Instances per page; a pager appears when there are more (default: no paging). */
  repeatPageSize?: number;
  /** Shown instead of the instances when the query has no rows. */
  repeatEmptyText?: string;
  /** "inline": instances side by side and wrapping (e.g. one button per row); default stacked. */
  repeatLayout?: 'stacked' | 'inline';
  /**
   * Data-driven visibility in the viewer: a binding such as
   * "{{queries.orders.data.length === 0}}" or "{{params.modelOperationId}}".
   * Falsy ('', false, 0, null, "false") hides the container; the editor always shows it.
   */
  visibleWhen?: string;
  /**
   * 'drawer': in the viewer a side panel outside the page flow, opened by 'appbuilder-open-drawer' {target: id, data?}
   * and closed by 'appbuilder-close-drawer', Escape, its close button or the backdrop (canvas/DrawerContainer). The
   * editor shows it inline; absent or 'normal' is an ordinary container.
   */
  presentation?: 'normal' | 'drawer';
  /** Drawer header ('t:' key and {{...}} bindings incl. {{drawer.<field>}}). */
  drawerTitle?: string;
  /** Drawer width in px, e.g. "520" or "640px" (default 520, never wider than 92vw). */
  drawerWidth?: string;
  /** Edge the drawer slides in from (default 'right'). */
  drawerSide?: 'right' | 'left';
  /** Optional viewer disclosure. Children keep their bindings mounted. */
  collapsible?: boolean;
  disclosureTitle?: string;
  // Column mode: components snap to N equal columns (0/undefined = free placement), and the role/group lists below
  // control the whole container's visibility. That lets one page carry different packages per role or group.
  visibleRoles?: string;
  visibleGroups?: string;
  gridColumns?: number;
  /**
   * The free grid (see appbuilder/freegrid): `columns` equal columns (default 24), rows of `rowHeight` px (default 10)
   * and a `gap` (default 12), with tiles stored as gridX/gridY/gridWidth/gridHeight on a 1200 px reference. Absent
   * means the pixel-positioned grid.
   */
  freeGrid?: { columns?: number; rowHeight?: number; gap?: number };
  /** Free grid: the section's title; with one, the section can be collapsed (each viewer's choice is remembered). */
  sectionTitle?: string;
  /** Free grid: the section starts collapsed for a viewer who has not opened it yet. */
  sectionCollapsed?: boolean;
  // Minimum column width in px; if the container gets narrower, the columns
  // stack one below the other (column 1, then 2, then 3 ...).
  minColumnWidth?: number;
  // Grid Layout Configuration
  gridLayout?: {
    breakpoints: Record<string, number>; // Breakpoint definitions
    cols: Record<string, number>; // Columns for each breakpoint
    layouts: Record<string, GridPosition[]>; // Layout for each breakpoint
    rowHeight?: number; // Height of each row
    margin?: [number, number]; // Margin between items
    containerPadding?: [number, number]; // Container padding
    isDraggable?: boolean; // Global draggable setting
    isResizable?: boolean; // Global resizable setting
  };
}

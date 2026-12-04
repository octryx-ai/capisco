import { Container } from '../types';

/**
 * Container setting defaults, applied where they are read instead of being written into every container on load.
 * Unset values stay unset, so pages don't grow, default changes take effect, and explicit choices survive.
 */

/** Grid step in pixels for absolute layouts. */
export const DEFAULT_SNAP_SIZE = 1;

/** Automatic compaction: off. 'off' has to mean off. */
export const DEFAULT_AUTO_COMPACT: NonNullable<Container['autoCompact']> = 'off';

/**
 * Docking while dragging: off, matching the previous forced value.
 * Set it explicitly on a container to enable docking.
 */
export const DEFAULT_DOCKING_ENABLED = false;

/** Distance in pixels at which dragging starts to dock. */
export const DEFAULT_DOCKING_THRESHOLD = 12;

export const snapSizeOf = (container: Pick<Container, 'snapSize'>): number =>
  Math.max(container.snapSize ?? DEFAULT_SNAP_SIZE, 1);

export const autoCompactOf = (
  container: Pick<Container, 'autoCompact'>
): NonNullable<Container['autoCompact']> => container.autoCompact ?? DEFAULT_AUTO_COMPACT;

export const dockingEnabledOf = (container: Pick<Container, 'dockingEnabled'>): boolean =>
  container.dockingEnabled ?? DEFAULT_DOCKING_ENABLED;

export const dockingThresholdOf = (
  container: Pick<Container, 'dockingThreshold' | 'snapSize'>
): number =>
  Math.max(
    container.dockingThreshold ?? Math.max(snapSizeOf(container), DEFAULT_DOCKING_THRESHOLD),
    0
  );

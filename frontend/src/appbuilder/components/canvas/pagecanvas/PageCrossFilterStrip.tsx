import React from 'react';
import type { Container } from '../../../types';
import { CrossFilterStrip } from '../../../crossfilter/CrossFilterStrip';
import { isDrawerContainer } from '../DrawerContainer';
import { StickyRegion, stickyNumber } from '../sticky/StickyStack';

/** The page's cross-filter strip; it sticks along when the block it follows is sticky at the top. */
export const PageCrossFilterStrip: React.FC<{ after?: Container }> = ({ after }) => {
  const sticky = !!after && after.sticky === 'top' && !isDrawerContainer(after);
  return sticky
    ? <StickyRegion id={`crossfilter-${after!.id}`} edge="top" zIndex={stickyNumber(after!.stickyZ, 30, 1, 1000)}><CrossFilterStrip /></StickyRegion>
    : <CrossFilterStrip />;
};

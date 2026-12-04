import React, { createContext, useContext } from 'react';

/**
 * The text typed into the panel's "Search settings" field. While it is not
 * empty every PropSection renders open, so the filter can show the matching
 * fields inside collapsed sections (see search/applySearchFilter).
 */
export const PropsSearchContext = createContext('');

export const usePropsSearchQuery = () => useContext(PropsSearchContext);

/**
 * The frame's title/text field (component.content), edited in one place whatever the widget.
 * PropSection panels place it by rendering <PropTitleSlot/>; legacy panels get it above their settings.
 */
export const FrameTitleContext = createContext<React.ReactNode>(null);

export const PropTitleSlot: React.FC = () => <>{useContext(FrameTitleContext)}</>;

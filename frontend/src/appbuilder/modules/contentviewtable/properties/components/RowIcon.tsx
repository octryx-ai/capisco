import React from 'react';
import { AppIcon, resolveIcon } from '../../../../utils/AppIcon';

/** A row's icon as a 16 px preview (any name the platform resolves); an empty slot otherwise. */
export const RowIcon: React.FC<{ name?: string }> = ({ name }) => (
  <span className="apb-cvt-rowitem__icon" aria-hidden="true">
    {name && resolveIcon(name).Component ? <AppIcon icon={name} size={16} /> : null}
  </span>
);

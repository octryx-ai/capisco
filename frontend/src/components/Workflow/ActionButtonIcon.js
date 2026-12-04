import React from 'react';
import { Zap } from 'lucide-react';
import { ICONS } from './actionButtonsModel';

/** The icon an admin picked for an action button, falling back to Zap. */
const ActionButtonIcon = ({ name, size = 18 }) => {
  const Icon = ICONS[name] || Zap;
  return <Icon size={size} />;
};

export default ActionButtonIcon;

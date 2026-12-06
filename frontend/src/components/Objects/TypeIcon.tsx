import React from 'react';
import { AppIcon } from '../../appbuilder/utils/AppIcon';
import { builtinKey } from '../../appbuilder/icons/builtinIcons';
import { iconGlyph, uploadedIcons, useIconLibraryVersion } from '../../appbuilder/icons/iconLibrary';

interface TypeIconProps {
  icon?: string | null;
  size?: number;
  color?: string;
}

/** The icon of an object type: a key of the icon library, or a Lucide name an older ontology stored. */
export const TypeIcon: React.FC<TypeIconProps> = ({ icon, size = 16, color = '#4a5058' }) => {
  useIconLibraryVersion();
  const key = String(icon || 'box').trim();
  const fromLibrary = builtinKey(key) !== null || uploadedIcons().some(u => u.key === key.toLowerCase());
  if (!fromLibrary) return <AppIcon icon={key} fallback="Box" size={size} color="currentColor" />;
  const url = iconGlyph(key, color)?.url;
  return url ? <img src={url} alt="" aria-hidden="true" width={size} height={size} style={{ display: 'inline-block', flexShrink: 0 }} />
    : <AppIcon icon="Box" size={size} color="currentColor" />;
};

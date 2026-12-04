import React from 'react';
import * as LucideIcons from 'lucide-react';
import * as FaIcons from 'react-icons/fa';
import * as MdIcons from 'react-icons/md';
import * as IoIcons from 'react-icons/io';
import * as HiIcons from 'react-icons/hi';
import * as BsIcons from 'react-icons/bs';
import * as FiIcons from 'react-icons/fi';
import * as AiIcons from 'react-icons/ai';
import * as BiIcons from 'react-icons/bi';
import * as RiIcons from 'react-icons/ri';
import * as TiIcons from 'react-icons/ti';
import * as VscIcons from 'react-icons/vsc';

/**
 * The icon in front of a tile title, stored by name and looked up in Lucide first, then in react-icons (prefix picks the
 * set, e.g. FaUser, MdSearch). The editor's CompactIconSelector searches the same sets, so every selectable name works here.
 */

const ICON_SETS: Record<string, Record<string, any>> = {
  fa: FaIcons, md: MdIcons, io: IoIcons, hi: HiIcons, bs: BsIcons,
  fi: FiIcons, ai: AiIcons, bi: BiIcons, ri: RiIcons, ti: TiIcons, vs: VscIcons
};

export const iconComponent = (name?: string): React.ComponentType<any> | null => {
  if (!name) return null;
  const lucide = (LucideIcons as any)[name];
  if (lucide) return lucide;
  const iconSet = ICON_SETS[name.substring(0, 2).toLowerCase()];
  return iconSet?.[name] || null;
};

interface TitleIconProps {
  name?: string;
  color?: string;
  size?: number;
}

export const TitleIcon: React.FC<TitleIconProps> = ({ name, color, size = 16 }) => {
  const Symbol = iconComponent(name);
  if (!Symbol) return null;
  return (
    <span style={{ color: color, display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
      <Symbol size={size} />
    </span>
  );
};

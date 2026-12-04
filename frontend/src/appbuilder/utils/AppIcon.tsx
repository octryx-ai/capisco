import React from 'react';
import * as LucideIcons from 'lucide-react';
import * as FaIcons from 'react-icons/fa';
import * as Fa6Icons from 'react-icons/fa6';
import * as MdIcons from 'react-icons/md';
import * as LuIcons from 'react-icons/lu';
import * as Io5Icons from 'react-icons/io5';
import * as BsIcons from 'react-icons/bs';
import * as FiIcons from 'react-icons/fi';
import * as HiIcons from 'react-icons/hi';

/**
 * Universal icon resolver for Lucide names ("ShoppingCart"), react-icons names ("FaShoppingCart"), FontAwesome classes
 * ("fas fa-user") and plain FA names ("info-circle_light", suffix ignored), all without a web font.
 * Unknown icons return the optional fallback or null.
 */

const toPascal = (kebab: string): string =>
  kebab
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map(part => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join('');

// react-icons sets (static ESM imports; Vite does not tree-shake unused sets,
// but that matches the previous webpack behaviour with require())
const iconSets: Record<string, () => any> = {
  fa: () => FaIcons,
  fa6: () => Fa6Icons,
  md: () => MdIcons,
  lu: () => LuIcons,
  io: () => Io5Icons,
  bs: () => BsIcons,
  fi: () => FiIcons,
  hi: () => HiIcons
};

const lookupReactIcon = (componentName: string): React.ComponentType<any> | null => {
  const prefix = componentName.substring(0, 2).toLowerCase();
  const loader = iconSets[prefix];
  if (loader) {
    try {
      const set = loader();
      if (set[componentName]) return set[componentName];
    } catch { /* set not available */ }
  }
  return null;
};

/** Compatibility aliases used only by the opt-in reference presentation.
 * Values and labels retain their vocabulary meaning; legacy consumers are unchanged. */
export const LEGACY_REFERENCE_ICONS:Record<string,string>={
 'ballot-check':'ClipboardCheck', 'credit-card-front':'CreditCard',
 'lightbulb-exclamation':'Lightbulb', 'comment-alt-lines':'MessageSquare',
 'handshake-alt':'FaHandshake', 'user-crown':'User',
 'exclamation-square':'FaExclamationTriangle', 'lock-open-alt':'FaLockOpen'
};
export interface ResolvedIcon {
  Component: React.ComponentType<any> | null;
  source: 'lucide' | 'react-icons' | 'none';
}

export const resolveIcon = (spec: string | undefined | null): ResolvedIcon => {
  if (!spec || typeof spec !== 'string') return { Component: null, source: 'none' };
  let s = spec.trim();

  // 1) FontAwesome class syntax: "fas fa-shopping-cart" / "fas fa-user"
  const faClassMatch = s.match(/\bfa[srlbd]?\s+fa-([a-z0-9-]+)/i) || s.match(/\bfa-([a-z0-9-]+)/i);
  if (faClassMatch) {
    const faName = 'Fa' + toPascal(faClassMatch[1]);
    const c = lookupReactIcon(faName);
    if (c) return { Component: c, source: 'react-icons' };
    const c6 = (() => { try { return iconSets.fa6()[faName]; } catch { return null; } })();
    if (c6) return { Component: c6, source: 'react-icons' };
  }

  // 2) A direct react-icons component name (Fa.../Md.../Lu... in PascalCase)
  if (/^[A-Z][a-z]/.test(s) && lookupReactIcon(s)) {
    return { Component: lookupReactIcon(s), source: 'react-icons' };
  }

  // 3) Lucide-Name (PascalCase)
  if ((LucideIcons as any)[s]) {
    return { Component: (LucideIcons as any)[s], source: 'lucide' };
  }

  // 4) Plain kebab/underscore FA name (e.g. "info-circle_light")
  const baseName = s.split('_')[0];
  const faName = 'Fa' + toPascal(baseName);
  const c = lookupReactIcon(faName);
  if (c) return { Component: c, source: 'react-icons' };

  // 5) kebab -> Lucide (e.g. "shopping-cart" -> "ShoppingCart")
  const luName = toPascal(baseName);
  if ((LucideIcons as any)[luName]) {
    return { Component: (LucideIcons as any)[luName], source: 'lucide' };
  }

  return { Component: null, source: 'none' };
};

interface AppIconProps {
  icon: string | undefined | null;
  size?: number;
  color?: string;
  className?: string;
  legacyAliases?: boolean;
  fallback?: string; // fallback icon spec when icon cannot be found
}

/**
 * Renders an icon from any spec (Lucide OR FontAwesome).
 */
export const AppIcon: React.FC<AppIconProps> = ({ icon, size = 16, color, className, fallback, legacyAliases=false }) => {
  let resolved = resolveIcon(icon);
  if(!resolved.Component && legacyAliases && icon){
    const name=icon.match(/fa-([a-z0-9-]+)/i)?.[1];
    if(name&&LEGACY_REFERENCE_ICONS[name])resolved=resolveIcon(LEGACY_REFERENCE_ICONS[name]);
  }
  if (!resolved.Component && fallback) {
    resolved = resolveIcon(fallback);
  }
  if (!resolved.Component) return null;
  const Comp = resolved.Component;
  // lucide nutzt size/color props, react-icons nutzt size + style.color
  if (resolved.source === 'lucide') {
    return <Comp size={size} color={color} className={className} />;
  }
  return <Comp size={size} style={color ? { color } : undefined} className={className} />;
};

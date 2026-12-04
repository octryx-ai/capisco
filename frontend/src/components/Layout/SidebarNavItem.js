import React from 'react';
import { Link } from 'react-router-dom';
import useDynamicTranslation from '../../hooks/useDynamicTranslation';
import { AppIcon } from '../../appbuilder/utils/AppIcon';
import { menuLabel } from './menuText';

export const TranslatedText = ({ translationKey, fallback }) => {
  const { translate } = useDynamicTranslation();
  return <>{menuLabel(translate, { translationKey, title: fallback })}</>;
};

/** One link of the navigation rail; collapsed, it shows only the icon with the title as tooltip. */
export const NavItem = ({ icon, title, translationKey, to, active, sidebarOpen, onClick, className = '' }) => {
  const displayText = translationKey ? <TranslatedText translationKey={translationKey} fallback={title} /> : title;
  return (
    <li className={className}>
      <Link
        to={to}
        className="cs-item"
        aria-current={active ? 'page' : undefined}
        title={!sidebarOpen && typeof title === 'string' ? title : undefined}
        onClick={onClick}
      >
        {icon && (typeof icon === 'string' ? <AppIcon icon={icon} fallback="FileText" size={15} /> : icon)}
        {sidebarOpen && <span>{displayText}</span>}
      </Link>
    </li>
  );
};

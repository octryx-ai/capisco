import React, { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { X, Search } from 'lucide-react';
import * as LucideIcons from 'lucide-react';

const ALL_ICONS = Object.keys(LucideIcons).filter(
  // Filter out non-icon exports (typically those that start with lowercase)
  key => key[0] === key[0].toUpperCase() && key !== 'createLucideIcon' && key !== 'default'
);

// Component for icon preview with lazy loading for better performance
export const IconPreview = ({ iconName }) => {
  // Use the actual LucideIcons library
  const IconComponent = LucideIcons[iconName];

  if (!IconComponent) {
    return <div className="w-6 h-6 bg-gray-200 rounded flex items-center justify-center text-xs">?</div>;
  }

  return <IconComponent size={18} />;
};

// A more sophisticated icon selector component
export default function MenuIconSelector({ selectedIcon, onSelectIcon }) {
  const { t } = useTranslation();
  const [searchTerm, setSearchTerm] = useState('');
  const [showDropdown, setShowDropdown] = useState(false);
  const [viewMode, setViewMode] = useState('grid'); // grid or list

  // Filter icons based on search term
  const filteredIcons = useMemo(() => {
    if (!searchTerm) return [];

    return ALL_ICONS.filter(icon =>
      icon.toLowerCase().includes(searchTerm.toLowerCase())
    ).slice(0, 100); // Limit results to 100 for performance
  }, [searchTerm]);

  return (
    <div className="mb-2">
      <div className="flex items-center gap-2">
        <div className="relative flex-grow">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <Search size={16} className="text-gray-500 dark:text-gray-400" />
          </div>
          <input
            type="text"
            placeholder={t('app.menu.searchIcon', { defaultValue: 'Search an icon (over 1000 available)...' })}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onClick={() => setShowDropdown(true)}
            className="input pl-10 w-full"
          />
          <button
            type="button"
            className="absolute inset-y-0 right-0 pr-3 flex items-center"
            onClick={() => setSearchTerm('')}
          >
            {searchTerm && <X size={16} className="text-gray-500 dark:text-gray-400 hover:text-gray-700" />}
          </button>
        </div>

        {selectedIcon && (
          <div className="p-2 border border-gray-300 rounded flex items-center bg-blue-50">
            <IconPreview iconName={selectedIcon} />
            <span className="ml-2 text-sm font-medium">{selectedIcon}</span>
            <button
              type="button"
              onClick={() => onSelectIcon('')}
              className="btn-icon ml-2"
            >
              <X size={14} />
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => setViewMode(viewMode === 'grid' ? 'list' : 'grid')}
          className="btn-icon"
        >
          {viewMode === 'grid' ? <LucideIcons.List size={16} /> : <LucideIcons.Grid size={16} />}
        </button>
      </div>

      {(showDropdown && searchTerm.length > 0) && (
        <div className="relative mt-1">
          <div
            className="fixed inset-0 z-10"
            onClick={() => setShowDropdown(false)}
          ></div>

          <div className="absolute z-20 w-full mt-1 bg-white border border-gray-300 rounded max-h-60 overflow-y-auto">
            {filteredIcons.length > 0 ? (
              <div className={viewMode === 'grid' ? 'grid grid-cols-6 gap-1 p-2' : 'flex flex-col'}>
                {filteredIcons.map(iconName => (
                  <div
                    key={iconName}
                    onClick={() => {
                      onSelectIcon(iconName);
                      setShowDropdown(false);
                    }}
                    className={`cursor-pointer ${
                      viewMode === 'grid'
                        ? 'flex flex-col items-center justify-center p-2 hover:bg-blue-50 border rounded text-center'
                        : 'flex items-center p-2 hover:bg-blue-50'
                    } ${selectedIcon === iconName ? 'bg-blue-100' : ''}`}
                  >
                    <IconPreview iconName={iconName} />
                    <span className={`${viewMode === 'grid' ? 'text-xs mt-1 truncate w-full' : 'ml-2 text-sm'}`}>
                      {iconName}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-3 text-center text-gray-500 dark:text-gray-400">
                {searchTerm.length < 2
                  ? t('app.menu.typeTwoChars', { defaultValue: 'Please type at least 2 characters' })
                  : t('app.menu.noIcons', { defaultValue: 'No icons found' })}
              </div>
            )}

            <div className="p-2 text-xs text-center border-t text-gray-500 dark:text-gray-400">
              {filteredIcons.length > 0 && (
                <>{t('app.menu.showingIcons', { defaultValue: 'Showing {{shown}} of {{all}} icons', shown: filteredIcons.length, all: ALL_ICONS.length })}</>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

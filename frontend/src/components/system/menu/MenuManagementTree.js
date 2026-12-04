import React from 'react';
import { Edit, Trash2, ChevronDown, ChevronUp, Menu as MenuIcon, EyeOff, ArrowUp, ArrowDown, ExternalLink } from 'lucide-react';
import { IconPreview } from './MenuIconSelector';

export default function MenuManagementTree({ menuItems, toggleExpand, expandedItems, handleMoveItem, handleEdit, handleDelete }) {
  const renderMenuItems = (items, level = 0) => {
    return items.map((item, index) => (
      <React.Fragment key={`item-${item.id}`}>
        <div
          className={`flex items-center p-2 border-b border-gray-100 ${
            level > 0 ? `ml-${level * 4}` : ''
          } ${item.type === 'section' ? 'bg-gray-50' : ''}`}
        >
          <div className="flex items-center flex-1">
            {item.type === 'section' ? (
              <></>
            ) : (
              // Only show icons for regular menu items
              item.icon ? (
                <span className="text-gray-600 mr-2"><IconPreview iconName={item.icon} /></span>
              ) : (
                <MenuIcon size={16} className="text-gray-400 mr-2" />
              )
            )}
            <span className={`font-medium ${!item.visible ? 'text-gray-500' : ''}`}>
              {item.title}
            </span>

            {/* Only show path for non-section items */}
            {item.path && item.type !== 'section' && (
              <span className="text-xs text-gray-500 dark:text-gray-400 ml-2">({item.path})</span>
            )}

            {/* Only show external icon for non-section items */}
            {item.external && item.type !== 'section' && (
              <ExternalLink size={14} className="text-gray-400 ml-2" />
            )}

            {!item.visible && (
              <EyeOff size={14} className="text-gray-400 ml-2" />
            )}
            {item.roles && item.roles.length > 0 && (
              <span className="ml-2 text-xs bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded">
                {item.roles.join(', ')}
              </span>
            )}
          </div>

          {item.children && item.children.length > 0 && (
            <button
              onClick={() => toggleExpand(item.id)}
              className="p-1 hover:bg-gray-100 rounded mr-2"
            >
              {expandedItems[item.id] ? (
                <ChevronUp size={16} />
              ) : (
                <ChevronDown size={16} />
              )}
            </button>
          )}

          <div className="flex items-center">
            {/* Move up button */}
            <button
              onClick={() => handleMoveItem(item.id, 'up')}
              disabled={index === 0}
              className={`btn-icon mr-1 ${index === 0 ? 'opacity-40 pointer-events-none' : ''}`}
            >
              <ArrowUp size={16} />
            </button>

            {/* Move down button */}
            <button
              onClick={() => handleMoveItem(item.id, 'down')}
              disabled={index === items.length - 1}
              className={`btn-icon mr-1 ${index === items.length - 1 ? 'opacity-40 pointer-events-none' : ''}`}
            >
              <ArrowDown size={16} />
            </button>

            {/* Edit button */}
            <button
              onClick={() => handleEdit(item)}
              className="btn-icon mr-1"
            >
              <Edit size={16} />
            </button>

            {/* Delete button */}
            <button
              onClick={() => handleDelete(item.id)}
              className="btn-icon-danger"
            >
              <Trash2 size={16} />
            </button>
          </div>
        </div>

        {item.children && item.children.length > 0 && expandedItems[item.id] && (
          <div className="border-l border-gray-200 ml-6">
            {renderMenuItems(item.children, level + 1)}
          </div>
        )}
      </React.Fragment>
    ));
  };

  return renderMenuItems(menuItems);
}

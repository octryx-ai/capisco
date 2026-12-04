import React, { useId, useState } from 'react';
import { Plus, X } from 'lucide-react';
import '../../ui/capisco.css';
import '../../ui/capisco-forms.css';
import '../../ui/capisco-dialog.css';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';

const TagManager = ({ items = [], setItems, placeholder, label }) => {
  const [inputValue, setInputValue] = useState('');
  const { translate } = useDynamicTranslation();

  const handleAddItem = () => {
    const newItem = inputValue.trim();
    if (newItem && !items.includes(newItem)) {
      setItems([...items, newItem]);
      setInputValue('');
    }
  };

  const handleRemoveItem = (itemToRemove) => {
    setItems(items.filter(item => item !== itemToRemove));
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      handleAddItem();
    }
  };

  const inputId = useId();

  return (
    <div className="cx-field">
      <label htmlFor={inputId} className="cx-field__label">{label}</label>
      <div className="cx-dlg-field__row">
        <input
          id={inputId}
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="cx-input"
          style={{ flex: 1 }}
        />
        <button
          type="button"
          onClick={handleAddItem}
          disabled={!inputValue.trim()}
          className="cx-btn"
          aria-label={translate('componentProps.authentication.tagManager.add', 'Add item')}
        >
          <Plus size={13} aria-hidden="true" />
          {translate('adminDialog.add', 'Add')}
        </button>
      </div>
      <div className="cx-dlg-tokens">
        {items.map((item, index) => (
          <span key={index} className="cx-dlg-token">
            <span className="cx-dlg-mono">{item}</span>
            <button
              type="button"
              onClick={() => handleRemoveItem(item)}
              className="cx-dlg-token__x"
              aria-label={translate('componentProps.authentication.tagManager.remove', 'Remove item')}
            >
              <X size={12} aria-hidden="true" />
            </button>
          </span>
        ))}
      </div>
    </div>
  );
};

export default TagManager;

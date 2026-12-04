import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Save, X, Plus, Trash2, ArrowUp, ArrowDown } from 'lucide-react';
import { CxDialog, CxDialogSection, CxField, CxFieldGrid } from '../../components/ui/CxDialog';
import './mappingListEditor.css';
import { MappingListDto, MappingItemDto } from '../services/MappingListService';
import { listToSave } from '../utils/mappingList';
import IconPicker from '../modules/aggrid/properties/components/IconPicker';
import { ICON_CATALOG } from '../modules/aggrid/shared/iconCatalog';

interface MappingListEditorProps {
  mappingList: MappingListDto | null;
  onSave: (listData: MappingListDto) => void;
  onCancel: () => void;
}

export const MappingListEditor: React.FC<MappingListEditorProps> = ({
  mappingList,
  onSave,
  onCancel
}) => {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState('general');
  const [items, setItems] = useState<MappingItemDto[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [openIconPickerIndex, setOpenIconPickerIndex] = useState<number | null>(null);

  useEffect(() => {
    if (mappingList) {
      setName(mappingList.name);
      setDescription(mappingList.description || '');
      setType(mappingList.type);
      setItems(mappingList.items || []);
    } else {
      // Reset for new list
      setName('');
      setDescription('');
      setType('general');
      setItems([]);
    }
    setErrors({});
  }, [mappingList]);

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!name.trim()) {
      newErrors.name = t('lists.nameRequired', { defaultValue: 'Name is required' });
    }

    if (items.length === 0) {
      newErrors.items = t('lists.itemRequired', { defaultValue: 'At least one mapping entry is required' });
    }

    // Validate items
    items.forEach((item, index) => {
      // Check if either sourceValue or sourceValues has content
      const hasSourceValue = item.sourceValue?.trim();
      const hasSourceValues = item.sourceValues && item.sourceValues.length > 0 && item.sourceValues.some(sv => sv.trim());
      
      if (!hasSourceValue && !hasSourceValues) {
        newErrors[`item_${index}_source`] = t('lists.sourceRequired', { defaultValue: 'At least one source value is required' });
      }
      if (!item.displayValue.trim()) {
        newErrors[`item_${index}_display`] = t('lists.displayRequired', { defaultValue: 'Display value is required' });
      }
      // A short label is optional. Existing vocabulary items remain editable.

    });

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSave = () => {
    if (!validateForm()) {
      return;
    }

    // The loaded object remains the truth - the form only puts its
    // own fields over it (see listToSave).
    onSave(listToSave(mappingList, { name, description, type, items }));
  };

  const addItem = () => {
    setItems([...items, {
      sourceValue: '',
      sourceValues: [],
      displayValue: '',
      textValue: '',
      customRenderer: '',
      sortOrder: items.length,
      isActive: true
    }]);
  };

  const removeItem = (index: number) => {
    const newItems = [...items];
    newItems.splice(index, 1);
    setItems(newItems);
  };

  const updateItem = (index: number, updates: Partial<MappingItemDto>) => {
    const newItems = [...items];
    newItems[index] = { ...newItems[index], ...updates };
    setItems(newItems);
  };

  const moveItem = (fromIndex: number, toIndex: number) => {
    const newItems = [...items];
    const [movedItem] = newItems.splice(fromIndex, 1);
    newItems.splice(toIndex, 0, movedItem);
    setItems(newItems);
  };

  const isEditing = mappingList !== null;

  const sourceToggle = (item: MappingItemDto, index: number) => {
    const useMultiple = !!(item.sourceValues && item.sourceValues.length > 0);
    if (useMultiple) {
      // Switch to single
      updateItem(index, {
        sourceValue: item.sourceValues?.[0] || '',
        sourceValues: []
      });
    } else {
      // Switch to multiple
      updateItem(index, {
        sourceValue: '',
        sourceValues: item.sourceValue ? [item.sourceValue] : ['']
      });
    }
  };

  const colorField = (label: string, value: string, onChange: (v: string) => void) => (
    <CxField label={label}>
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="cx-mle__color" />
    </CxField>
  );

  return (
    <CxDialog
      onClose={onCancel}
      size="xl"
      title={isEditing
        ? t('lists.editTitle', { defaultValue: 'Edit list: {{name}}', name: mappingList.name })
        : t('lists.createTitle', { defaultValue: 'Create list' })}
      closeLabel={t('close', { defaultValue: 'Close' })}
      testId="mapping-list-editor"
      footerStart={items.length > 0
        ? t('listManager.entryCount', { defaultValue: '{{count}} entries', count: items.length })
        : undefined}
      footer={(
        <>
          <button type="button" onClick={onCancel} className="cx-btn">
            {t('common.cancel', { defaultValue: 'Cancel' })}
          </button>
          <button type="button" onClick={handleSave} className="cx-btn cx-btn--primary">
            <Save size={13} aria-hidden="true" />
            {isEditing ? t('lists.saveChanges', { defaultValue: 'Save changes' }) : t('lists.createList', { defaultValue: 'Create list' })}
          </button>
        </>
      )}
    >
      <CxDialogSection title={t('lists.basicInfo', { defaultValue: 'Basic information' })}>
        <CxFieldGrid>
          <CxField
            label={t('lists.nameLabel', { defaultValue: 'Name *' })}
            htmlFor="mle-name"
            error={errors.name}
          >
            <input
              id="mle-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={errors.name ? 'cx-dlg-input cx-dlg-input--invalid' : 'cx-dlg-input'}
              aria-invalid={errors.name ? true : undefined}
              placeholder={t('editor.mappingListName', { defaultValue: 'Name of the mapping list' })}
            />
          </CxField>
          <CxField label={t('lists.description', { defaultValue: 'Description' })} htmlFor="mle-description">
            <input
              id="mle-description"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="cx-dlg-input"
              placeholder={t('lists.descriptionPlaceholder', { defaultValue: 'Optional description of the list' })}
            />
          </CxField>
        </CxFieldGrid>
      </CxDialogSection>

      <CxDialogSection
        title={t('lists.entries', { defaultValue: 'Mapping entries' })}
        actions={items.length > 0 && (
          <button type="button" onClick={addItem} className="cx-btn">
            <Plus size={13} aria-hidden="true" />
            {t('lists.addEntry', { defaultValue: 'Add entry' })}
          </button>
        )}
      >
        {errors.items && <span className="cx-dlg-field__error" role="alert">{errors.items}</span>}

        {items.length === 0 ? (
          <div className="cx-dlg-box cx-mle__empty">
            <p className="cx-empty__title">{t('lists.noEntries', { defaultValue: 'No mapping entries yet' })}</p>
            <button type="button" onClick={addItem} className="cx-btn" style={{ marginTop: 10 }}>
              <Plus size={13} aria-hidden="true" />
              {t('lists.addFirstEntry', { defaultValue: 'Add the first entry' })}
            </button>
          </div>
        ) : (
          <div className="cx-dlg-box cx-mle">
            <div className="cx-mle__row cx-mle__row--head" aria-hidden="true">
              <span>#</span>
              <span>{t('lists.sourceValues', { defaultValue: 'Source value(s) *' })}</span>
              <span>{t('lists.displayValue', { defaultValue: 'Display value *' })}</span>
              <span>{t('lists.textValueOptional', { defaultValue: 'Short text (optional)' })}</span>
              <span>{t('lists.rendering', { defaultValue: 'Rendering' })}</span>
              <span />
            </div>
            {items.map((item, index) => {
              const multiple = !!(item.sourceValues && item.sourceValues.length > 0);
              const sourceError = errors[`item_${index}_source`];
              const displayError = errors[`item_${index}_display`];
              const textError = errors[`item_${index}_text`];
              const nr = t('lists.entryNr', { defaultValue: 'Entry #{{nr}}', nr: index + 1 });
              return (
                <div key={index} className="cx-mle__entry">
                  <div className="cx-mle__row">
                    <span className="cx-mle__nr" title={nr}>{index + 1}</span>

                    <div className="cx-dlg-field">
                      {!multiple && (
                        <input
                          type="text"
                          value={item.sourceValue || ''}
                          onChange={(e) => updateItem(index, { sourceValue: e.target.value })}
                          className={sourceError ? 'cx-dlg-input cx-dlg-input--invalid' : 'cx-dlg-input'}
                          aria-label={`${nr}: ${t('lists.sourceValues', { defaultValue: 'Source value(s) *' })}`}
                          placeholder={t('lists.sourceValuePlaceholder', { defaultValue: 'e.g. 1, active, EUR' })}
                        />
                      )}
                      {multiple && item.sourceValues.map((sourceVal, svIndex) => (
                        <div key={svIndex} className="cx-dlg-field__row">
                          <input
                            type="text"
                            value={sourceVal}
                            onChange={(e) => {
                              const newSourceValues = [...(item.sourceValues || [])];
                              newSourceValues[svIndex] = e.target.value;
                              updateItem(index, { sourceValues: newSourceValues });
                            }}
                            className={sourceError ? 'cx-dlg-input cx-dlg-input--invalid' : 'cx-dlg-input'}
                            placeholder={t('lists.sourceValueNr', { defaultValue: 'Source value {{nr}}', nr: svIndex + 1 })}
                          />
                          {item.sourceValues.length > 1 && (
                            <button
                              type="button"
                              className="cx-btn cx-btn--icon"
                              onClick={() => {
                                const newSourceValues = [...(item.sourceValues || [])];
                                newSourceValues.splice(svIndex, 1);
                                updateItem(index, { sourceValues: newSourceValues });
                              }}
                              aria-label={t('widget.remove', { defaultValue: 'Remove' })}
                            >
                              <X size={13} aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      ))}
                      <div className="cx-mle__links">
                        {multiple && (
                          <button
                            type="button"
                            className="cx-mle__link"
                            onClick={() => {
                              const newSourceValues = [...(item.sourceValues || []), ''];
                              updateItem(index, { sourceValues: newSourceValues });
                            }}
                          >
                            <Plus size={11} aria-hidden="true" />
                            {t('lists.addSourceValue', { defaultValue: 'Add source value' })}
                          </button>
                        )}
                        <button type="button" className="cx-mle__link" onClick={() => sourceToggle(item, index)}>
                          {multiple ? t('lists.singleValue', { defaultValue: 'Single' }) : t('lists.multiValue', { defaultValue: 'Multiple' })}
                        </button>
                      </div>
                      {sourceError && <span className="cx-dlg-field__error" role="alert">{sourceError}</span>}
                    </div>

                    <div className="cx-dlg-field">
                      <input
                        type="text"
                        value={item.displayValue}
                        onChange={(e) => updateItem(index, { displayValue: e.target.value })}
                        className={displayError ? 'cx-dlg-input cx-dlg-input--invalid' : 'cx-dlg-input'}
                        aria-label={`${nr}: ${t('lists.displayValue', { defaultValue: 'Display value *' })}`}
                        placeholder={t('lists.displayValuePlaceholder', { defaultValue: 'e.g. Active, Euro, ...' })}
                      />
                      {displayError && <span className="cx-dlg-field__error" role="alert">{displayError}</span>}
                    </div>

                    <div className="cx-dlg-field">
                      <input
                        type="text"
                        value={item.textValue || ''}
                        onChange={(e) => updateItem(index, { textValue: e.target.value })}
                        className="cx-dlg-input"
                        aria-label={`${nr}: ${t('lists.textValueOptional', { defaultValue: 'Short text (optional)' })}`}
                        placeholder={t('lists.textValuePlaceholder', { defaultValue: 'e.g. Active, EUR, ...' })}
                      />
                      {textError && <span className="cx-dlg-field__error" role="alert">{textError}</span>}
                    </div>

                    <select
                      value={item.customRenderer || ''}
                      onChange={(e) => updateItem(index, { customRenderer: e.target.value })}
                      className="cx-dlg-input"
                      aria-label={`${nr}: ${t('lists.rendering', { defaultValue: 'Rendering' })}`}
                    >
                      <option value="">{t('lists.renderText', { defaultValue: 'Text' })}</option>
                      <option value="badge">{t('lists.renderBadge', { defaultValue: 'Badge' })}</option>
                      <option value="icon">{t('lists.renderIcon', { defaultValue: 'Icon only' })}</option>
                      <option value="icon-text">{t('lists.renderIconText', { defaultValue: 'Icon + text' })}</option>
                      <option value="flag">{t('lists.renderFlag', { defaultValue: 'Flag' })}</option>
                    </select>

                    <div className="cx-mle__actions">
                      <button
                        type="button"
                        className="cx-btn cx-btn--icon"
                        onClick={() => moveItem(index, index - 1)}
                        disabled={index === 0}
                        title={t('widget.moveUp', { defaultValue: 'Move up' })}
                        aria-label={t('widget.moveUp', { defaultValue: 'Move up' })}
                      >
                        <ArrowUp size={13} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="cx-btn cx-btn--icon"
                        onClick={() => moveItem(index, index + 1)}
                        disabled={index === items.length - 1}
                        title={t('widget.moveDown', { defaultValue: 'Move down' })}
                        aria-label={t('widget.moveDown', { defaultValue: 'Move down' })}
                      >
                        <ArrowDown size={13} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="cx-btn cx-btn--icon cx-btn--danger"
                        onClick={() => removeItem(index)}
                        title={t('widget.remove', { defaultValue: 'Remove' })}
                        aria-label={t('widget.remove', { defaultValue: 'Remove' })}
                      >
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {/* Badge colors */}
                  {item.customRenderer === 'badge' && (
                    <div className="cx-mle__extra">
                      {colorField(t('props.common.background', { defaultValue: 'Background' }),
                        item.backgroundColor || '#e8e9ec', v => updateItem(index, { backgroundColor: v }))}
                      {colorField(t('props.common.textColor', { defaultValue: 'Text colour' }),
                        item.textColor || '#16181d', v => updateItem(index, { textColor: v }))}
                    </div>
                  )}

                  {/* Icon selection and colors */}
                  {(item.customRenderer === 'icon' || item.customRenderer === 'icon-text') && (
                    <div className="cx-mle__extra">
                      <CxField label={t('componentProps.menu.icon', { defaultValue: 'Icon' })}>
                        <div className="cx-dlg-field__row">
                          <button
                            type="button"
                            className="cx-btn"
                            onClick={() => setOpenIconPickerIndex(openIconPickerIndex === index ? null : index)}
                            aria-expanded={openIconPickerIndex === index}
                          >
                            {item.iconName && ICON_CATALOG[item.iconName] && ICON_CATALOG[item.iconName]({
                              size: 14,
                              color: item.iconColor || undefined
                            })}
                            {item.iconName || t('lists.selectIcon', { defaultValue: 'Select icon' })}
                          </button>
                        </div>
                      </CxField>
                      {colorField(t('lists.iconColor', { defaultValue: 'Icon color' }),
                        item.iconColor || '#1f2937', v => updateItem(index, { iconColor: v }))}
                      {colorField(t('lists.backgroundColor', { defaultValue: 'Background color' }),
                        item.backgroundColor || '#ffffff', v => updateItem(index, { backgroundColor: v }))}
                      {item.customRenderer === 'icon-text' && colorField(t('lists.textColor', { defaultValue: 'Text color' }),
                        item.textColor || '#16181d', v => updateItem(index, { textColor: v }))}
                      {openIconPickerIndex === index && (
                        <div className="cx-mle__picker">
                          <IconPicker
                            value={item.iconName}
                            onChange={(iconName) => {
                              updateItem(index, {
                                iconName,
                                iconDisplayMode: item.customRenderer === 'icon' ? 'icon' : 'icon-text'
                              });
                              setOpenIconPickerIndex(null);
                            }}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CxDialogSection>
    </CxDialog>
  );
};

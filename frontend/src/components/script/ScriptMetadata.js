// ScriptMetadata.js - Component for displaying and editing script metadata
import React, { useState, useEffect } from 'react';
import { Info, Edit2, Save, Clock, User, Tag, Code } from 'lucide-react';
import { RiJavascriptLine } from "react-icons/ri";
import useDynamicTranslation from '../../hooks/useDynamicTranslation';

const getLanguageIcon = () => <RiJavascriptLine className="text-amber-500" size={16} />;

const getLanguageDisplay = () => ({
  name: 'JavaScript',
  icon: getLanguageIcon()
});

const ScriptMetadata = ({ 
  script, 
  onUpdate,
  readOnly = false
}) => {
  const { translate } = useDynamicTranslation('componentScript');
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    language: 'javascript',
    category: '',
    tags: ''
  });
  
  // Update form data when script changes
  useEffect(() => {
    if (script) {
      setFormData({
        name: script.name || '',
        description: script.description || '',
        language: script.language || 'javascript',
        category: script.category || '',
        tags: Array.isArray(script.tags) ? script.tags.join(', ') : script.tags || ''
      });
    }
  }, [script]);

  // Format date for display
  const formatDate = (dateString) => {
    if (!dateString) return '';
    
    const date = new Date(dateString);
    return new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(date);
  };
  
  // Handle form input changes
  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };
  
  // Handle form submission
  const handleSubmit = () => {
    if (!formData.name.trim()) return;
    
    // Process tags if provided
    const tags = formData.tags
      .split(',')
      .filter(tag => tag.trim())
      .map(tag => tag.trim());
    
    const updatedScript = {
      ...script,
      name: formData.name.trim(),
      description: formData.description.trim(),
      language: formData.language,
      category: formData.category.trim(),
      tags
    };
    
    if (onUpdate) {
      onUpdate(updatedScript);
    }
    
    setIsEditing(false);
  };
  
  // Cancel editing
  const handleCancel = () => {
    // Reset form data to current script values
    if (script) {
      setFormData({
        name: script.name || '',
        description: script.description || '',
        language: script.language || 'javascript',
        category: script.category || '',
        tags: Array.isArray(script.tags) ? script.tags.join(', ') : script.tags || ''
      });
    }
    
    setIsEditing(false);
  };
  
  if (!script) {
    return (
      <div
        className="rounded border p-4 text-xs text-gray-500 dark:text-gray-400 text-center"
        style={{ background: 'var(--apb-surface)', borderColor: 'var(--apb-border)' }}
      >
        {translate('componentProps.script.metadata.noScript', 'No script selected')}
      </div>
    );
  }

  return (
    <div
      className="rounded border overflow-hidden"
      style={{ background: 'var(--apb-surface)', borderColor: 'var(--apb-border)' }}
    >
      <div
        className="border-b px-4 py-2 flex justify-between items-center"
        style={{ background: 'var(--apb-surface-sunken)', borderColor: 'var(--apb-border)' }}
      >
        <div className="flex items-center gap-2">
          <Info size={14} className="text-gray-500 dark:text-gray-400" />
          <h3 className="text-xs font-semibold text-gray-700 dark:text-gray-300">
            {translate('componentProps.script.metadata.title', 'Script Properties')}
          </h3>
        </div>
        {!readOnly && !isEditing && (
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => setIsEditing(true)}
            title={translate('componentProps.script.metadata.edit', 'Edit Properties')}
          >
            <Edit2 size={13} className="mr-1" />
            Edit
          </button>
        )}
      </div>

      <div className="p-4">
        {isEditing ? (
          <div className="space-y-3 max-w-2xl">
            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                {translate('componentProps.script.metadata.name', 'Script Name')}
              </label>
              <input
                type="text"
                name="name"
                value={formData.name}
                onChange={handleChange}
                className="input input-sm w-full"
                placeholder={translate('componentProps.script.metadata.namePlaceholder', 'Enter script name')}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                {translate('componentProps.script.metadata.description', 'Description')}
              </label>
              <textarea
                name="description"
                value={formData.description}
                onChange={handleChange}
                rows={2}
                className="input input-sm w-full"
                placeholder={translate('componentProps.script.metadata.descriptionPlaceholder', 'Enter script description')}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                  {translate('componentProps.script.metadata.language', 'Language')}
                </label>
                <select
                  name="language"
                  value="javascript"
                  onChange={handleChange}
                  className="input input-sm w-full"
                  disabled
                >
                  <option value="javascript">JavaScript</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                  {translate('componentProps.script.metadata.category', 'Category')}
                </label>
                <input
                  type="text"
                  name="category"
                  value={formData.category}
                  onChange={handleChange}
                  className="input input-sm w-full"
                  placeholder={translate('componentProps.script.metadata.categoryPlaceholder', 'E.g. Transformation, Calculation, etc.')}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
                {translate('componentProps.script.metadata.tags', 'Tags')}
              </label>
              <input
                type="text"
                name="tags"
                value={formData.tags}
                onChange={handleChange}
                className="input input-sm w-full"
                placeholder={translate('componentProps.script.metadata.tagsPlaceholder', 'Enter tags separated by commas')}
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--apb-border)' }}>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={handleCancel}
              >
                {translate('componentProps.common.cancel', 'Cancel')}
              </button>
              <button
                type="button"
                className="btn-primary btn-sm"
                onClick={handleSubmit}
                disabled={!formData.name.trim()}
              >
                <Save size={13} className="mr-1" />
                {translate('componentProps.common.save', 'Save')}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <h4 className="text-sm font-semibold font-mono text-gray-900 dark:text-gray-100">{script.name}</h4>
              {script.description && (
                <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">{script.description}</p>
              )}
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-3 border-t" style={{ borderColor: 'var(--apb-border)' }}>
              <div>
                <div className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-1">
                  {getLanguageIcon(script.language) || <Code size={13} />}
                  <span>{translate('componentProps.script.metadata.language', 'Language')}</span>
                </div>
                <div className="text-xs font-medium text-gray-900 dark:text-gray-100">
                  {getLanguageDisplay(script.language || 'javascript').name}
                </div>
              </div>

              <div>
                <div className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-1">
                  <User size={12} />
                  <span>{translate('componentProps.script.metadata.author', 'Created By')}</span>
                </div>
                <div className="text-xs text-gray-900 dark:text-gray-100">{script.createdBy || 'Unknown'}</div>
              </div>

              <div>
                <div className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-1">
                  <Clock size={12} />
                  <span>{translate('componentProps.script.metadata.created', 'Created')}</span>
                </div>
                <div className="text-xs tabular-nums text-gray-900 dark:text-gray-100">{formatDate(script.createdAt) || '—'}</div>
              </div>

              <div>
                <div className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-1">
                  <Clock size={12} />
                  <span>{translate('componentProps.script.metadata.updated', 'Last Updated')}</span>
                </div>
                <div className="text-xs tabular-nums text-gray-900 dark:text-gray-100">{formatDate(script.updatedAt) || '—'}</div>
              </div>
            </div>

            {script.category && (
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-1">
                  {translate('componentProps.script.metadata.category', 'Category')}
                </div>
                <div className="text-xs text-gray-900 dark:text-gray-100">{script.category}</div>
              </div>
            )}

            {Array.isArray(script.tags) && script.tags.length > 0 && (
              <div>
                <div className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-1">
                  <Tag size={12} />
                  <span>{translate('componentProps.script.metadata.tags', 'Tags')}</span>
                </div>
                <div className="flex flex-wrap gap-1 mt-1">
                  {script.tags.map((tag, index) => (
                    <span
                      key={index}
                      className="inline-flex items-center px-2 py-0.5 rounded border text-xs font-mono text-gray-700 dark:text-gray-300"
                      style={{ background: 'var(--apb-surface-sunken)', borderColor: 'var(--apb-border)' }}
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default ScriptMetadata;

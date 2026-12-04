import React, { useState, useEffect } from 'react';
import TranslationService from '../../../services/TranslationService';
import LanguageService from '../../../services/LanguageService';
import { Download, Upload, AlertCircle } from 'lucide-react';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { Notice, SettingsRow, SettingsSection } from '../../ui/SettingsSection';

/**
 * Component for importing and exporting language translations
 */
const ImportExportTranslations = () => {
  const { translate } = useDynamicTranslation();
  const [languages, setLanguages] = useState([]);
  const [selectedLanguage, setSelectedLanguage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [importFile, setImportFile] = useState(null);
  const [jsonError, setJsonError] = useState(null);

  // Load languages when component mounts
  useEffect(() => {
    const loadLanguages = async () => {
      try {
        const data = await LanguageService.getActiveLanguages();
        setLanguages(data);

        if (data.length > 0) {
          // Select first language by default
          setSelectedLanguage(data[0].languageCode);
        }
      } catch (err) {
        console.error('Error loading languages:', err);
        setError(translate('componentProps.language.importExport.error.loading', 'Failed to load languages. Please try again.'));
      }
    };

    loadLanguages();
  }, []);

  // Handle language selection change
  const handleLanguageChange = e => {
    setSelectedLanguage(e.target.value);
  };

  // Handle export button click
  const handleExport = async () => {
    if (!selectedLanguage) {
      setError(translate('componentProps.language.importExport.export.noLanguage', 'Please select a language to export.'));
      return;
    }

    setIsLoading(true);
    setError(null);
    setSuccess(null);

    try {
      const exportData = await TranslationService.exportTranslations(selectedLanguage);

      // Create a downloadable JSON file
      const jsonData = JSON.stringify(exportData, null, 2);
      const blob = new Blob([jsonData], { type: 'application/json' });
      const url = URL.createObjectURL(blob);

      // Create link and trigger download
      const link = document.createElement('a');
      link.href = url;
      link.download = `translations-${selectedLanguage}.json`;
      document.body.appendChild(link);
      link.click();

      // Cleanup
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setSuccess(translate('componentProps.language.importExport.export.success', 'Successfully exported {lang} translations.', { lang: selectedLanguage }));
    } catch (err) {
      console.error('Error exporting translations:', err);
      setError(translate('componentProps.language.importExport.export.error', 'Failed to export translations: {error}', { error: err.message }));
    } finally {
      setIsLoading(false);
    }
  };

  // Handle file input change for import
  const handleFileChange = e => {
    const file = e.target.files[0];
    if (file) {
      setImportFile(file);
      setJsonError(null);

      // Validate JSON file
      const reader = new FileReader();
      reader.onload = event => {
        try {
          const json = JSON.parse(event.target.result);

          // Basic validation of import format
          if (!json.languageCode || !json.languageName || !json.translations) {
            setJsonError(
              translate(
                'componentProps.language.importExport.import.error.format',
                'Invalid translation file format. File must include languageCode, languageName, and translations properties.'
              )
            );
          }
        } catch (err) {
          setJsonError(translate('componentProps.language.importExport.import.error.json', 'Invalid JSON format. Please check the file and try again.'));
          setImportFile(null);
        }
      };
      reader.readAsText(file);
    }
  };

  // Handle import button click
  const handleImport = async () => {
    if (!importFile) {
      setError(translate('componentProps.language.importExport.import.error.noFile', 'Please select a file to import.'));
      return;
    }

    if (jsonError) {
      setError(jsonError);
      return;
    }

    setIsLoading(true);
    setError(null);
    setSuccess(null);

    try {
      const reader = new FileReader();

      // Return a promise for the file read
      const readFileAsJson = () => {
        return new Promise((resolve, reject) => {
          reader.onload = e => {
            try {
              const json = JSON.parse(e.target.result);
              resolve(json);
            } catch (err) {
              reject(new Error('Invalid JSON format'));
            }
          };
          reader.onerror = () => reject(new Error('Error reading file'));
          reader.readAsText(importFile);
        });
      };

      // Read file and import translations
      const importData = await readFileAsJson();
      const response = await TranslationService.importTranslations(importData);

      setSuccess(
        translate('componentProps.language.importExport.import.success', 'Successfully imported translations: {message}', { message: response.message })
      );

      // Reset file input
      setImportFile(null);
      document.getElementById('import-file').value = '';

      // Refresh language list in case a new one was added
      const updatedLanguages = await LanguageService.getActiveLanguages();
      setLanguages(updatedLanguages);
    } catch (err) {
      console.error('Error importing translations:', err);

      if (err.response && err.response.data && err.response.data.error) {
        setError(`Import failed: ${err.response.data.error}`);
      } else {
        setError(`Failed to import translations: ${err.message}`);
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-3" style={{ paddingTop: '12px' }}>
      {error && (
        <Notice tone="danger" role="alert">
          {error}
        </Notice>
      )}
      {success && (
        <Notice tone="ok" role="status">
          {success}
        </Notice>
      )}

      <SettingsSection
        title={translate('componentProps.language.importExport.export.title', 'Export Translations')}
        help={translate('componentProps.language.importExport.export.description', 'Export all translations for a specific language as a JSON file.')}
      >
        <SettingsRow htmlFor="export-language" label={translate('componentProps.language.importExport.export.language', 'Language')}>
          <select
            id="export-language"
            value={selectedLanguage}
            onChange={handleLanguageChange}
            className="cx-select cx-input--wide"
            disabled={isLoading || languages.length === 0}
          >
            {languages.length === 0 ? (
              <option value="">{translate('componentProps.language.importExport.export.noLanguages', 'No languages available')}</option>
            ) : (
              languages.map(language => (
                <option key={language.languageCode} value={language.languageCode}>
                  {language.languageName} ({language.languageCode})
                  {language.defaultLanguage ? ' ' + translate('componentProps.language.importExport.export.defaultLanguage', '(Default)') : ''}
                </option>
              ))
            )}
          </select>
          <button type="button" onClick={handleExport} disabled={isLoading || !selectedLanguage} className="cx-btn">
            <Download size={13} />
            {isLoading
              ? translate('componentProps.language.importExport.export.exporting', 'Exporting...')
              : translate('componentProps.language.importExport.export.button', 'Export')}
          </button>
        </SettingsRow>
      </SettingsSection>

      <SettingsSection
        title={translate('componentProps.language.importExport.import.title', 'Import Translations')}
        help={translate(
          'componentProps.language.importExport.import.description',
          "Import translations from a JSON file. If the language doesn't exist, it will be created."
        )}
      >
        <SettingsRow htmlFor="import-file" label={translate('componentProps.language.importExport.import.fileLabel', 'Import File (JSON)')}>
          <input
            id="import-file"
            type="file"
            accept=".json"
            onChange={handleFileChange}
            style={{ fontSize: '12px', color: 'var(--apb-text)' }}
            disabled={isLoading}
          />
          <button type="button" onClick={handleImport} disabled={isLoading || !importFile || jsonError} className="cx-btn cx-btn--primary">
            <Upload size={13} />
            {isLoading
              ? translate('componentProps.language.importExport.import.importing', 'Importing...')
              : translate('componentProps.language.importExport.import.button', 'Import')}
          </button>
          {jsonError && (
            <span className="inline-flex items-center gap-1" style={{ fontSize: '12px', color: 'var(--cs-danger-ink)' }}>
              <AlertCircle size={13} />
              {jsonError}
            </span>
          )}
        </SettingsRow>
        <SettingsRow top label={translate('componentProps.language.importExport.import.format', 'Expected format:')}>
          <pre
            className="cx-mono"
            style={{
              margin: 0,
              width: '100%',
              maxWidth: '460px',
              padding: '8px 10px',
              fontSize: '11px',
              lineHeight: 1.5,
              overflow: 'auto',
              background: 'var(--apb-surface-sunken)',
              border: '1px solid var(--apb-border)',
              borderRadius: 'var(--apb-radius-sm)',
              color: 'var(--apb-text)'
            }}
          >
            {`{
  "languageCode": "fr",
  "languageName": "Français",
  "translations": {
    "translation": {
      "savebutton": "Enregistrer",
      "app.title": "Titre de l'application"
    },
    "common": {
      "button.cancel": "Annuler"
    }
  }
}`}
          </pre>
        </SettingsRow>
      </SettingsSection>
    </div>
  );
};

export default ImportExportTranslations;

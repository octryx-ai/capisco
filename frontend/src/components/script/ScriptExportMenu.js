import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { Download } from 'lucide-react';
import { exportScript } from '../../utils/scriptImportExport';

/** The Export button of the script screen: the current script with or without metadata, or a batch export. */
const ScriptExportMenu = ({ currentScript, translate, onBatchExport }) => {
  const [exportDropdownOpen, setExportDropdownOpen] = useState(false);

  // withMetadata true writes a .mcscript file, false the raw code.
  const handleExport = (withMetadata, successKey, successFallback) => {
    if (!currentScript) return;

    const success = exportScript(currentScript, withMetadata);

    if (success) {
      toast.success(translate(successKey, successFallback));
    } else {
      toast.error(translate('componentProps.script.errors.exportFailed', 'Failed to export script'));
    }
  };

  const toggleExportDropdown = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setExportDropdownOpen(!exportDropdownOpen);
  };

  // Any click elsewhere closes the dropdown; the listener starts late so the opening click does not count.
  useEffect(() => {
    const handleClickOutside = () => {
      if (exportDropdownOpen) {
        setExportDropdownOpen(false);
      }
    };

    const timer = setTimeout(() => {
      document.addEventListener('click', handleClickOutside);
    }, 100);

    return () => {
      clearTimeout(timer);
      document.removeEventListener('click', handleClickOutside);
    };
  }, [exportDropdownOpen]);

  const itemClass = 'block w-full text-left px-3 py-1.5 text-xs text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800';

  return (
    <div className="relative">
      <button
        type="button"
        className="cx-btn"
        onClick={toggleExportDropdown}
      >
        <Download size={13} />
        {translate('componentProps.script.export.button', 'Export')}
      </button>

      {exportDropdownOpen && (
        <div
          className="absolute right-0 mt-1 w-60 rounded border z-20 py-1"
          style={{ background: 'var(--apb-surface)', borderColor: 'var(--apb-border)' }}
        >
          {currentScript && (
            <>
              <div
                className="px-3 py-1.5 border-b text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400"
                style={{ borderColor: 'var(--apb-border)' }}
              >
                {translate('componentProps.script.export.currentScript', 'Current Script')}
              </div>
              <button
                type="button"
                className={itemClass}
                onClick={(e) => {
                  e.stopPropagation();
                  handleExport(true, 'componentProps.script.success.exported', 'Script exported successfully');
                  setExportDropdownOpen(false);
                }}
              >
                {translate('componentProps.script.export.withMetadata', 'As .mcscript (with metadata)')}
              </button>
              <button
                type="button"
                className={itemClass}
                onClick={(e) => {
                  e.stopPropagation();
                  handleExport(false, 'componentProps.script.success.exportedRaw', 'Script code exported successfully');
                  setExportDropdownOpen(false);
                }}
              >
                {translate('componentProps.script.export.rawCode', 'As raw code (.js)')}
              </button>
              <div className="my-1 border-t" style={{ borderColor: 'var(--apb-border)' }} />
            </>
          )}
          <button
            type="button"
            className={itemClass}
            onClick={(e) => {
              e.stopPropagation();
              onBatchExport();
              setExportDropdownOpen(false);
            }}
          >
            {translate('componentProps.script.export.batchExport', 'Batch Export Scripts...')}
          </button>
        </div>
      )}
    </div>
  );
};

export default ScriptExportMenu;

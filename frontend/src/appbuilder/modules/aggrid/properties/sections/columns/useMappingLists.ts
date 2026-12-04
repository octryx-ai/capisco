import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import MappingListService, { MappingListDto, setAuthContext } from '../../../../../services/MappingListService';
import { useAuth } from '../../../../../../context/AuthContext';
import type { ColumnConfigs } from './columnConfigStore';

/**
 * The central mapping lists for the column editor: loaded once when the
 * columns card mounts, plus "save the local mappings of a column as a list"
 * (with the overwrite question). Same requests and payload as before.
 */
export function useMappingLists(getConfigs: () => ColumnConfigs) {
  const { t } = useTranslation();
  const { getBackendUrl, getApiHeaders } = useAuth();
  const [lists, setLists] = useState<MappingListDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState<{ column: string; name: string } | null>(null);
  const [overwrite, setOverwrite] = useState<{ name: string; column: string } | null>(null);
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const notify = (message: string, type: 'success' | 'error') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 3000);
  };

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        setAuthContext(getBackendUrl, getApiHeaders);
        setLists(await MappingListService.getAllMappingLists());
      } catch (err) {
        console.error('Error loading mapping lists:', err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [getBackendUrl, getApiHeaders]);

  const save = async (force = false) => {
    if (!saving || !saving.name.trim()) return;
    const { column } = saving;
    const mappings = getConfigs()[column]?.valueMappings || [];
    if (mappings.length === 0) return;
    try {
      setAuthContext(getBackendUrl, getApiHeaders);
      const listName = saving.name.trim();
      if (!force && await MappingListService.checkMappingListExists(listName)) {
        setOverwrite({ name: listName, column });
        return;
      }
      await MappingListService.createOrUpdateMappingListByName({
        name: listName,
        description: t('props.renderer.convertedFrom', { defaultValue: 'Converted from the value mappings of column "{{column}}"', column }),
        type: 'general',
        items: mappings.map((mapping, index) => ({
          sourceValue: mapping.sourceValue || '',
          sourceValues: mapping.sourceValues || [],
          displayValue: mapping.displayValue || '',
          textValue: mapping.textValue || '',
          customRenderer: mapping.customRenderer || '',
          customStyle: mapping.customStyle ? JSON.stringify(mapping.customStyle) : '',
          iconName: mapping.iconName || '',
          iconColor: mapping.iconColor || '',
          backgroundColor: mapping.backgroundColor || '',
          textColor: mapping.textColor || '',
          iconDisplayMode: mapping.iconDisplayMode || '',
          sortOrder: index,
          isActive: true
        }))
      } as any, force);
      setLists(await MappingListService.getAllMappingLists());
      setSaving(null);
      setOverwrite(null);
      notify(force ? t('props.renderer.listOverwritten', { defaultValue: 'List overwritten successfully.' })
        : t('props.renderer.listSaved', { defaultValue: 'List saved successfully.' }), 'success');
    } catch (err) {
      console.error('Error saving mapping list:', err);
      notify(t('props.renderer.listSaveFailed', { defaultValue: 'The list could not be saved' }), 'error');
    }
  };

  return {
    lists, loading, notification,
    saving, overwrite,
    startSaving: (column: string) => {
      if (!(getConfigs()[column]?.valueMappings || []).length) return;
      setSaving({ column, name: `${column} Mappings` });
    },
    setSavingName: (name: string) => setSaving(current => current ? { ...current, name } : current),
    cancelSaving: () => setSaving(null),
    cancelOverwrite: () => setOverwrite(null),
    save
  };
}

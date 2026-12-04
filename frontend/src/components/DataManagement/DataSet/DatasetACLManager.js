import React, { useState, useEffect } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { toast } from 'react-toastify';
import { Users, Trash2, Plus, Eye, Edit, Search, X } from 'lucide-react';
import axios from 'axios';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';
import { Loading } from '../../ui';
import { CxField } from '../../ui/CxDialog';
import { Notice } from '../../ui/SettingsSection';
import './datasetDialog.css';

const DatasetACLManager = ({ datasetId, onACLChange, initialACLs = [] }) => {
  const { getBackendUrl, getApiHeaders } = useAuth();
  const { translate } = useDynamicTranslation('componentDataset');
  const [acls, setACLs] = useState(initialACLs);
  const [availableGroups, setAvailableGroups] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isAddingACL, setIsAddingACL] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [selectedAccessType, setSelectedAccessType] = useState('READ');

  useEffect(() => {
    // Load available groups once on mount
    loadAvailableGroups();
  }, []);

  useEffect(() => {
    // Handle ACLs based on whether we have a datasetId or not
    if (datasetId) {
      loadACLs();
    } else {
      // For new datasets, just set loading to false since we don't need to load from server
      setIsLoading(false);
    }
  }, [datasetId]);

  // Separate effect to handle initialACLs changes for new datasets
  useEffect(() => {
    if (!datasetId && initialACLs) {
      setACLs(initialACLs);
    }
  }, [datasetId, initialACLs]);

  const loadACLs = async () => {
    try {
      setIsLoading(true);
      const response = await axios.get(
        `${getBackendUrl()}/api/datasets/${datasetId}/acl`,
        { headers: getApiHeaders() }
      );
      setACLs(response.data);
      if (onACLChange) {
        onACLChange(response.data);
      }
    } catch (error) {
      console.error('Error loading ACLs:', error);
      toast.error('Error loading access control list');
    } finally {
      setIsLoading(false);
    }
  };

  const loadAvailableGroups = async () => {
    try {
      const response = await axios.get(
        `${getBackendUrl()}/api/groups`,
        { headers: getApiHeaders() }
      );
      setAvailableGroups(response.data);
    } catch (error) {
      console.error('Error loading groups:', error);
      toast.error('Error loading groups');
    }
  };

  const addACL = async () => {
    if (!selectedGroup) {
      toast.error('Please select a group');
      return;
    }

    // Check if group already has access
    const existingACL = acls.find(acl => acl.group?.id === selectedGroup.id);
    if (existingACL) {
      toast.error('Group already has access to this dataset');
      return;
    }

    try {
      let newACL;
      
      if (datasetId) {
        // For existing datasets, make API call
        const request = {
          groupId: selectedGroup.id,
          accessType: selectedAccessType
        };

        const response = await axios.post(
          `${getBackendUrl()}/api/datasets/${datasetId}/acl`,
          request,
          { headers: getApiHeaders() }
        );
        newACL = response.data;
      } else {
        // For new datasets, create a temporary ACL object
        newACL = {
          id: Date.now(), // temporary ID
          group: selectedGroup,
          accessType: selectedAccessType,
          createdAt: new Date().toISOString()
        };
      }

      const updatedACLs = [...acls, newACL];
      setACLs(updatedACLs);
      setSelectedGroup(null);
      setSelectedAccessType('READ');
      setIsAddingACL(false);
      setSearchTerm('');
      toast.success('Group access added successfully');
      
      if (onACLChange) {
        onACLChange(updatedACLs);
      }
    } catch (error) {
      console.error('Error adding ACL:', error);
      if (error.response?.status === 400) {
        toast.error('Group already has access to this dataset');
      } else {
        toast.error('Error adding group access');
      }
    }
  };

  const removeACL = async (aclId) => {
    try {
      if (datasetId && typeof aclId === 'number' && aclId > 1000000) {
        // For existing datasets with real IDs, make API call
        await axios.delete(
          `${getBackendUrl()}/api/datasets/${datasetId}/acl/${aclId}`,
          { headers: getApiHeaders() }
        );
      }
      // For new datasets or temporary ACLs, just remove from local state

      const updatedACLs = acls.filter(acl => acl.id !== aclId);
      setACLs(updatedACLs);
      toast.success('Group access removed successfully');
      
      if (onACLChange) {
        onACLChange(updatedACLs);
      }
    } catch (error) {
      console.error('Error removing ACL:', error);
      toast.error('Error removing group access');
    }
  };

  const updateACL = async (aclId, accessType) => {
    try {
      if (datasetId && typeof aclId === 'number' && aclId > 1000000) {
        // For existing datasets with real IDs, make API call
        const request = { accessType };
        const response = await axios.put(
          `${getBackendUrl()}/api/datasets/${datasetId}/acl/${aclId}`,
          request,
          { headers: getApiHeaders() }
        );

        const updatedACLs = acls.map(acl => 
          acl.id === aclId ? response.data : acl
        );
        setACLs(updatedACLs);
      } else {
        // For new datasets, update local state
        const updatedACLs = acls.map(acl => 
          acl.id === aclId ? { ...acl, accessType } : acl
        );
        setACLs(updatedACLs);
      }
      
      toast.success('Access type updated successfully');
      
      if (onACLChange) {
        const updatedACLs = acls.map(acl => 
          acl.id === aclId ? { ...acl, accessType } : acl
        );
        onACLChange(updatedACLs);
      }
    } catch (error) {
      console.error('Error updating ACL:', error);
      toast.error('Error updating access type');
    }
  };

  const getAccessTypeIcon = (accessType) => {
    return accessType === 'READ' ? <Eye size={11} aria-hidden="true" /> : <Edit size={11} aria-hidden="true" />;
  };

  const getAccessTypeBadge = (accessType) => (
    <span className={`cx-badge cx-badge--sm ${accessType === 'READ' ? 'cx-badge--info' : 'cx-badge--ok'}`}>
      {getAccessTypeIcon(accessType)}
      <span>{accessType === 'READ' ? 'Read' : 'Read/Write'}</span>
    </span>
  );

  const filteredGroups = availableGroups.filter(group => {
    const matchesSearch = group.name.toLowerCase().includes(searchTerm.toLowerCase());
    const notAlreadyAdded = !acls.some(acl => acl.group.id === group.id);
    return matchesSearch && notAlreadyAdded;
  });

  if (isLoading) {
    return (
      <Loading label="Loading access control list..." />
    );
  }

  const closeAddForm = () => {
    setIsAddingACL(false);
    setSelectedGroup(null);
    setSearchTerm('');
  };

  return (
    <div className="cx-dlg-section dataset-wizard-acl">
      {/* Header */}
      <div className="cx-dlg-section__head">
        <h3 className="cx-dlg-section__title">
          {translate('componentProps.dataset.acl.title', 'Access Control List')}
        </h3>
        <button
          type="button"
          onClick={() => setIsAddingACL(true)}
          className="cx-btn"
        >
          <Plus size={13} aria-hidden="true" />
          {translate('componentProps.dataset.acl.add', 'Add Group')}
        </button>
      </div>

      {/* Add ACL Form */}
      {isAddingACL && (
        <div className="cx-dlg-box cx-dlg-box--sunken cx-dlg-box--pad cx-dlg-section">
          <div className="cx-dlg-section__head">
            <h4 className="cx-dlg-section__title">
              {translate('componentProps.dataset.acl.add.title', 'Add Group Access')}
            </h4>
            <button
              type="button"
              onClick={closeAddForm}
              className="cx-btn cx-btn--icon"
              aria-label={translate('componentProps.dataset.acl.cancel', 'Cancel')}
            >
              <X size={14} />
            </button>
          </div>

          <div className="cx-dlg-grid">
            {/* Group Search */}
            <CxField label={translate('componentProps.dataset.acl.group', 'Group')}>
              <div className="dataset-wizard-search" style={{ position: 'relative' }}>
                <Search size={14} aria-hidden="true" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={translate('componentProps.dataset.acl.search.placeholder', 'Search groups...')}
                  className="cx-dlg-input"
                  aria-label={translate('componentProps.dataset.acl.group', 'Group')}
                />
                {/* Group Selection */}
                {searchTerm && !(selectedGroup && selectedGroup.name === searchTerm) && (
                  <div className="cx-dlg-pop">
                    {filteredGroups.length > 0 ? (
                      filteredGroups.map(group => (
                        <button
                          type="button"
                          key={group.id}
                          onClick={() => {
                            setSelectedGroup(group);
                            setSearchTerm(group.name);
                          }}
                          className="cx-dlg-pop__item"
                        >
                          <span className="cx-dlg-pop__line">
                            <span className="cx-dlg-pop__name">{group.name}</span>
                            {group.rowLevelSecurity && (
                              <span className="cx-badge cx-badge--sm cx-badge--warn">RLS</span>
                            )}
                          </span>
                          {group.description && (
                            <span className="cx-dlg-pop__desc" style={{ display: 'block', marginLeft: 0 }}>{group.description}</span>
                          )}
                        </button>
                      ))
                    ) : (
                      <div className="cx-dlg-pop__empty">
                        {translate('componentProps.dataset.acl.no.groups', 'No available groups found')}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </CxField>

            {/* Access Type */}
            <CxField label={translate('componentProps.dataset.acl.access.type', 'Access Type')}>
              <select
                value={selectedAccessType}
                onChange={(e) => setSelectedAccessType(e.target.value)}
                className="cx-dlg-input"
                aria-label={translate('componentProps.dataset.acl.access.type', 'Access Type')}
              >
                <option value="READ">Read Only</option>
                <option value="READ_WRITE">Read/Write</option>
              </select>
            </CxField>

            {/* Add Button */}
            <div className="cx-dlg-field--full cx-dlg-actions" style={{ justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={closeAddForm}
                className="cx-btn"
              >
                {translate('componentProps.dataset.acl.cancel', 'Cancel')}
              </button>
              <button
                type="button"
                onClick={addACL}
                disabled={!selectedGroup}
                className="cx-btn"
              >
                {translate('componentProps.dataset.acl.add.button', 'Add Access')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ACL List */}
      {acls.length > 0 ? (
        <div className="dataset-wizard-list" style={{ maxHeight: 'none' }}>
          {acls.map((acl) => (
            <div key={acl.id} className="dataset-wizard-list__row" style={{ alignItems: 'flex-start', padding: '8px 10px' }}>
              <Users size={14} className="cx-dlg-muted" style={{ marginTop: 2, flexShrink: 0 }} aria-hidden="true" />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="cx-dlg-field__row">
                  <span className="cx-dlg-strong">{acl.group.name}</span>
                  {acl.group.rowLevelSecurity && (
                    <span className="cx-badge cx-badge--sm cx-badge--warn">RLS</span>
                  )}
                </div>
                {acl.group.description && (
                  <div className="cx-dlg-field__help">{acl.group.description}</div>
                )}
                {acl.group.rowLevelSecurity && (
                  <div className="cx-dlg-field__help cx-dlg-mono" style={{ fontSize: 11 }}>
                    {acl.group.rowLevelSecurity}
                  </div>
                )}
              </div>
              <div className="cx-dlg-field__row" style={{ flexShrink: 0 }}>
                {getAccessTypeBadge(acl.accessType)}
                <select
                  value={acl.accessType}
                  onChange={(e) => updateACL(acl.id, e.target.value)}
                  className="cx-dlg-input cx-dlg-input--sm"
                  style={{ width: 120 }}
                  aria-label={translate('componentProps.dataset.acl.access.type', 'Access Type')}
                >
                  <option value="READ">Read Only</option>
                  <option value="READ_WRITE">Read/Write</option>
                </select>
                <button
                  type="button"
                  onClick={() => removeACL(acl.id)}
                  className="cx-btn cx-btn--icon cx-btn--danger"
                  aria-label={translate('deletebutton', 'Delete')}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="dataset-wizard-list">
          <div className="dataset-wizard-list__state">
            <strong>{translate('componentProps.dataset.acl.empty.title', 'No Access Control Configured')}</strong>
            <span>{translate('componentProps.dataset.acl.empty.description', 'Add groups to control who can access this dataset.')}</span>
          </div>
        </div>
      )}

      {/* Info Box */}
      <Notice tone="info" title={translate('componentProps.dataset.acl.info.title', 'Access Control Information')}>
        <ul className="dataset-wizard-tips">
          <li>{translate('componentProps.dataset.acl.info.read', 'Read Only: Groups can query the dataset')}</li>
          <li>{translate('componentProps.dataset.acl.info.write', 'Read/Write: Groups can query and modify the dataset')}</li>
          <li>{translate('componentProps.dataset.acl.info.rls', 'Groups with RLS clauses will have row-level filtering applied')}</li>
        </ul>
      </Notice>
    </div>
  );
};

export default DatasetACLManager;

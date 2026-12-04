import React from 'react';
import { X, AlertTriangle } from 'lucide-react';
import { DialogShell } from '../ui';

const DeleteConfirmationModal = ({
  isOpen,
  onClose,
  onConfirm,
  title = "Confirm Deletion",
  message = "Are you sure you want to delete this item? This action cannot be undone.",
  confirmText = "Delete",
  cancelText = "Cancel",
  isLoading = false
}) => {
  if (!isOpen) return null;

  return (
    <DialogShell onClose={onClose} width="28rem" labelledBy="deleteconfirmationmodal-dialog-title" role="alertdialog">
      <div className="p-6">
          <div className="flex justify-between items-center mb-4">
            <h2 id="deleteconfirmationmodal-dialog-title" className="text-base font-semibold text-red-700 flex items-center">
              <AlertTriangle size={20} className="mr-2" /> {title}
            </h2>
            <button onClick={onClose} disabled={isLoading} className="btn-icon">
              <X size={24} />
            </button>
          </div>
          <p className="text-gray-700 mb-6">
            {message}
          </p>
          <div className="flex justify-end space-x-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isLoading}
              className="btn-secondary"
            >
              {cancelText}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={isLoading}
              className="btn-danger disabled:cursor-not-allowed"
            >
              {isLoading ? 'Deleting...' : confirmText}
            </button>
          </div>
      </div>
    </DialogShell>
  );
};

export default DeleteConfirmationModal;

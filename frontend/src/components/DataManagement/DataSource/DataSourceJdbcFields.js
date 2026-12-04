import React from 'react';
import { CxField, CxFieldGrid } from '../../ui/CxDialog';

export default function DataSourceJdbcFields({ formData, handleChange, keepHint, secretInput }) {
  return (
    <>
      {/* Connection Method Switch - Only for DATABASE type */}
      {formData.sourceType === 'DATABASE' && (
        <label className="cx-dlg-check" htmlFor="useCustomUrl">
          <input
            type="checkbox"
            id="useCustomUrl"
            name="useCustomUrl"
            checked={formData.useCustomUrl}
            onChange={handleChange}
          />
          Use custom connection URL
        </label>
      )}

      {/* JDBC Configuration - Only for DATABASE type */}
      {formData.sourceType === 'DATABASE' && (
        formData.useCustomUrl ? (
          /* Custom URL Input */
          <CxField label="Connection URL" htmlFor="connectionUrl" required>
            <input
              type="text"
              id="connectionUrl"
              name="connectionUrl"
              required
              value={formData.connectionUrl}
              onChange={handleChange}
              className="cx-dlg-input cx-dlg-input--mono"
              placeholder="jdbc:mysql://localhost:3306/db_name"
            />
          </CxField>
        ) : (
          /* Guided Connection Setup */
          <CxFieldGrid>
          <CxField label="Host" htmlFor="host" required>
            <input
              type="text"
              id="host"
              name="host"
              required
              value={formData.host}
              onChange={handleChange}
              className="cx-dlg-input"
              placeholder="localhost or IP address"
            />
          </CxField>
          <CxField label="Port" htmlFor="port" required>
            <input
              type="number"
              id="port"
              name="port"
              required
              value={formData.port}
              onChange={handleChange}
              className="cx-dlg-input"
              placeholder="3306"
            />
          </CxField>
          <CxField label="Database" htmlFor="database" required>
            <input
              type="text"
              id="database"
              name="database"
              required
              value={formData.database}
              onChange={handleChange}
              className="cx-dlg-input"
              placeholder="my_database"
            />
          </CxField>
          <CxField label="Schema" htmlFor="schema">
            <input
              type="text"
              id="schema"
              name="schema"
              value={formData.schema || ''}
              onChange={handleChange}
              className="cx-dlg-input"
              placeholder="public"
            />
          </CxField>
          <CxField label="Username" htmlFor="username">
            <input
              type="text"
              id="username"
              name="username"
              value={formData.username || ''}
              onChange={handleChange}
              className="cx-dlg-input"
              placeholder="db_user"
            />
          </CxField>
          <CxField label="Password" htmlFor="password" help={keepHint}>
            {secretInput({
              id: 'password',
              name: 'password',
              value: formData.password || '',
              placeholder: '••••••••',
            })}
          </CxField>
        </CxFieldGrid>
        )
      )}
    </>
  );
}

import React from 'react';
import { testHttpConnection } from '../httpConnectionTest';

export default function HttpRequestNodePanel({ ctx }) {
  const { handleNodeChange, saveNodeConfiguration, selectedNode, t } = ctx;
  return (
    <>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">HTTP Method</label>
        <select
          value={selectedNode.data.configuration?.method || 'GET'}
          onChange={e =>
            handleNodeChange(selectedNode.id, {
              configuration: {
                ...selectedNode.data.configuration,
                method: e.target.value
              }
            })
          }
          className="input w-full"
        >
          <option value="GET">GET</option>
          <option value="POST">POST</option>
          <option value="PUT">PUT</option>
          <option value="DELETE">DELETE</option>
          <option value="PATCH">PATCH</option>
        </select>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">URL</label>
        <div className="flex gap-2">
          <input
            type="text"
            value={selectedNode.data.configuration?.url || ''}
            onChange={e =>
              handleNodeChange(selectedNode.id, {
                configuration: {
                  ...selectedNode.data.configuration,
                  url: e.target.value
                }
              })
            }
            placeholder="https://api.example.com/endpoint"
            className="input flex-1"
          />
          <button
            type="button"
            onClick={() => testHttpConnection(selectedNode.data.configuration)}
            disabled={!selectedNode.data.configuration?.url}
            className="btn-primary"
            title={t('componentProps.workflow.editor.testConnection', { defaultValue: 'Test connection' })}
          >
            Test
          </button>
        </div>
        <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">Supports variables: {'${input.field}, ${context.value}'}</div>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Headers (JSON)</label>
        <textarea
          value={
            selectedNode.data.configuration?.headers
              ? JSON.stringify(selectedNode.data.configuration.headers, null, 2)
              : '{\n  "Content-Type": "application/json"\n}'
          }
          onChange={e => {
            try {
              const headers = JSON.parse(e.target.value);
              handleNodeChange(selectedNode.id, {
                configuration: {
                  ...selectedNode.data.configuration,
                  headers
                }
              });
            } catch (error) {
              // Invalid JSON, keep typing
            }
          }}
          rows={3}
          className="input w-full font-mono"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Request Body (JSON)</label>
        <textarea
          value={selectedNode.data.configuration?.requestBody || ''}
          onChange={e =>
            handleNodeChange(selectedNode.id, {
              configuration: {
                ...selectedNode.data.configuration,
                requestBody: e.target.value
              }
            })
          }
          rows={3}
          placeholder='{\n  "key": "${input.value}"\n}'
          className="input w-full font-mono"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Timeout (ms)</label>
          <input
            type="number"
            value={selectedNode.data.configuration?.timeout || 5000}
            onChange={e =>
              handleNodeChange(selectedNode.id, {
                configuration: {
                  ...selectedNode.data.configuration,
                  timeout: parseInt(e.target.value)
                }
              })
            }
            className="input w-full"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Retries</label>
          <input
            type="number"
            min="0"
            max="5"
            value={selectedNode.data.configuration?.retries || 0}
            onChange={e =>
              handleNodeChange(selectedNode.id, {
                configuration: {
                  ...selectedNode.data.configuration,
                  retries: parseInt(e.target.value)
                }
              })
            }
            className="input w-full"
          />
        </div>
      </div>

      {/* Test Results Display */}
      <div id="testResults" className="mt-4" style={{ display: 'none' }}>
        <label className="block text-sm font-medium text-gray-700 mb-1">Test Result</label>
        <div id="testResultContent" className="p-3 border rounded-md text-sm">
          {/* Test result will be populated here */}
        </div>
      </div>

      {/* Save Configuration Button */}
      <div className="mt-4 pt-4 border-t border-gray-200">
        <div className="flex gap-2">
          <button type="button" onClick={() => saveNodeConfiguration(selectedNode.id)} className="btn-primary flex-1">
            Save Configuration
          </button>
          <button
            type="button"
            onClick={() => testHttpConnection(selectedNode.data.configuration)}
            disabled={!selectedNode.data.configuration?.url}
            className="btn-primary"
          >
            Test Connection
          </button>
        </div>
      </div>
    </>
  );
}

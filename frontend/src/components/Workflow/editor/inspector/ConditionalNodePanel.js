import React from 'react';
import { Plus } from 'lucide-react';

export default function ConditionalNodePanel({ ctx }) {
  const { handleNodeChange, selectedNode, t } = ctx;
  return (
    <>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Conditional Branches
        </label>

        {/* Existing branches */}
        <div className="space-y-3">
          {(selectedNode.data.configuration?.branches || []).map((branch, index) => (
            <div key={index} className="border border-gray-200 rounded-md p-3 bg-gray-50">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-gray-700">
                  {branch.type === 'if' ? 'IF' : 'ELIF'} Condition {index + 1}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const branches = [...(selectedNode.data.configuration?.branches || [])];
                    branches.splice(index, 1);
                    handleNodeChange(selectedNode.id, {
                      configuration: {
                        ...selectedNode.data.configuration,
                        branches
                      }
                    });
                  }}
                  className="btn-icon-danger"
                >
                  Remove
                </button>
              </div>

              <div className="space-y-2">
                <div>
                  <label className="block text-xs text-gray-600 mb-1">Branch Label</label>
                  <input
                    type="text"
                    value={branch.label || ''}
                    onChange={(e) => {
                      const branches = [...(selectedNode.data.configuration?.branches || [])];
                      branches[index] = { ...branch, label: e.target.value };
                      handleNodeChange(selectedNode.id, {
                        configuration: {
                          ...selectedNode.data.configuration,
                          branches
                        }
                      });
                    }}
                    placeholder={`Branch ${index + 1}`}
                    className="input input-sm w-full"
                  />
                </div>

                <div>
                  <label className="block text-xs text-gray-600 mb-1">Condition</label>
                  <input
                    type="text"
                    value={branch.condition || ''}
                    onChange={(e) => {
                      const branches = [...(selectedNode.data.configuration?.branches || [])];
                      branches[index] = { ...branch, condition: e.target.value };
                      handleNodeChange(selectedNode.id, {
                        configuration: {
                          ...selectedNode.data.configuration,
                          branches
                        }
                      });
                    }}
                    placeholder="input.status === 'active'"
                    className="input input-sm w-full font-mono"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Add new branch button */}
        <button
          type="button"
          onClick={() => {
            const branches = [...(selectedNode.data.configuration?.branches || [])];
            const newBranch = {
              type: branches.length === 0 ? 'if' : 'elif',
              label: `Branch ${branches.length + 1}`,
              condition: ''
            };
            branches.push(newBranch);
            handleNodeChange(selectedNode.id, {
              configuration: {
                ...selectedNode.data.configuration,
                branches
              }
            });
          }}
          className="btn-secondary w-full mt-2 border-dashed hover:border-gray-400"
        >
          <Plus size={16} className="mr-1" />
          Add {(selectedNode.data.configuration?.branches || []).length === 0 ? 'IF' : 'ELIF'} Condition
        </button>

        {/* ELSE branch toggle */}
        <div className="mt-3 pt-3 border-t border-gray-200">
          <label className="flex items-center">
            <input
              type="checkbox"
              checked={selectedNode.data.configuration?.hasElse || false}
              onChange={(e) => handleNodeChange(selectedNode.id, {
                configuration: {
                  ...selectedNode.data.configuration,
                  hasElse: e.target.checked
                }
              })}
              className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            <span className="ml-2 text-sm text-gray-700">Include ELSE branch</span>
          </label>
          <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
            The ELSE branch will execute if no conditions match
          </div>
        </div>

        {/* Help text */}
        <div className="mt-3 p-2 bg-blue-50 rounded-md text-xs text-blue-700">
          <div className="font-medium mb-1">Condition Examples:</div>
          <div className="space-y-1 font-mono text-xs">
            <div>input.status === "active"</div>
            <div>input.age &gt;= 18</div>
            <div>input.role === "admin" && input.verified</div>
            <div>input.items.length &gt; 0</div>
            <div>load_order.data[0].status === "open"</div>
            <div>{'${load_order.data.0.status}'} === "open"</div>
          </div>
          <div className="mt-1" data-testid="condition-path-note">
            Conditions are JavaScript: a list position is written [0]. A {'${path}'} placeholder, as in approval texts and
            summary fields, takes the dotted form .0. and becomes the value itself.
          </div>
        </div>
      </div>
    </>
  );
}

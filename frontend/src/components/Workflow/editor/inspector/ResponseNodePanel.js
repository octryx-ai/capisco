import React from 'react';
import ResponseTemplateBuilder from '../../ResponseTemplateBuilder';

export default function ResponseNodePanel({ ctx }) {
  const { handleNodeChange, selectedNode } = ctx;
  return (
    <>
      <ResponseTemplateBuilder
        label="Response Template"
        value={selectedNode.data.configuration?.responseTemplate}
        onChange={(template) => handleNodeChange(selectedNode.id, {
          configuration: {
            ...selectedNode.data.configuration,
            responseTemplate: template
          }
        })}
        templateType="response"
      />
    </>
  );
}

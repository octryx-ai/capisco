import { FormBuilderPropertiesShape, FormSchema } from './types';

export const SAMPLE_FORM_SCHEMA: FormSchema = {
  title: 'Customer onboarding',
  description: 'Capture the essential customer details, then start the onboarding workflow automatically.',
  submitLabel: 'Save',
  cancelLabel: 'Cancel',
  columns: 2,
  workflowName: 'create_customer_record',
  workflowPayloadVariable: 'payload',
  prefillVariable: 'selectedCustomer',
  exposeAsVariable: 'lastSubmittedCustomer',
  fields: [
    {
      id: 'firstName',
      label: 'First name',
      type: 'text',
      required: true,
      placeholder: 'Alex'
    },
    {
      id: 'lastName',
      label: 'Last name',
      type: 'text',
      required: true,
      placeholder: 'Miller'
    },
    {
      id: 'email',
      label: 'E-Mail',
      type: 'text',
      required: true,
      placeholder: 'customer@example.com'
    },
    {
      id: 'status',
      label: 'Status',
      type: 'select',
      required: true,
      options: [
        { label: 'Active', value: 'active' },
        { label: 'Inactive', value: 'inactive' },
        { label: 'Blocked', value: 'blocked' }
      ]
    },
    {
      id: 'tags',
      label: 'Tags',
      type: 'tags',
      placeholder: 'Separate keywords with a comma'
    },
    {
      id: 'rating',
      label: 'Customer satisfaction',
      type: 'rating',
      ratingMax: 5
    },
    {
      id: 'newsletterOptIn',
      label: 'Receive the newsletter',
      type: 'toggle',
      defaultValue: true
    },
    {
      id: 'notes',
      label: 'Notes',
      type: 'textarea',
      columnSpan: 2,
      placeholder: 'Further notes'
    }
  ]
};

export const createInitialProperties = (): FormBuilderPropertiesShape => ({
  schema: JSON.stringify(SAMPLE_FORM_SCHEMA, null, 2)
});

export const parseSchema = (schemaString?: string): FormSchema | null => {
  if (!schemaString) {
    return null;
  }
  try {
    const parsed = JSON.parse(schemaString);
    if (
      parsed &&
      typeof parsed === 'object' &&
      Array.isArray(parsed.fields) &&
      parsed.fields.every((field: any) => field && typeof field === 'object' && typeof field.id === 'string')
    ) {
      return parsed as FormSchema;
    }
  } catch (error) {
    console.error('Form schema parse error:', error);
  }
  return null;
};

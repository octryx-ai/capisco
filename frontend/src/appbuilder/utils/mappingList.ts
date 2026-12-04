import { MappingItemDto, MappingListDto } from '../services/MappingListService';

/**
 * What an entry's form can touch. Everything else on the entry stays as it was
 * loaded.
 */
export interface MappingListForm {
  name: string;
  description: string;
  type: string;
  items: MappingItemDto[];
}

/**
 * Builds the object to save by laying the form's edited fields over the LOADED object, so unknown fields survive.
 * When creating there is nothing loaded, so only the form state is used.
 */
export function listToSave(
  loaded: MappingListDto | null,
  form: MappingListForm
): MappingListDto {
  const description = form.description.trim();
  return {
    ...(loaded ?? {}),
    name: form.name.trim(),
    // An empty description means "none" - not the empty string.
    description: description || undefined,
    type: form.type,
    // The position follows from the order in the form; the rest of the entry
    // (text value, multi values, colours, id) stays untouched.
    items: form.items.map((entry, position) => ({ ...entry, sortOrder: position }))
  };
}

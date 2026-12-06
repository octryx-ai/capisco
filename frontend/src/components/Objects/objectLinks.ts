/**
 * Where an object opens: its type's custom page when it names one ("{id}" is replaced, else ?id= is added), or the
 * generic object page.
 */
export const objectPath = (type: string, id: string, workspace?: string | null, page?: string | null): string => {
  const value = encodeURIComponent(id);
  if (page) return page.includes('{id}') ? page.replace(/\{id\}/g, value) : `${page}${page.includes('?') ? '&' : '?'}id=${value}`;
  const query = workspace ? `?workspace=${encodeURIComponent(workspace)}` : '';
  return `/objects/${encodeURIComponent(type)}/${value}${query}`;
};

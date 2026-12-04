/** A version timestamp as shown in the version list, e.g. "Mar 5, 2024, 02:30 PM" (en-US, local time). */
export const formatVersionDate = (dateString) => {
  const date = new Date(dateString);
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date);
};

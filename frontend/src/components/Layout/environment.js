/** Infer the installation from the frontend hostname and recognise localhost as development. */
export const detectEnvironment = (hostname = window.location.hostname) => {
  const host = String(hostname || '').toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host.endsWith('.localhost')) {
    return { id: 'local', label: 'LOCAL' };
  }
  if (/nonprod|non-prod|staging|\bdev\b/.test(host)) {
    return { id: 'nonprod', label: 'NON-PROD' };
  }
  if (/(^|[.-])prod([.-]|$)/.test(host)) {
    return { id: 'prod', label: 'PROD' };
  }
  return { id: 'unknown', label: host || 'UNKNOWN' };
};

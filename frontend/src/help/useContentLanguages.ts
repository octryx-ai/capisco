import { useEffect, useState } from 'react';
import { useHelpApi, type ContentLanguage } from './api';

/**
 * The active languages of the installation, default first.
 *
 * <p>Read from the central languages table on every mount; a language added
 * there appears in every banner and help screen without a release.
 */
export function useContentLanguages() {
  const api = useHelpApi();
  const [languages, setLanguages] = useState<ContentLanguage[] | null>(null);
  useEffect(() => {
    let active = true;
    api.languages().then((list) => { if (active) setLanguages(list); }).catch(() => { if (active) setLanguages([]); });
    return () => { active = false; };
  }, [api]);
  const defaultLanguage = languages?.find((l) => l.isDefault) || languages?.[0] || null;
  return { languages, defaultLanguage, loading: languages === null };
}

export const languageName = (languages: ContentLanguage[] | null, code: string | undefined) =>
  languages?.find((l) => l.code === code)?.name || (code || '').toUpperCase();

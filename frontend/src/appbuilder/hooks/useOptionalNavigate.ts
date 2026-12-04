import { useContext } from 'react';
import { UNSAFE_NavigationContext } from 'react-router-dom';
import { appUrl } from '../../basePath';

/**
 * Client-side navigation where a router exists (the app), a plain page load
 * where it does not (isolated renders, tests). Paths are app paths ("/x"),
 * the router's basename is added like useNavigate does.
 */
export const useOptionalNavigate = (): ((to: string) => void) => {
  const ctx = useContext(UNSAFE_NavigationContext) as { basename: string; navigator: { push: (to: string) => void } } | null;
  return (to: string) => {
    if (ctx?.navigator) {
      const base = !ctx.basename || ctx.basename === '/' ? '' : ctx.basename.replace(/\/$/, '');
      ctx.navigator.push(base + to);
    } else {
      window.location.href = appUrl(to);
    }
  };
};

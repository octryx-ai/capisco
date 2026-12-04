import { useAuth } from '../../../context/AuthContext';

/**
 * Whether the signed-in user is an administrator, which decides the editor's extras (SQL tab, continue in SQL, metrics).
 * The server re-checks on every call; without an auth context nothing extra is offered.
 */
export const useIsAdmin = (): boolean => {
  const auth = useAuth() as any;
  return !!auth?.hasRole?.('ADMIN') || (Array.isArray(auth?.user?.roles) && auth.user.roles.some((r: string) => r === 'ADMIN' || r === 'ROLE_ADMIN'));
};

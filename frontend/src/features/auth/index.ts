// Public API of the auth feature (project-structure.md §3).
export { AuthProvider, SESSION_EXPIRED } from './AuthProvider';
export { RequireAuth } from './RequireAuth';
export { useCurrentUser } from './useCurrentUser';
export { LoginPage } from './AuthPage';
export { useSession as useAuth } from '@/shared/session/session';
export type { AuthState, User } from '@/shared/session/session';

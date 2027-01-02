/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import httpClient from '@/shared/api/httpClient';

export type UserType = 'student' | 'company' | 'admin' | null;

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  /** "Student" or "Alumni", for student accounts. */
  accountType?: string;
  /** The one student account that writes the programs section. The API checks it again. */
  canEditPrograms?: boolean;
}

export interface AuthState {
  isAuthenticated: boolean;
  userType: UserType;
  user: AuthUser | null;
  isLoading: boolean;
}

export interface AuthContextType extends AuthState {
  /** Resolves to null once signed in, or to the challenge that verifyAdminCode needs. */
  login: (userType: 'student' | 'company' | 'admin', credentials: { email: string; password: string }) => Promise<string | null>;
  /** Second step for admins: the code from the email. */
  verifyAdminCode: (challenge: string, code: string) => Promise<void>;
  logout: () => Promise<void>;
  checkAuth: () => Promise<void>;
  userName: string;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({
    isAuthenticated: false,
    userType: null,
    user: null,
    isLoading: true,
  });

  // Check authentication status on mount
  const checkAuth = useCallback(async () => {
    try {
      const response = await httpClient.get('/api/auth/check');
      const { authenticated, userType, user } = response.data;
      
      setState({
        isAuthenticated: authenticated,
        userType: userType || null,
        user: user || null,
        isLoading: false,
      });

      // Sync with localStorage
      if (authenticated && userType) {
        localStorage.setItem('userType', userType);
        if (user) {
          localStorage.setItem('name', user.name);
          const idKey = userType === 'student' ? 'user_id' : userType === 'company' ? 'company_id' : 'admin_id';
          localStorage.setItem(idKey, user.id);
        }
      }
    } catch {
      // Not authenticated or error - clear everything
      setState({
        isAuthenticated: false,
        userType: null,
        user: null,
        isLoading: false,
      });
      
      // Clear localStorage on auth failure
      localStorage.removeItem('user_id');
      localStorage.removeItem('company_id');
      localStorage.removeItem('admin_id');
      localStorage.removeItem('name');
      localStorage.removeItem('userType');
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    checkAuth();
  }, [checkAuth]);

  const openSession = (userType: 'student' | 'company' | 'admin', account: AuthUser) => {
    const { id, email, name, accountType, canEditPrograms } = account;
    setState({
      isAuthenticated: true,
      userType,
      user: { id, email, name, accountType, canEditPrograms },
      isLoading: false,
    });

    // Store in localStorage (NOT tokens - those are HTTP-only cookies)
    const idKeys = {
      student: 'user_id',
      company: 'company_id',
      admin: 'admin_id',
    };
    localStorage.setItem(idKeys[userType], id);
    localStorage.setItem('name', name);
    localStorage.setItem('userType', userType);
  };

  // Login function
  const login = async (
    userType: 'student' | 'company' | 'admin',
    credentials: { email: string; password: string }
  ) => {
    const endpoints = {
      student: '/api/student/login',
      company: '/api/company/login',
      admin: '/api/admin/login',
    };

    const response = await httpClient.post(endpoints[userType], credentials);
    if (response.data.codeRequired) return response.data.challenge as string;
    openSession(userType, response.data);
    return null;
  };

  const verifyAdminCode = async (challenge: string, code: string) => {
    const response = await httpClient.post('/api/admin/login/verify', { challenge, code });
    openSession('admin', response.data);
  };

  // Logout function
  const logout = async () => {
    try {
      await httpClient.post('/api/auth/logout');
    } catch {
      // Logout anyway on error
    }

    // Clear state
    setState({
      isAuthenticated: false,
      userType: null,
      user: null,
      isLoading: false,
    });

    // Clear localStorage
    localStorage.removeItem('user_id');
    localStorage.removeItem('company_id');
    localStorage.removeItem('admin_id');
    localStorage.removeItem('name');
    localStorage.removeItem('userType');
  };

  // Computed userName
  const userName = state.user?.name || '';

  return (
    <AuthContext.Provider value={{ ...state, login, verifyAdminCode, logout, checkAuth, userName }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

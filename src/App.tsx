/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginScreen } from './components/LoginScreen';
import { WorkspaceShell } from './components/WorkspaceShell';
import { AuthProvider, useAuth } from './contexts/AuthContext';

function AppRouter() {
  const { authReady, firebaseUser, member } = useAuth();

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#f4f6f8] flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl px-6 py-5 text-sm font-medium text-slate-600">
          Conectando con TOTAL OBRAS...
        </div>
      </div>
    );
  }

  if (!firebaseUser || !member || member.status !== 'active') {
    return <LoginScreen />;
  }

  return <WorkspaceShell />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppRouter />
      </AuthProvider>
    </ErrorBoundary>
  );
}

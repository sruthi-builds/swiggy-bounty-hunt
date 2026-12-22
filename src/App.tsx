import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CampusProvider } from './context/CampusContext';
import { SwiggyMcpProvider } from './context/SwiggyMcpContext';
import { ToastProvider } from './context/ToastContext';
import { AppShell } from './components/layout/AppShell';
import { AuthPage } from './pages/AuthPage';
import { CompleteProfilePage } from './pages/CompleteProfilePage';
import { CollectionChoicePage } from './pages/CollectionChoicePage';
import { CreateBountyPage } from './pages/CreateBountyPage';
import { CustomerDashboardPage } from './pages/CustomerDashboardPage';
import { CollectorDashboardPage } from './pages/CollectorDashboardPage';
import { WalletPage } from './pages/WalletPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { NotFoundPage } from './pages/NotFoundPage';

const ProtectedShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading, needsProfileCompletion } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F7F9]">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#FFD8B5] border-t-[#FC8019]" />
      </div>
    );
  }
  if (!user) return <Navigate to="/auth" replace />;
  if (needsProfileCompletion) return <CompleteProfilePage />;
  return <AppShell>{children}</AppShell>;
};

export const App: React.FC = () => {
  return (
    <ToastProvider>
      <AuthProvider>
        <CampusProvider>
          <SwiggyMcpProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/auth" element={<AuthPage />} />
              <Route path="/" element={<Navigate to="/customer" replace />} />
              <Route
                path="/orders/:orderId/choice"
                element={
                  <ProtectedShell>
                    <CollectionChoicePage />
                  </ProtectedShell>
                }
              />
              <Route
                path="/orders/:orderId/create-bounty"
                element={
                  <ProtectedShell>
                    <CreateBountyPage />
                  </ProtectedShell>
                }
              />
              <Route
                path="/customer"
                element={
                  <ProtectedShell>
                    <CustomerDashboardPage />
                  </ProtectedShell>
                }
              />
              <Route
                path="/collector"
                element={
                  <ProtectedShell>
                    <CollectorDashboardPage />
                  </ProtectedShell>
                }
              />
              <Route
                path="/wallet"
                element={
                  <ProtectedShell>
                    <WalletPage />
                  </ProtectedShell>
                }
              />
              <Route
                path="/admin"
                element={
                  <ProtectedShell>
                    <AdminDashboardPage />
                  </ProtectedShell>
                }
              />
              <Route
                path="*"
                element={
                  <ProtectedShell>
                    <NotFoundPage />
                  </ProtectedShell>
                }
              />
            </Routes>
          </BrowserRouter>
          </SwiggyMcpProvider>
        </CampusProvider>
      </AuthProvider>
    </ToastProvider>
  );
};

export default App;

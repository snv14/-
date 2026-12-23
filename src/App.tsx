/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppProvider, useApp } from './contexts/AppContext';
import { WelcomeAuthScreen } from './components/WelcomeAuthScreen';
import { OnboardingSetup } from './components/OnboardingSetup';
import { PinLockScreen } from './components/PinLockScreen';
import { AppShell } from './components/AppShell';
import { VoiceCommandModal } from './components/VoiceCommandModal';
import { TransactionModal } from './components/TransactionModal';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { ToastContainer } from './components/ToastContainer';
import { DashboardPage } from './pages/DashboardPage';
import { StoresPage } from './pages/StoresPage';
import { StoreDetailPage } from './pages/StoreDetailPage';
import { DailyLogPage } from './pages/DailyLogPage';
import { DebtCardsPage } from './pages/DebtCardsPage';
import { MonthlyDebtsPage } from './pages/MonthlyDebtsPage';
import { ExternalDebtsPage } from './pages/ExternalDebtsPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { BudgetPage } from './pages/BudgetPage';
import { RolloverPage } from './pages/RolloverPage';
import { ReportsPage } from './pages/ReportsPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { TrashPage } from './pages/TrashPage';
import { ProfilePage } from './pages/ProfilePage';
import { SettingsPage } from './pages/SettingsPage';
import { AboutPage } from './pages/AboutPage';
import { ContactPage } from './pages/ContactPage';

const AppRouter: React.FC = () => {
  const { hasStarted, profile, isPinLocked, currentPage, language } = useApp();

  if (!hasStarted) {
    return <WelcomeAuthScreen />;
  }

  if (!profile || !profile.onboardingComplete) {
    return <OnboardingSetup />;
  }

  if (isPinLocked) {
    return <PinLockScreen />;
  }

  const renderPage = () => {
    switch (currentPage) {
      case 'dashboard':
        return <DashboardPage />;
      case 'stores':
        return <StoresPage />;
      case 'store-detail':
        return <StoreDetailPage />;
      case 'daily-log':
        return <DailyLogPage />;
      case 'debts':
        return <DebtCardsPage />;
      case 'monthly-debts':
        return <MonthlyDebtsPage />;
      case 'external-debts':
        return <ExternalDebtsPage />;
      case 'payments':
        return <PaymentsPage />;
      case 'budget':
        return <BudgetPage />;
      case 'rollover':
        return <RolloverPage />;
      case 'reports':
        return <ReportsPage />;
      case 'notifications':
        return <NotificationsPage />;
      case 'trash':
        return <TrashPage />;
      case 'profile':
        return <ProfilePage />;
      case 'settings':
        return <SettingsPage />;
      case 'about':
        return <AboutPage />;
      case 'contact':
        return <ContactPage />;
      default:
        return <DashboardPage />;
    }
  };

  return (
    <AppShell key={language}>
      {renderPage()}
      <TransactionModal />
      <GlobalSearchModal />
      <VoiceCommandModal />
    </AppShell>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppRouter />
        <ToastContainer />
      </AppProvider>
    </ErrorBoundary>
  );
}

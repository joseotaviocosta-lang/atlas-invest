import React, { useEffect } from 'react';
import { HashRouter, MemoryRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppProviders } from './providers/AppProviders';
import { ProtectedRoute } from './routes/ProtectedRoute';
import { LoginRoute } from './routes/LoginRoute';
import { AppLayout } from './layouts/AppLayout';
import { TodayRoute } from './routes/TodayRoute';
import { PortfolioRoute } from './routes/PortfolioRoute';
import { PortfolioEvidenceGapsRoute } from './routes/PortfolioEvidenceGapsRoute';
import { TransferEvidenceRoute } from './routes/TransferEvidenceRoute';
import { MarketRoute } from './routes/MarketRoute';
import { ImportRoute } from './routes/ImportRoute';
import { TaxRoute } from './routes/TaxRoute';
import { SettingsRoute } from './routes/SettingsRoute';
import { PlaceholderRoute } from './routes/PlaceholderRoute';
import { getRuntimeConfig } from './config/runtime';
import { traceClientEvent } from './lib/client-trace';

const RouterComponent = typeof window !== 'undefined' ? HashRouter : MemoryRouter;

export const App: React.FC = () => {
  const config = getRuntimeConfig();
  const isLocalOwner = config.runtimeMode === 'DESKTOP_LOCAL_OWNER';

  useEffect(() => {
    traceClientEvent('CLIENT_TRACE_APP_READY', {
      fields: {
        routeHash: typeof window !== 'undefined' ? window.location.hash.slice(0, 80) : '-',
        stage: config.runtimeMode,
      },
    });
  }, [config.runtimeMode]);

  return (
    <AppProviders>
      <RouterComponent>
        <Routes>
          {/* Public login route only active in REMOTE_AUTHENTICATED mode */}
          <Route
            path="/login"
            element={isLocalOwner ? <Navigate to="/today" replace /> : <LoginRoute />}
          />

          {/* Protected routes wrapped in ProtectedRoute and AppLayout */}
          <Route path="/" element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              <Route index element={<Navigate to="/today" replace />} />
              <Route path="today" element={<TodayRoute />} />
              <Route path="portfolio" element={<PortfolioRoute />} />
              <Route path="portfolio/evidence-gaps" element={<PortfolioEvidenceGapsRoute />} />
              <Route path="portfolio/transfer-evidence/:gapId" element={<TransferEvidenceRoute />} />
              <Route path="import" element={<ImportRoute />} />
              <Route path="market" element={<MarketRoute />} />
              <Route path="tax" element={<TaxRoute />} />
              <Route path="settings" element={<SettingsRoute />} />
              <Route
                path="ai"
                element={
                  <PlaceholderRoute
                    title="Assistente Atlas AI"
                    description="Análise contextualizada de investimentos e insights patrimoniais."
                  />
                }
              />
            </Route>
          </Route>

          {/* Catch-all redirect */}
          <Route path="*" element={<Navigate to="/today" replace />} />
        </Routes>
      </RouterComponent>
    </AppProviders>
  );
};

export default App;

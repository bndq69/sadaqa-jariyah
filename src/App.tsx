import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { DemoPage } from './pages/DemoPage';
import { MemorialPage } from './pages/MemorialPage';
import { DashboardSkeleton, MemorialSkeleton } from './components/Skeleton';

const StudioPage = lazy(() => import('./pages/StudioPage').then((m) => ({ default: m.StudioPage })));
const DemoDashboardPage = lazy(() =>
  import('./pages/DemoDashboardPage').then((m) => ({ default: m.DemoDashboardPage })),
);
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })));

export function App() {
  return (
    <Suspense fallback={<MemorialSkeleton />}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/demo" element={<DemoPage />} />
        <Route
          path="/demo/dashboard"
          element={
            <Suspense fallback={<DashboardSkeleton />}>
              <DemoDashboardPage />
            </Suspense>
          }
        />
        <Route path="/studio" element={<StudioPage />} />
        <Route path="/privacy" element={<Navigate to="/#info" replace />} />
        <Route path="/terms" element={<Navigate to="/#info" replace />} />
        <Route
          path="/admin"
          element={
            <Suspense fallback={<DashboardSkeleton />}>
              <AdminPage />
            </Suspense>
          }
        />
        <Route
          path="/:slug/dashboard"
          element={
            <Suspense fallback={<DashboardSkeleton />}>
              <DashboardPage />
            </Suspense>
          }
        />
        <Route path="/:slug" element={<MemorialPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}

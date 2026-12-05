import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppShell } from './layout/AppShell';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { DailyLogPage } from '@/features/daily-log/DailyLogPage';
import { GoalsPage } from '@/features/goals/GoalsPage';
import { GoalDetailPage } from '@/features/goals/GoalDetailPage';
import { MetricDetailPage } from '@/features/metrics/MetricDetailPage';
import { SettingsPage } from '@/features/settings/SettingsPage';

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/log" element={<DailyLogPage />} />
          <Route path="/log/:date" element={<DailyLogPage />} />
          <Route path="/goals" element={<GoalsPage />} />
          <Route path="/goals/:goalId" element={<GoalDetailPage />} />
          <Route path="/goals/:goalId/metrics/:metricId" element={<MetricDetailPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

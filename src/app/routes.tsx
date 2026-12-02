import { Navigate, type RouteObject } from 'react-router'
import { CalendarPage } from '../features/calendar-views'
import { FocusPage } from '../features/focus-mode'
import { AccessibilityPage, SettingsPage } from '../features/settings'
import { TasksPage } from '../features/tasks'
import { TodayPage } from '../features/today'
import { AppShell } from './AppShell'
import { NotFoundPage } from './NotFoundPage'

export const routes: RouteObject[] = [
  {
    element: <AppShell />,
    children: [
      { index: true, element: <Navigate to="/today" replace /> },
      { path: 'today', element: <TodayPage />, handle: { viewOptions: true } },
      { path: 'calendar', element: <Navigate to="/calendar/month" replace /> },
      { path: 'calendar/:view', element: <CalendarPage />, handle: { viewOptions: true } },
      { path: 'tasks', element: <TasksPage /> },
      { path: 'focus', element: <FocusPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: 'accessibility', element: <AccessibilityPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]

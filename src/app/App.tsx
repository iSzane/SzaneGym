import { createBrowserRouter, Navigate, type RouteObject } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { AppLayout } from './AppLayout'
import { RouteErrorScreen } from './ErrorScreen'
import { TrainingPage } from '@/features/training/TrainingPage'
import { PlansPage } from '@/features/plans/PlansPage'
import { TemplatesPage } from '@/features/plans/TemplatesPage'
import { PlanDetailPage } from '@/features/plans/PlanDetailPage'
import { DayEditorPage } from '@/features/plans/DayEditorPage'
import { ExercisesPage } from '@/features/exercises/ExercisesPage'
import { ExercisePickerPage } from '@/features/exercises/ExercisePickerPage'
import { NewExercisePage } from '@/features/exercises/NewExercisePage'
import { CardioPage } from '@/features/cardio/CardioPage'
import { MachinesPage } from '@/features/machines/MachinesPage'
import { ImportPage } from '@/features/share/ImportPage'
import { HistoryPage } from '@/features/history/HistoryPage'
import { MusclesPage } from '@/features/progress/MusclesPage'
import { ProgressPage } from '@/features/progress/ProgressPage'
import { SettingsPage } from '@/features/settings/SettingsPage'
import { WorkoutPage } from '@/features/workout/WorkoutPage'
import { WorkoutExercisePickerPage } from '@/features/exercises/WorkoutExercisePickerPage'
import { WorkoutDetailPage } from '@/features/workout/WorkoutDetailPage'

/** Alle Seiten – auch von den Oberflächentests genutzt (dort mit einem Router im Speicher) */
export const routes: RouteObject[] = [
  {
    element: <AppLayout />,
    errorElement: <RouteErrorScreen />,
    children: [
      { index: true, element: <TrainingPage /> },
      { path: 'plans', element: <PlansPage /> },
      { path: 'plans/templates', element: <TemplatesPage /> },
      { path: 'plans/:planId', element: <PlanDetailPage /> },
      { path: 'plans/:planId/days/:dayId', element: <DayEditorPage /> },
      { path: 'plans/:planId/days/:dayId/add', element: <ExercisePickerPage /> },
      { path: 'exercises', element: <ExercisesPage /> },
      { path: 'cardio', element: <CardioPage /> },
      { path: 'machines', element: <MachinesPage /> },
      { path: 'exercises/new', element: <NewExercisePage /> },
      { path: 'exercises/:exerciseId/edit', element: <NewExercisePage /> },
      { path: 'import', element: <ImportPage /> },
      { path: 'history', element: <HistoryPage /> },
      { path: 'muscles', element: <MusclesPage /> },
      { path: 'progress', element: <ProgressPage /> },
      { path: 'workout', element: <WorkoutPage /> },
      { path: 'workout/add', element: <WorkoutExercisePickerPage /> },
      { path: 'history/:workoutId', element: <WorkoutDetailPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]

const router = createBrowserRouter(
  routes,
  // Bei GitHub Pages liegt die App unter /<repo>/ (Vite setzt BASE_URL)
  { basename: import.meta.env.BASE_URL.replace(/\/$/, '') || '/' },
)

export function App() {
  return <RouterProvider router={router} />
}

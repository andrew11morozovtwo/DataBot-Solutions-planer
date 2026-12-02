export const routeLoaders = {
  '/': () => import('./TasksPage').then((module) => ({ default: module.TasksPage })),
  '/projects': () => import('./ProjectsPage').then((module) => ({ default: module.ProjectsPage })),
  '/state': () => import('./StatePage').then((module) => ({ default: module.StatePage })),
  '/chat': () => import('./pages').then((module) => ({ default: module.ChatPage })),
  '/settings': () => import('./pages').then((module) => ({ default: module.SettingsPage })),
} as const;

export async function preloadRoute(path: string): Promise<void> {
  const loader = routeLoaders[path as keyof typeof routeLoaders];
  if (loader) await loader();
}

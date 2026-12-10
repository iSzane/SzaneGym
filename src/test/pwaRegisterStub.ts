// Ersatz für das virtuelle Modul von vite-plugin-pwa in den Tests (dort gibt es keinen Service Worker)
export function useRegisterSW() {
  return { needRefresh: [false, () => {}] as const, offlineReady: [false, () => {}] as const, updateServiceWorker: async () => {} }
}

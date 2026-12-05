/**
 * Register the production service worker. In dev the plugin turns this into a no-op.
 * The service worker caches assets for offline use and activates new versions on page load.
 */
export function listenForAppUpdate(): void {
  if ('serviceWorker' in navigator) {
    void navigator.serviceWorker.ready.then((registration) => {
      if (registration.waiting) {
        // New service worker is waiting, activate it immediately
        void registration.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
      registration.addEventListener('updatefound', () => {
        // A new service worker is being installed
        const newWorker = registration.installing;
        newWorker?.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            // New service worker available, activate it immediately
            void navigator.serviceWorker.ready.then((regs) => {
              if (regs.waiting) {
                void regs.waiting.postMessage({ type: 'SKIP_WAITING' });
              }
            });
          }
        });
      });
    });
  }
}

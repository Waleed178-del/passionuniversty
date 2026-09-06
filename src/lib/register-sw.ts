/**
 * Registers the offline worker in the browser only, and only for a real
 * deployment — the dev preview reloads constantly and a cached shell would
 * fight the live updates.
 */
export function registerOfflineWorker(): void {
  if (typeof window === "undefined") return;
  if (!("serviceWorker" in navigator)) return;
  if (import.meta.env.DEV) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Offline reading is a bonus; a refusal here must never break the app.
    });
  });
}

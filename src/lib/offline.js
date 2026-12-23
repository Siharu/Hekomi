/**
 * Hekomi Offline & PWA Controller
 * Manages Service Worker registration, online/offline connectivity state,
 * PWA Install prompt, and on-demand Offline Pack syncing.
 */

const SYNC_KEY = 'hekomi_offline_synced_at';

let deferredInstallPrompt = null;
const listeners = new Set();

const state = {
  online: typeof navigator !== 'undefined' ? navigator.onLine : true,
  swReady: false,
  canInstall: false,
  syncing: false,
  syncProgress: 0,
  syncedAt: (() => {
    try {
      return Number(localStorage.getItem(SYNC_KEY) || 0) || null;
    } catch {
      return null;
    }
  })(),
};

function emit() {
  const snap = { ...state };
  listeners.forEach((fn) => fn(snap));
}

export function subscribeOffline(fn) {
  listeners.add(fn);
  fn({ ...state });
  return () => listeners.delete(fn);
}

export function initOfflinePwa() {
  if (typeof window === 'undefined') return;

  window.addEventListener('online', () => {
    state.online = true;
    emit();
  });
  window.addEventListener('offline', () => {
    state.online = false;
    emit();
  });

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    state.canInstall = true;
    emit();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    state.canInstall = false;
    emit();
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then(() => navigator.serviceWorker.ready)
      .then(() => {
        state.swReady = true;
        emit();
      })
      .catch(() => {});
  }
}

export async function promptPwaInstall() {
  if (!deferredInstallPrompt) return false;
  deferredInstallPrompt.prompt();
  const choice = await deferredInstallPrompt.userChoice.catch(() => ({ outcome: 'dismissed' }));
  deferredInstallPrompt = null;
  state.canInstall = false;
  emit();
  return choice?.outcome === 'accepted';
}

export async function syncOfflinePack() {
  if (state.syncing) return null;
  state.syncing = true;
  state.syncProgress = 5;
  emit();

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      const worker = reg.active || navigator.serviceWorker.controller;
      if (worker) {
        return await new Promise((resolve) => {
          const channel = new MessageChannel();
          channel.port1.onmessage = (e) => {
            if (e.data?.type === 'PROGRESS') {
              state.syncProgress = Math.round((e.data.completed / Math.max(1, e.data.total)) * 100);
              emit();
            } else if (e.data?.type === 'DONE') {
              state.syncing = false;
              state.syncProgress = 100;
              state.syncedAt = e.data.syncedAt || Date.now();
              try {
                localStorage.setItem(SYNC_KEY, String(state.syncedAt));
              } catch {}
              emit();
              resolve(e.data);
            }
          };
          worker.postMessage({ type: 'SYNC_OFFLINE_PACK' }, [channel.port2]);
          setTimeout(() => {
            if (state.syncing) {
              state.syncing = false;
              emit();
              resolve({ count: 0 });
            }
          }, 25000);
        });
      }
    }
  } catch {}

  state.syncing = false;
  emit();
  return null;
}

function isUnavailableStorageError(error: unknown): boolean {
  return typeof DOMException !== 'undefined'
    && error instanceof DOMException
    && (error.name === 'SecurityError' || error.name === 'QuotaExceededError');
}

function withBrowserStorage<T>(action: (storage: Storage) => T, fallback: T): T {
  if (typeof window === 'undefined') return fallback;

  try {
    const storage = window.localStorage;
    return storage ? action(storage) : fallback;
  } catch (error) {
    if (isUnavailableStorageError(error)) return fallback;
    throw error;
  }
}

export function readBrowserStorage(key: string): string | null {
  return withBrowserStorage((storage) => storage.getItem(key), null);
}

export function writeBrowserStorage(key: string, value: string): void {
  withBrowserStorage((storage) => {
    storage.setItem(key, value);
    return true;
  }, false);
}

export function removeBrowserStorage(key: string): void {
  withBrowserStorage((storage) => {
    storage.removeItem(key);
    return true;
  }, false);
}

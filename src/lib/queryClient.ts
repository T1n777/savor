import { QueryClient } from '@tanstack/react-query';
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import { kvStorage, setLastSyncedAt } from '@/lib/storage';

export const QUERY_CACHE_KEY = 'REACT_QUERY_OFFLINE_CACHE_V1';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      gcTime: 1000 * 60 * 60 * 24 * 7, // 7 days offline persistence
      staleTime: 1000 * 30,
      retry: 1,
    },
  },
});

export const queryPersister = createSyncStoragePersister({
  storage: kvStorage,
  key: QUERY_CACHE_KEY,
  throttleTime: 1000,
});

export function clearPersistedCache(): void {
  queryClient.clear();
  kvStorage.removeItem(QUERY_CACHE_KEY);
  setLastSyncedAt(null);
}

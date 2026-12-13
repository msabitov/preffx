// common types
import type {
    ResourceEntry, ResourceContext
} from '../types';

/**
 * Get (or lazily create) a cache entry for an explicit `key`
 */
export const getCacheEntry = (
    cache: Map<string, ResourceEntry>,
    key: string,
    fetcher: (signal: AbortSignal) => Promise<unknown>,
    signal: ResourceContext['signal']
): ResourceEntry => {
    const existing = cache.get(key);
    if (existing) return existing;
    const entry: ResourceEntry = {
        fetcher,
        state: signal<unknown>(undefined),
        error: signal<Error | null>(null),
        pending: signal<boolean>(false),
        generation: 0
    };
    cache.set(key, entry);
    return entry;
};

/**
 * Abort the shared request and invalidate its result
 */
export const resetCacheEntry = (entry: ResourceEntry): void => {
    entry.generation++;
    entry.controller?.abort();
    entry.controller = undefined;
    entry.promise = undefined;
};

/**
 * Run the entry's fetcher once: concurrent consumers share a single request
 */
export const loadCacheEntry = <T>(
    entry: ResourceEntry,
    batch: ResourceContext['batch']
): Promise<T> => {
    if (entry.promise) return entry.promise as Promise<T>;
    const generation = entry.generation;
    const controller = entry.controller = new AbortController();
    const task: Promise<T> = (async () => {
        try {
            const value = await entry.fetcher(controller.signal);
            if (generation === entry.generation) {
                batch(() => {
                    entry.state.value = value;
                    entry.error.value = null;
                });
            }
            return value as T;
        } catch (error) {
            if (generation === entry.generation) {
                batch(() => {
                    entry.error.value = error instanceof Error ? error : new Error('' + error);
                });
            }
            throw error;
        }
    })();
    entry.promise = task;
    const clear = () => {
        if (entry.promise === task) {
            entry.promise = undefined;
            entry.controller = undefined;
        }
    };
    // `.then` callbacks always run in a microtask,
    // so `entry.promise` is already assigned
    // even if the fetcher threw synchronously
    task.then(clear, clear);
    return task;
};

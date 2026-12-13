// common types
import type {
    RootUtils,
    RootScope,
    ResourceEntry
} from '../types';
// common deps
import { signal as preactSignal, batch } from '../state';
import { LIBRARY } from './constants';
import { createIntlRegistry } from './intl';
import { createRoutingRegistry } from './routing';

export const pathSymbol = Symbol(LIBRARY + '.path');
export const routeParamsSymbol = Symbol(LIBRARY + '.routeParams');

/**
 * Boundary utilities, exposed as static members
 */
export class Renderer {
    static radix: number = 36;

    /**
     * Auto-generated root prefixes (`fx<N>_`) share a single counter
     */
    static rootCount = 0;

    /**
     * Compute a root prefix: explicit or auto-generated `fx<N>_`
     */
    static nextPrefix = (prefix?: string): string =>
        prefix || 'fx' + (++Renderer.rootCount) + '_';

    static createContext = (context?: object): Record<string | symbol, any> => {
        return {
            ...(context || {}),
            [pathSymbol]: preactSignal('/'),
            [routeParamsSymbol]: {}
        };
    }

    /**
     * Create a fresh root scope for a mount
     */
    static createRootScope = (
        params: any,
        context: Record<string | symbol, any> = {}
    ): RootScope => {
        const prefix = Renderer.nextPrefix(params.prefix);
        const resources = new Map<string, ResourceEntry>();
        const intl = createIntlRegistry({
            cache: resources,
            dictionaryURL: params.dictionaryURL,
            initialLang: params.initialLang,
            signal: preactSignal,
            batch
        });
        const routing = createRoutingRegistry({
            defaultURL: params.defaultURL,
            fallbackURL: params.fallbackURL
        });
        const utils: RootUtils = {
            lang: intl.lang,
            setLang: intl.setLang,
            url: routing.url,
            navigate: routing.navigate
        };
        return {
            prefix,
            context,
            shared: { index: 0 },
            utils,
            intl,
            routing,
            idCounter: 0,
            resourceIndex: 0,
            resources
        };
    };

    /**
     * Reset a reused root scope for a fresh mount
     */
    static resetScope = (
        scope: RootScope,
        context: Record<string | symbol, any>
    ): RootScope => {
        scope.context = context;
        scope.idCounter = 0;
        scope.resourceIndex = 0;
        scope.shared = { index: 0 };
        return scope;
    };

    /**
     * Register a resource fetcher into the root's `resources` map under `key`,
     * deduplicating so concurrent preloads share one entry
     */
    static register = (
        scope: RootScope,
        key: string,
        fetcher: (signal: AbortSignal) => Promise<unknown>,
        timeout?: number
    ): ResourceEntry => {
        const resources = scope.resources;
        const existing = resources.get(key);
        if (existing) return existing;
        const entry: ResourceEntry = {
            fetcher,
            timeout,
            state: preactSignal<unknown>(undefined),
            error: preactSignal<Error | null>(null),
            pending: preactSignal<boolean>(true),
            generation: 0
        };
        resources.set(key, entry);
        return entry;
    };

    static toRadixString(value: number) {
        return value.toString(Renderer.radix)
    }
}

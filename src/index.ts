// common types
import type {
    PC, APC, PreffXContext, PreffXRootParams, RootScope, PreffXMountConfig, Navigate
} from './types';
// common deps
import { h, Fragment } from './h';
import { signal as preactSignal, computed as preactComputed } from './state';
import { destroy, mount, PREFFX_PRELOAD_ATTR } from './utils/core';
import { Renderer } from './utils/render';
// client deps
import { childrenEffects } from './client/children';
import { component } from './client/component';
import { node as createNode } from './client/node';
import { setHydratedData, createCursor } from './client/hydration';

export type { PC, APC, PreffXContext };

export type { JSX } from './jsx';

/**
 * Fragment component
 */
export { Fragment };

export { h };

/**
 * Create PreffX root
 */
export function createRoot<C extends PreffXContext = PreffXContext>(
    params?: Omit<PreffXRootParams<C>, 'utils'>
) {
    let root!: ParentNode;
    const resolveRoot = (n?: ParentNode): ParentNode => {
        if (n) return n == document ? document.documentElement : n;
        return globalThis.document?.body;
    };

    let clearEffects: Function;
    let children: any;

    // root language signal
    const rawLang = params?.defaultLang !== undefined
        ? params.defaultLang
        : globalThis.document?.documentElement?.getAttribute('lang') || '';
    const langSignal = preactSignal(rawLang);
    const readonlyLang = preactComputed(() => langSignal.value || params?.defaultLang || '');

    const setLang = (value: string | null) => {
        globalThis.document?.documentElement?.setAttribute('lang', value || params?.defaultLang || '')
    };

    // observe <html lang> attribute changes and sync
    const htmlElement = globalThis.document?.documentElement;
    let langObserver: MutationObserver | null = null;
    if (htmlElement) {
        langObserver = new MutationObserver(() => langSignal.value = htmlElement.getAttribute('lang') || '');
        langObserver.observe(htmlElement, { attributes: true, attributeFilter: ['lang'] });
    }

    // root URL signal
    // Detached routing (signal-managed navigation) is implied when a custom `defaultURL` is provided
    // or when the browser Navigation API is unavailable (SSR / headless environment)
    const useDetachedRouting = !!params?.defaultURL || !globalThis.navigation;
    const rawUrl = params?.defaultURL || globalThis.location.href;
    let URL_WATCHERS = 0;
    const urlSignal = preactSignal(new URL(rawUrl), {
        watched: () => { URL_WATCHERS++; },
        unwatched: () => { URL_WATCHERS--; }
    });
    const readonlyUrl = preactComputed(() => urlSignal.value);

    // navigation listener
    const globalNavigation = useDetachedRouting ? undefined : globalThis.navigation;
    globalNavigation?.addEventListener('navigate', (event) => {
        const nextUrl = new URL(event.destination.url);
        const currentUrl = readonlyUrl.peek();
        // if the navigation is cross-origin
        const isCrossDomain = nextUrl.origin !== currentUrl.origin;
        if (isCrossDomain) return;
        else if (URL_WATCHERS) {
            // custom handling
            event.preventDefault();
            urlSignal.value = nextUrl;
        }
    });

    const resolveUrl = (url: string | URL) => {
        // resolve relative paths against the current URL so the signal always holds a URL
        return url instanceof URL
            ? url
            : new URL(url, urlSignal.peek().href);
    };

    const navigate = (url: string | URL, options?: any) => {
        if (useDetachedRouting) {
            urlSignal.value = resolveUrl(url);
            return;
        }
        return globalNavigation?.navigate(url, options);
    };

    const rootUtils = {
        lang: readonlyLang, setLang,
        url: readonlyUrl, navigate: navigate as unknown as Navigate
    };

    // root-specific utils (lang, url, navigate) and user-provided context,
    // shared across every mount of this root
    const utils = rootUtils;
    const baseContext: Record<string | symbol, any> = Renderer.createContext(params?.context);
    const rootContext: Record<string | symbol, any> = {...baseContext};
    const rootScope: RootScope = Renderer.createRootScope(params?.prefix, utils, rootContext);

    return {
        /**
         * Mount JSX.
         * @param type - root component function
         * @param config - mount configuration:
         *   - `node`   — optional container to mount into (defaults to`document.body`)
         *   - `props`  — props for the root component
         *   - `parser` — parser for the root's per-prefix preload script
         */
        mount<T extends object>(
            type: PC<T, C> | APC<T, C>,
            config: PreffXMountConfig<T> = {}
        ): void {
            const {
                node,
                parser = JSON.parse
            } = config;
            root = resolveRoot(node);
            const deserialize = (raw: string): Record<string, unknown> | undefined => {
                try {
                    const parsed = parser(raw);
                    return parsed && typeof parsed === 'object' ? parsed as Record<string, unknown> : undefined;
                } catch {
                    return undefined;
                }
            };
            let hydrated: Record<string, unknown> | undefined;
            let isHydrating = false;
            if (globalThis.document) {
                // Per-root preload script scoped by the root prefix
                let preloadedDataContainer: Element | null = null;
                for (const el of root.querySelectorAll(`script[${PREFFX_PRELOAD_ATTR}]`)) {
                    if (el.getAttribute(PREFFX_PRELOAD_ATTR) === rootScope.prefix) {
                        preloadedDataContainer = el;
                        break;
                    }
                }
                if (preloadedDataContainer) {
                    const data = deserialize(preloadedDataContainer.textContent || '');
                    if (data) {
                        // existing server markup is hydrated in place
                        hydrated = data;
                        isHydrating = true;
                    }
                    preloadedDataContainer.remove();
                }
            }
            const scope: RootScope = Renderer.resetScope(rootScope, {...rootContext});
            scope.env = { node: createNode, component };
            if (hydrated) {
                const hydration = scope.hydration ?? (scope.hydration = {});
                setHydratedData(hydration, hydrated);
            }
            const cursor = isHydrating ? createCursor(root as Node) : undefined;
            const rootEffects = childrenEffects({
                root: root as Node & ParentNode,
                children: h(type, config.props),
                scope,
                cursor
            });
            children = rootEffects.children;
            clearEffects = rootEffects.dispose;
            mount(children);
        },
        /**
         * Destroy JSX
         */
        destroy() {
            destroy(children);
            clearEffects?.();
            langObserver?.disconnect();
            root.replaceChildren();
        }
    };
};

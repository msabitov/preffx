// common types
import type {
    PC, APC, PreffXContext, PreffXRootParams, RootScope, PreffXMountConfig
} from './types';
// common deps
import { h, Fragment } from './h';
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

    const baseContext: Record<string | symbol, any> = Renderer.createContext(params?.context);
    const rootContext: Record<string | symbol, any> = {...baseContext};
    // utils and the i18n/routing registries are built inside the scope
    const rootScope: RootScope = Renderer.createRootScope({
        prefix: params?.prefix,
        dictionaryURL: params?.dictionaryURL,
        initialLang: params?.initialLang,
        defaultURL: params?.defaultURL
    }, rootContext);

    return {
        /**
         * Switch language
         */
        setLang: rootScope.intl.setLang,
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
            root.replaceChildren();
        }
    };
};

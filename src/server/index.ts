// common types
import type {
    PC, APC, PreffXContext, PreffXRootParams, RootScope,
    SSRConfig, RenderToStringResult
} from '../types';
// common deps
import { Renderer } from '../utils/render';
// server deps
import { node as serverNode } from './node';
import { component as serverComponent } from './component';
import { renderToString } from './string';

/**
 * Server root factory mirroring the client `createRoot`, exposing `renderToString`
 */
export function createRoot<C extends PreffXContext = PreffXContext>(
    config: Omit<PreffXRootParams<C>, 'utils'> = {}
) {
    const context: Record<string | symbol, any> =
        Renderer.createContext(config.context);

    const scope: RootScope = Renderer.createRootScope({
        prefix: config.prefix,
        dictionaryURL: config.dictionaryURL,
        initialLang: config.initialLang,
        defaultURL: config.defaultURL
    }, context);

    const reset = () => {
        const base = Renderer.createContext(config.context);
        const ctx: Record<string | symbol, any> = { ...base };
        scope.resources.clear();
        return Renderer.resetScope(scope, ctx);
    };

    return {
        /**
         * Render the component to an HTML string
         * @param component - root component
         * @param config - per-render `SSRConfig` (props/serializer/hydration)
         */
        renderToString<P extends object>(
            component: PC<P, C> | APC<P, C>,
            config: SSRConfig = {}
        ): RenderToStringResult {
            const rootScope = reset();
            rootScope.env = { node: serverNode, component: serverComponent };
            return renderToString(component, config, rootScope);
        }
    };
}

export default createRoot;
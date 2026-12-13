import {
    Signal, signal, computed,
    effect, batch, untracked,
    action, createModel,
    ReadonlySignal, SignalOptions
} from './state';
import { VNODE_SYMBOL } from './utils/constants';

/**
 * Pure description of an element or a component
 */
export type VNode<T extends object = any> = {
    readonly $$typeof: typeof VNODE_SYMBOL;
    type: string | PC<T> | APC<T>;
    props: Record<string, any>;
};

/**
 * A value that can be rendered as a child
 */
export type Child =
    | VNode
    | string
    | number
    | bigint
    | boolean
    | null
    | undefined
    | ReadonlySignal<any>
    | Child[];

export type DictionaryShape = Record<string, any>;
export type DictionarySource = Record<string, DictionaryShape>;
export type DictionaryParamsDefault = Record<string, unknown | ReadonlySignal<unknown>>;
export type DictionaryParams = DictionaryParamsDefault | ReadonlySignal<DictionaryParamsDefault>;
/**
 * Dot-path keys of a dictionary shape
 */
export type DictionaryKey<T> =
    string extends keyof T
        ? string
        : T extends object
            ? {
                [K in keyof T & string]:
                    T[K] extends object
                        ? T[K] extends readonly any[]
                            ? K
                            : K | `${K}.${DictionaryKey<T[K]> & string}`
                        : K;
            }[keyof T & string]
            : string;
/**
 * Per-root i18n registry
 */
export type IntlRegistry = {
    dictionaryURL: string;
    initialLang: string;
    lang: Signal<string>;
    setLang: (value: string | null) => Promise<void>;
    generation: number;
    names: Set<string>;
    pending: Signal<boolean>;
};
/**
 * Root specific utils for i18n
 */
export type IntlRootUtils = {
    lang: ReadonlySignal<string>;
    setLang: (value: string | null) => Promise<void>;
};

/**
 * Navigate to specified URL
 */
export type Navigate = (
    url: string | URL,
    options?: {
        state?: unknown;
        info?: unknown;
        history?: 'auto' | 'push' | 'replace';
        intercept?: boolean;
    }
) => void;

/**
 * Root specific utils for routing
 */
export type RoutingRegistry = {
    url: ReadonlySignal<URL>;
    navigate: Navigate;
};

export type PreffXRootParams<C extends PreffXContext = PreffXContext> = {
    /**
     * Prefix for unique ids
     */
    prefix?: string;
    /**
     * Root component context
     */
    context?: C;
    /**
     * Absolute base path of all dictionaries
     * @description
     * A dictionary is fetched from `${dictionaryURL}/${lang}/${name}.json`.
     * With no `initialLang` it is fetched from `${dictionaryURL}/${name}.json`
     */
    dictionaryURL?: string;
    /**
     * Initial language of the root (e.g. 'en', 'ru').
     */
    initialLang?: string;
    /**
     * Default URL for root
     */
    defaultURL?: URL;
    /**
     * Root specific utils
     */
    utils: IntlRootUtils & RoutingRegistry;
};

/**
 * Mount configuration for `root.mount(type, config)`
 */
export type PreffXMountConfig<P extends object = object> = {
    /**
     * Optional container to mount into (defaults to `document.body`).
     * `document` itself is normalized to its `documentElement`.
     */
    node?: ParentNode;
    /**
     * Props for the root component
     */
    props?: P;
    /**
     * Parse the server-sent per-root preload data during hydration.
     * The scope of the payload is the root prefix
     * @default JSON.parse
     */
    parser?: (s: string) => unknown;
};

export type SignalWithPrev<T = any> = Signal<T> & {prev: T | undefined};

export type DictionaryTranslate<T extends DictionaryShape = DictionaryShape> = {
    (key: DictionaryKey<T>): ReadonlySignal<string>;
    (key: DictionaryKey<T>, params: DictionaryParams): ReadonlySignal<string>;
    (key: DictionaryKey<T>, count: number | ReadonlySignal<number>): ReadonlySignal<string>;
};

/**
 * Utilities returned by `dictionaryResource(name)`
 */
export type DictionaryUtils<T extends DictionaryShape = DictionaryShape> = {
    /**
     * Value by key: plain, interpolated or plural — depending on the second argument
     */
    translate: DictionaryTranslate<T>;
    /**
     * Dictionary is loading
     */
    pending: ReadonlySignal<boolean>;
    /**
     * Last load error (previous data is kept)
     */
    error: ReadonlySignal<Error | null>;
    /**
     * Dictionary is loaded and has no error
     */
    ready: ReadonlySignal<boolean>;
};

/**
 * Root component context
 */
export type PreffXContext = Record<string | symbol, any>;

/**
 * Read-only snapshot of a resource's lifecycle
 */
export type ResourceState<T = any, E = Error> = {
    /**
     * Resolved data (or `null` while loading / after error).
     */
    state: ReadonlySignal<T | null>;
    /**
     * Resource is processing
     */
    pending: ReadonlySignal<boolean>;
    /**
     * Resource processing error
     */
    error: ReadonlySignal<E | null>;
};

/**
 * Resource control API — methods to interact with the resource
 */
export type ResourceHandlers<T = any> = {
    /**
     * Re-run the fetcher
     */
    refetch: () => void;
    /**
     * Optimistically set the resolved value without re-fetching
     */
    mutate: (value: T | null) => void;
    /**
     * Abort the in-flight request and reset `pending`. Does not touch the cache.
     */
    cancel: () => void;
    /**
     * Invalidate the cached entry for this resource's `key`, so the next
     * consumer with the same `key` re-fetches instead of reusing stale data.
     * No-op for positional keys (no cache entry).
     */
    invalidate: () => void;
};

/**
 * `resource(fn)` return value
 */
export type Resource<T = any, E = Error> = [
    result: ResourceState<T, E>,
    hadlers: ResourceHandlers<T>
];

/**
 * Options accepted by `resource()`.
 */
export type ResourceOptions<T = any> = {
    /**
     * Initial state
     */
    initial?: T;
    /**
     * Timeout for resolver
     */
    timeout?: number;
    /**
     * Unique identifier for caching and reusing
     */
    key?: string;
    /**
     * Keep the previous `state` while a refetch / dependency-driven re-run is in flight
     */
    keepPreviousState?: boolean;
};

/**
 * Argument object form of `resource()` — fetcher + options.
 */
export type ResourceArg<T = any> = {
    fetcher: (signal: AbortSignal) => Promise<T>;
    options?: ResourceOptions<T>;
};

/**
 * Runtime context handed to the resource implementation (server & client).
 */
export type ResourceContext = {
    scope: RootScope;
    componentPrefix: string;
    signal: <T>(v: T, options?: SignalOptions<T>) => Signal<T>;
    computed: <T>(fn: () => T, options?: SignalOptions<T>) => ReadonlySignal<T>;
    effect: (fn: () => any) => any;
    onDestroy: (target: any, fn: () => void) => void;
    batch: typeof batch;
};

/**
 * Mutable (writable) resource state used internally by the server/client impls.
 */
export type MutableState<T = any, E = Error> = {
    state: Signal<T | null>;
    error: Signal<E | null>;
    pending: Signal<boolean>;
};

export type PreffXUtils<C extends PreffXContext = PreffXContext> = {
    // signal utils

    /**
     * Create a new signal
     * @param value — initial value
     */
    signal: typeof signal;
    /**
     * Create a computed signal
     * @param fn - computation callback.
     * @returns A new read-only signal.
     */
    computed: typeof computed;
    /**
     * Create signal effect
     * @param fn - effect callback.
     */
    effect: typeof effect;
    /**
     * Combine multiple value updates into one
     * @param fn - callback function
     */
    batch: typeof batch;
    /**
     * Run a callback without subscribing to the signals
     * @param fn - callback function
     */
    untracked: typeof untracked;
    action: typeof action;
    createModel: typeof createModel;
    // component utils

    /**
     * Context object
     */
    context: C;
    /**
     * Get unique id
     */
    id: () => string;
    /**
     * Page URL
     */
    url: ReadonlySignal<URL>;
    /**
     * Navigate to a specific URL
     */
    navigate: Navigate;
    /**
     * Route params
     */
    routeParams: Record<string, string>;
    /**
     * Routing utility - first-match-wins
     */
    routes: (paths: Record<string, PC | APC>) => ReadonlySignal<any>;
    /**
     * Language signal — tracks <html lang="..."> attribute
     */
    lang: ReadonlySignal<string>;
    /**
     * Switch language
     * @param value - language code (e.g. 'en', 'ru')
     */
    setLang: (value: string | null) => Promise<void>;
    /**
     * In-code dictionary bound to the current language.
     * Returns the `translate` function directly
     * @param source - `{ en: {...}, ru: {...} }`
     */
    dictionary: <T extends DictionarySource>(source: T) => DictionaryTranslate<T[keyof T]>;
    /**
     * JSON dictionary bound to the current language, loaded as a resource
     * @param name - dictionary name, resolved as `${dictionaryURL}/${lang}/${name}.json`
     */
    dictionaryResource: <T extends DictionaryShape = DictionaryShape>(name: string) => DictionaryUtils<T>;
    /**
     * useState-like hook
     * @param initial — initial value or factory function
     */
    state: <T>(initial: T | (() => T)) => [ReadonlySignal<T>, (value: T | ((prev: T) => T)) => void];
    /**
     * useReducer-like hook
     * @param fn — reducer function
     * @param init — initial state or factory function
     */
    reducer: <S, A>(fn: (state: S, action: A) => S, init: S | (() => S)) => [ReadonlySignal<S>, (action: A) => void];
    /**
     * Async resource
     * on the server it registers its fetcher for `preload()` instead of running an effect;
     * on the client it runs a source-tracking effect and returns a tuple `[res, refetch]`
     * @param fetcher — async function; receives an AbortSignal for race-guarding
     */
    resource: <T, E = Error>(fetcher: (signal: AbortSignal) => Promise<T>, options?: {
        initial?: T;
        timeout?: number;
        key?: string;
        keepPreviousState?: boolean;
    }) => Resource<T, E>;
    /**
     * Constructs component in the current component scope
     * and return a value that can be awaited until it is rendered
     * @param type - component function
     * @param props - component props
     */
    resolve: (type: Function, props?: any) => any;

    // lifecycle

    /**
     * Run callback after component mounted
     * @param fn - callback function
     */
    onMount: (fn: () => void) => void;
    /**
     * Run callback before component destroyed
     * @param fn - callback function
     */
    onDestroy: (fn: () => void) => void;

    // basic components

    /**
     * Render the list
     */
    For: PC<{
        /**
         * List items
         */
        items: Signal<any[]>;
        /**
         * Function that returns JSX for each item
         * @param item - list item
         */
        callback: (item: any) => any;
        /**
         * JSX content for empty list
         */
        fallback: any;
    }>;
    /**
     * Catch errors
     */
    Catch: PC<{
        /**
         * JSX of function that should be used when errors are catched
         */
        fallback: any;
        /**
         * JSX content inside
         */
        children?: Child;
    }>;
    /**
     * Render JSX outside the root
     */
    Portal: PC<{
        /**
         * Portal root
         */
        root: HTMLElement;
        /*
         * JSX content
         */
        children?: Child;
    }>;
    /**
     * Defer value render
     */
    Defer: PC<{
        /**
         * Initial value
         */
        initial?: any;
        /**
         * Deferred value
         */
        value: Signal<any>;
    }>;
    /**
     * Suspense boundary around resources
     */
    Suspense: PC<{
        /**
         * JSX content resolver
         */
        callback: () => any;
        /**
         * JSX fallback content resolver
         */
        fallback?: any;
    }>;
}

/**
 * PreffX component
 */
export type PC<T extends object = object, C extends PreffXContext = PreffXContext> = (props: T, utils: PreffXUtils<C>) => any;
/**
 * Async PreffX component
 */
export type APC<T extends object = object, C extends PreffXContext = PreffXContext> = (props: T, utils: PreffXUtils<C>) => Promise<any>;

/**
 * Root utils type (lang/url/navigate), same shape as preact for component utils
 */
export type RootUtils = PreffXRootParams['utils'];

/**
 * PreffX root environment
 */
export type Env = {
    /**
     * Create a JSX node in the given scope
     */
    node: (args: { type: string; props: any }, scope: RootScope, cursor?: HydrateCursor) => any;
    /**
     * Create a component instance in the given scope
     */
    component: (args: { type: Function; props: any }, scope: RootScope, cursor?: HydrateCursor) => any;
};

/**
 * Positional hydration cursor
 */
export type HydrateCursor = {
    /**
     * DOM node whose children are being matched
     */
    parent: Node;
    /**
     * Local read position among `parent.childNodes`
     */
    index: number;
    /**
     * A tag/namespace mismatch flag
     */
    mismatch: boolean;
};

/**
 * Per-root execution scope.
 * Created once per root in `createRoot`,
 * then passed down the tree explicitly as an argument
 */
export type RootScope = {
    /**
     * Environment for current root to create node/component from JSX
     */
    env?: Env;
    /**
     * Component id prefix, unique per root (e.g. 'fx1')
     */
    prefix: string;
    /**
     * Root component context (user-visible)
     */
    context: Record<string | symbol, any>;
    /**
     * Shared component counter across the whole root.
     * Reset on each mount
     */
    shared: { index: number };
    /**
     * Root-specific utils
     */
    utils: RootUtils;
    /**
     * Per-root i18n registry
     */
    intl: IntlRegistry;
    /**
     * Per-root routing registry
     */
    routing: RoutingRegistry;
    /**
     * Per-component id counter
     */
    idCounter: number;
    /**
     * Shared resource counter across the whole root
     */
    resourceIndex: number;
    /**
     * Per-root resource map
     */
    resources: Resources;
    /**
     * Client-side hydration state, created lazily by the client `createRoot`
     * and shared down the tree by reference. Absent on the server.
     */
    hydration?: HydrationState;
    /**
     * Nearest enclosing Suspense boundary
     */
    boundary?: SuspenseBoundary;
};

/**
 * Per-root client-side hydration bookkeeping (only the server-sent data)
 */
export type HydrationState = {
    /**
     * Server-sent hydration data map (per-root preload payload)
     */
    data?: Record<string, unknown>;
};

/**
 * A single resource entry
 */
export type ResourceEntry = {
    /**
     * Data fetcher, shared between SSR and client
     */
    fetcher: (signal: AbortSignal) => Promise<unknown>;
    /**
     * Max wait (ms) for this resource during the server preload
     */
    timeout?: number;
    /**
     * Reactive resolved value
     */
    state: Signal<unknown>;
    /**
     * Reactive error
     */
    error: Signal<Error | null>;
    /**
     * Whether the resource has finished loading
     */
    pending: Signal<boolean>;
    /**
     * Shared promise for this key
     */
    promise?: Promise<unknown>;
    /**
     * Abort controller of the shared request
     */
    controller?: AbortController;
    /**
     * Bumped on `refetch` / `invalidate`
     */
    generation: number;
};

/**
 * Per-root resource map
 */
export type Resources = Map<string, ResourceEntry>;

/**
 * An active Suspense boundary while its `callback` is being resolved.
 */
export type SuspenseBoundary = {
    /** Resource keys created inside this boundary (nearest-wins, deduped). */
    keys: string[];
    /**
     * Client-side `pending` signal of signals
     */
    pending: Signal<Array<ReadonlySignal<boolean>>>;
};

/**
 * Options accepted by `renderToString`.
 */
export type SSRConfig = {
    /** Props for the root component. */
    props?: object;
    /** Resource serializer. */
    serializer?: (v: unknown) => string;
};

export type RenderToStringResult = {
    /** Resolve every SSR resource, optionally with a per-resource timeout. */
    preload(timeout?: number): Promise<void>;
    /** Emit the HTML string (markup + per-root preload script) from the preloaded data. */
    serialize(): string;
};

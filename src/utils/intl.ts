// common types
import type {
    DictionaryUtils, DictionaryShape, DictionarySource, DictionaryParams,
    DictionaryTranslate, RootScope,
    ResourceEntry, ResourceContext, ResourceOptions, Resource,
    IntlRegistry
} from '../types';
// common deps
import {
    computed as preactComputed,
    signal as preactSignal,
    untracked,
    ReadonlySignal
} from '../state';
import { isSignal } from './core';
import { LIBRARY } from './constants';
import { getCacheEntry, loadCacheEntry } from './cache';

type DictionaryFactory = <T, E = Error>(
    fetcher: (signal: AbortSignal) => Promise<T>,
    options?: ResourceOptions<T>
) => Resource<T, E>;

const dictKey = (lang: string, name: string): string => `${LIBRARY}-intl:${lang}:${name}`;
const prepareError = (reason: unknown): Error =>
    reason instanceof Error ? reason : new Error('' + reason);
const encodePath = (value: string): string =>
    value.split('/').map(encodeURIComponent).join('/');

const fetchDictionary = async (
    dictionaryURL: string,
    lang: string,
    name: string
): Promise<Record<string, unknown>> => {
    const base = dictionaryURL.replace(/\/+$/, '');
    // language-less mode: `${dictionaryURL}/${name}.json`
    const url = lang
        ? `${base}/${encodePath(lang)}/${encodePath(name)}.json`
        : `${base}/${encodePath(name)}.json`;
    const response = await globalThis.fetch(url);
    if (!response.ok) {
        const target = lang ? `"${name}" for "${lang}"` : `"${name}"`;
        throw new Error(`Failed to load dictionary ${target}: ${response.status}`);
    }
    const data = await response.json();
    return data && typeof data === 'object' ? data as Record<string, unknown> : {};
};

/**
 * Fetch a dictionary for `lang`
 */
const fetchWithFallback = async (
    intl: IntlRegistry,
    name: string,
    lang: string,
    signal?: AbortSignal
): Promise<Record<string, unknown>> => {
    let lastError: unknown;
    const variants = [lang];
    const shortLang = lang.split('-')[0];
    if (shortLang !== lang) variants.push(shortLang);
    if (lang !== intl.initialLang) variants.push(intl.initialLang);
    for (const variant of variants) {
        if (signal?.aborted) throw new Error('Dictionary load aborted');
        try {
            return await fetchDictionary(intl.dictionaryURL, variant, name);
        } catch (error) {
            lastError = error;
        }
    }
    throw prepareError(lastError ?? new Error(`Dictionary "${name}" is not available`));
};

/**
 * Load a dictionary into its cache entry
 */
const loadDictionary = (
    cache: Map<string, ResourceEntry>,
    intl: IntlRegistry,
    name: string,
    lang: string,
    signal: ResourceContext['signal'],
    batch: ResourceContext['batch']
): Promise<Record<string, unknown>> => loadCacheEntry(getCacheEntry(
    cache,
    dictKey(lang, name),
    (abortSignal) => fetchWithFallback(intl, name, lang, abortSignal),
    signal
), batch);

/**
 * Create the per-root i18n registry
 */
export const createIntlRegistry = ({
    cache, dictionaryURL = '', initialLang = '', signal, batch
}: {
    cache: Map<string, ResourceEntry>;
    dictionaryURL?: string;
    initialLang?: string;
    signal: ResourceContext['signal'];
    batch: ResourceContext['batch'];
}): IntlRegistry => {
    const pending = signal(false);
    const lang = preactSignal(initialLang || '');
    const registry: IntlRegistry = {
        dictionaryURL,
        initialLang,
        lang: preactComputed(() => lang.value),
        generation: 0,
        names: new Set<string>(),
        pending,
        setLang: (async (value) => {
            // an empty value falls back to the initial language
            const next = value || initialLang || '';
            const previous = registry.lang.peek();
            if (next === previous) return;
            registry.generation++;
            const generation = registry.generation;
            registry.pending.value = true;
            const names = [...registry.names];
            const results = await Promise.allSettled(
                names.map((name) => loadDictionary(cache, registry, name, next, signal, batch))
            );
            // a newer switch owns the commit
            if (generation !== registry.generation) return;
            batch(() => {
                names.forEach((name, index) => {
                    const result = results[index];
                    if (result.status === 'fulfilled') return;
                    // soft commit: keep the previous data visible, report the error
                    const entry = getCacheEntry(
                        cache,
                        dictKey(next, name),
                        (abortSignal) => fetchWithFallback(registry, name, next, abortSignal),
                        signal
                    );
                    const prevEntry = cache.get(dictKey(previous, name));
                    if (prevEntry) entry.state.value = prevEntry.state.peek();
                    entry.error.value = prepareError(result.reason);
                });
                lang.value = next;
                registry.pending.value = false;
            });
        })
    };
    return registry;
};

/**
 * Resolve a dot-path key inside a dictionary
 */
export const resolveKey = (dict: Record<string, unknown>, path: string): unknown => {
    if (Object.prototype.hasOwnProperty.call(dict, path)) return dict[path];
    let current: unknown = dict;
    for (const part of path.split('.')) {
        if (current === null || typeof current !== 'object') return undefined;
        current = (current as Record<string, unknown>)[part];
    }
    return current;
};

/**
 * Substitute `{name}` placeholders
 */
const interpolate = (template: string, params?: DictionaryParams): string => {
    if (!params) return template;
    const values = isSignal(params) ? params.value : params;
    if (!values) return template;
    return template.replace(/\{(\w+)\}/g, (match, name: string) => {
        const value = values[name];
        if (value === undefined) return match;
        return '' + (isSignal(value) ? value.value : value);
    });
};

/**
 * Plural category for `count` in `lang`
 */
export const plural = (lang: string, count: number): string => {
    try {
        return new Intl.PluralRules(lang || undefined).select(count);
    } catch {
        return count === 1 ? 'one' : 'other';
    }
};

/**
 * Select the locale of an in-code dictionary
 */
export const selectLocale = (
    source: DictionarySource,
    lang: string,
    initialLang: string
): DictionaryShape => {
    const variants = [lang];
    const shortLang = lang.split('-')[0];
    if (shortLang !== lang) variants.push(shortLang);
    if (lang !== initialLang) variants.push(initialLang);
    for (const variant of variants) {
        if (variant && Object.prototype.hasOwnProperty.call(source, variant)) {
            return source[variant] ?? {};
        }
    }
    const first = Object.keys(source)[0];
    return first === undefined ? {} : source[first] ?? {};
};

/**
 * Build `translate` utility over an arbitrary dictionary
 */
export const createTranslate = <T extends DictionaryShape = DictionaryShape>({
    dict,
    lang,
    computed
}: {
    /**
     * Current dictionary value
     */
    dict: ReadonlySignal<T>;
    /**
     * Current language, used for plural rules
     */
    lang: ReadonlySignal<string>;
    /**
     * Computed factory of the current environment
     */
    computed: <R>(fn: () => R) => ReadonlySignal<R>;
}): DictionaryTranslate<T> => {
    const translate = (path: string, arg?: DictionaryParams | number | ReadonlySignal<number>) =>
        computed(() => {
            const value = resolveKey(dict.value, path);
            const resolvedArg = isSignal(arg) ? arg.value : arg;
            const isCount = typeof resolvedArg === 'number';
            if (isCount) {
                if (!value || typeof value !== 'object') {
                    return value === undefined || value === null ? path : '' + value;
                }
                const forms = value as Record<string, string>;
                const form = forms[plural(lang.value, resolvedArg)] ?? forms.other ?? path;
                return interpolate(form, { count: resolvedArg });
            }
            const template = value === undefined || value === null ? path : '' + value;
            return arg ? interpolate(template, arg as DictionaryParams) : template;
        });
    return translate as DictionaryTranslate<T>;
};

/**
 * Create a `translate` function over an in-code dictionary
 */
export const createDictionary = <T extends DictionarySource>({
    source,
    scope,
    computed
}: {
    source: T;
    scope: RootScope;
    computed: <R>(fn: () => R) => ReadonlySignal<R>
}): DictionaryTranslate<T[keyof T]> => {
    const { intl } = scope;
    const dict = computed(() =>
        selectLocale(source, intl.lang.value, intl.initialLang) as T[keyof T]);
    return createTranslate<T[keyof T]>({
        dict,
        lang: intl.lang,
        computed
    });
};

/**
 * Create dictionary utilities backed by a regular resource
 */
export const createDictionaryResource = <T extends DictionaryShape = DictionaryShape>({
    name,
    scope,
    computed,
    resourceFn
}: {
    name: string;
    scope: RootScope;
    computed: <R>(fn: () => R) => ReadonlySignal<R>
    resourceFn: DictionaryFactory;
}): DictionaryUtils<T> => {
    const { resources: cache, intl } = scope;
    intl.names.add(name);
    // the language is fixed at creation:
    // the resource key and the fetched locale always match
    const lang = untracked(() => intl.lang.value);
    const key = dictKey(lang, name);
    const [res] = resourceFn<DictionaryShape>(
        (abortSignal) => fetchWithFallback(intl, name, lang, abortSignal),
        { key, keepPreviousState: true }
    );

    // read the entry of the *current* language
    const dict = computed<DictionaryShape>(() => {
        const entry = cache.get(dictKey(intl.lang.value, name));
        const value = entry ? entry.state.value : res.state.value;
        return (value ?? {}) as DictionaryShape;
    });
    const error = computed<Error | null>(() => {
        const entry = cache.get(dictKey(intl.lang.value, name));
        return entry ? entry.error.value as Error | null : res.error.value;
    });

    return {
        translate: createTranslate<DictionaryShape>({
            dict,
            lang: intl.lang,
            computed
        }) as DictionaryTranslate<T>,
        pending: res.pending,
        error,
        ready: computed(() => !res.pending.value && error.value === null)
    };
};

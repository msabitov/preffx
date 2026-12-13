import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { h, createRoot, PC } from '../src/index';
import { createRoot as createServerRoot } from '../src/server';
import { signal } from '../src/state';

function tick(ms: number = 0): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
}

type Dicts = Record<string, Record<string, any>>;

const enKeys = {
    title: 'Hello',
    greeting: 'My name is {name}',
    nested: { deep: 'Nested string' },
    items: { one: '{count} item', other: '{count} items' },
};

const ruKeys = {
    title: 'Привет',
    greeting: 'Меня зовут {name}',
    nested: { deep: 'Вложенная строка' },
    items: {
        one: '{count} предмет',
        few: '{count} предмета',
        many: '{count} предметов',
        other: '{count} предмета',
    },
};

const enExtra = { badge: 'New' };
const ruExtra = { badge: 'Новое' };

const dicts: Dicts = {
    'en/keys': enKeys,
    'ru/keys': ruKeys,
    'en/extra': enExtra,
    'ru/extra': ruExtra,
    // language-less mode: `${dictionaryURL}/${name}.json`
    keys: enKeys,
};

const ID = {
    title: 'title',
    deep: 'deep',
    greeting: 'greeting',
    plural: 'plural',
    lang: 'lang-value',
    display: 'lang-display',
    setRu: 'set-lang-ru',
    setEn: 'set-lang-en'
};

const ID_ATTR = Object.fromEntries(
    Object.entries(ID).map(([k, v]) => [k, '#' + v])
) as Record<keyof typeof ID, string>;


// `https://cdn.test/intl/en/keys.json` -> `en/keys`
// `https://cdn.test/intl/keys.json`    -> `keys`
const keyOf = (url: string): string =>
    String(url)
        .replace(/^https?:\/\/[^/]+\/intl\/?/, '')
        .replace(/\.json$/, '');

const makeFetch = (failing: Set<string> = new Set()) => vi.fn(async (url: string) => {
    const key = keyOf(url);
    if (failing.has(key) || !(key in dicts)) {
        return { ok: false, status: 404 } as unknown as Response;
    }
    return {
        ok: true,
        status: 200,
        json: async () => dicts[key],
    } as unknown as Response;
});

type DeferredCall = {
    url: string;
    resolve: (body: Record<string, unknown>) => void;
    reject: (error: unknown) => void;
};

/**
 * Fetch mock whose responses are resolved manually
 */
const makeDeferredFetch = () => {
    const calls: DeferredCall[] = [];
    const fn = vi.fn((url: string) => new Promise<Response>((resolve, reject) => {
        calls.push({
            url: String(url),
            resolve: (body) => resolve({
                ok: true,
                status: 200,
                json: async () => body,
            } as unknown as Response),
            reject,
        });
    }));
    return { fn, calls };
};

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('Intl', () => {
    describe('lang / setLang', () => {
        let rootElement: HTMLDivElement;
        let originalLang: string | null;

        beforeAll(() => {
            // Save original lang attribute so we can restore it
            originalLang = globalThis.document.documentElement.getAttribute('lang');

            rootElement = globalThis.document.createElement('div');
            rootElement.id = 'lang-app';
            globalThis.document.body.appendChild(rootElement);
        });

        // `beforeAll` ignores a returned callback, so cleanup must live in `afterAll`
        afterAll(() => {
            rootElement.remove();
            const html = globalThis.document.documentElement;
            if (originalLang) {
                html.setAttribute('lang', originalLang);
            } else {
                html.removeAttribute('lang');
            }
        });

        const LangDisplayComponent: PC = (_, { lang }) => {
            return h('span', { id: ID.lang, children: [lang] });
        };

        const LangControlComponent: PC = (_, { lang, setLang }) => {
            return h('div', {
                children: [
                    h('span', { id: ID.display, children: [lang] }),
                    h('button', {
                        id: ID.setRu,
                        onClick: () => setLang('ru'),
                        children: ['RU'],
                    }),
                    h('button', {
                        id: ID.setEn,
                        onClick: () => setLang('en'),
                        children: ['EN'],
                    }),
                ],
            });
        };

        test('lang signal reads `initialLang`', async () => {
            const root = createRoot({ initialLang: 'en' });
            root.mount(LangDisplayComponent, { node: rootElement });
            await tick();

            expect(rootElement.querySelector(ID_ATTR.lang)?.textContent).toBe('en');

            root.destroy();
        });

        test('lang signal is empty string when `initialLang` is omitted', async () => {
            const root = createRoot();
            root.mount(LangDisplayComponent, { node: rootElement });
            await tick();

            expect(rootElement.querySelector(ID_ATTR.lang)?.textContent).toBe('');

            root.destroy();
        });

        test('the root never reads the <html lang> attribute', async () => {
            const html = globalThis.document.documentElement;
            html.setAttribute('lang', 'de');

            const root = createRoot({ initialLang: 'en' });
            root.mount(LangDisplayComponent, { node: rootElement });
            await tick();

            expect(rootElement.querySelector(ID_ATTR.lang)?.textContent).toBe('en');

            root.destroy();
        });

        test('setLang updates lang signal value', async () => {
            const root = createRoot({ initialLang: 'en' });
            root.mount(LangControlComponent, { node: rootElement });
            await tick();

            (rootElement.querySelector(ID_ATTR.setRu) as HTMLButtonElement).click();
            await tick();

            expect(rootElement.querySelector(ID_ATTR.display)?.textContent).toBe('ru');

            root.destroy();
        });

        test('setLang does not write the <html lang> attribute', async () => {
            const html = globalThis.document.documentElement;
            html.setAttribute('lang', 'de');

            const root = createRoot({ initialLang: 'en' });
            root.mount(LangControlComponent, { node: rootElement });
            await tick();

            (rootElement.querySelector(ID_ATTR.setRu) as HTMLButtonElement).click();
            await tick();

            expect(rootElement.querySelector(ID_ATTR.display)?.textContent).toBe('ru');
            expect(html.getAttribute('lang')).toBe('de');

            root.destroy();
        });

        test('an external <html lang> change does not affect the root', async () => {
            const html = globalThis.document.documentElement;
            html.setAttribute('lang', 'de');

            const root = createRoot({ initialLang: 'en' });
            root.mount(LangDisplayComponent, { node: rootElement });
            await tick();

            html.setAttribute('lang', 'fr');
            await tick(20);

            expect(rootElement.querySelector(ID_ATTR.lang)?.textContent).toBe('en');

            root.destroy();
        });

        test('reactivity — component re-renders when lang changes via setLang', async () => {
            const root = createRoot({ initialLang: 'fr' });
            root.mount(LangControlComponent, { node: rootElement });
            await tick();

            expect(rootElement.querySelector(ID_ATTR.display)?.textContent).toBe('fr');

            (rootElement.querySelector(ID_ATTR.setRu) as HTMLButtonElement).click();
            await tick();

            expect(rootElement.querySelector(ID_ATTR.display)?.textContent).toBe('ru');

            root.destroy();
        });
    });

    describe('dictionary resource', () => {
        let rootElement: HTMLDivElement;

        beforeAll(() => {
            rootElement = globalThis.document.createElement('div');
            rootElement.id = 'dicts-app';
            globalThis.document.body.appendChild(rootElement);
        });

        afterAll(() => {
            rootElement.remove();
        });

        const DictComponent: PC = (_, { dictionaryResource }) => {
            const { translate } = dictionaryResource('keys');
            return h('div', {
                children: [
                    h('span', { id: 'title', children: [translate('title')] }),
                    h('span', { id: 'deep', children: [translate('nested.deep')] }),
                    h('span', { id: 'greeting', children: [translate('greeting', { name: 'PreffX' })] }),
                    h('span', { id: 'plural', children: [translate('items', 2)] }),
                ],
            });
        };

        test('loads a dictionary from `${dictionaryURL}/${lang}/${name}.json`', async () => {
            const fetchMock = makeFetch();
            vi.stubGlobal('fetch', fetchMock);

            const root = createRoot({ dictionaryURL: 'https://cdn.test/intl', initialLang: 'en' });
            root.mount(DictComponent, { node: rootElement });
            await tick(20);

            expect(fetchMock).toHaveBeenCalledTimes(1);
            expect(String(fetchMock.mock.calls[0][0])).toBe('https://cdn.test/intl/en/keys.json');
            expect(rootElement.querySelector('#title')?.textContent).toBe('Hello');

            root.destroy();
        });

        test('resolves dot-path keys', async () => {
            vi.stubGlobal('fetch', makeFetch());

            const root = createRoot({ dictionaryURL: 'https://cdn.test/intl', initialLang: 'en' });
            root.mount(DictComponent, { node: rootElement });
            await tick(20);

            expect(rootElement.querySelector('#deep')?.textContent).toBe('Nested string');

            root.destroy();
        });

        test('interpolates `{name}` placeholders', async () => {
            vi.stubGlobal('fetch', makeFetch());

            const root = createRoot({ dictionaryURL: 'https://cdn.test/intl', initialLang: 'en' });
            root.mount(DictComponent, { node: rootElement });
            await tick(20);

            expect(rootElement.querySelector('#greeting')?.textContent).toBe('My name is PreffX');

            root.destroy();
        });

        test('interpolates signal params reactively', async () => {
            vi.stubGlobal('fetch', makeFetch());
            const name = signal('Ann');

            const ReactiveComponent: PC = (_, { dictionaryResource }) => {
                const { translate } = dictionaryResource('keys');
                return h('span', { id: 'reactive', children: [translate('greeting', { name })] });
            };

            const root = createRoot({ dictionaryURL: 'https://cdn.test/intl', initialLang: 'en' });
            root.mount(ReactiveComponent, { node: rootElement });
            await tick(20);
            expect(rootElement.querySelector('#reactive')?.textContent).toBe('My name is Ann');

            name.value = 'Bob';
            await tick();
            expect(rootElement.querySelector('#reactive')?.textContent).toBe('My name is Bob');

            root.destroy();
        });

        test('selects a plural form by count', async () => {
            vi.stubGlobal('fetch', makeFetch());

            const root = createRoot({ dictionaryURL: 'https://cdn.test/intl', initialLang: 'en' });
            root.mount(DictComponent, { node: rootElement });
            await tick(20);

            expect(rootElement.querySelector('#plural')?.textContent).toBe('2 items');

            root.destroy();
        });

        test('selects a plural form by a count signal', async () => {
            vi.stubGlobal('fetch', makeFetch());
            const count = signal(1);

            const PluralComponent: PC = (_, { dictionaryResource }) => {
                const { translate } = dictionaryResource('keys');
                return h('span', { id: 'plural-signal', children: [translate('items', count)] });
            };

            const root = createRoot({ dictionaryURL: 'https://cdn.test/intl', initialLang: 'en' });
            root.mount(PluralComponent, { node: rootElement });
            await tick(20);
            expect(rootElement.querySelector('#plural-signal')?.textContent).toBe('1 item');

            count.value = 5;
            await tick();
            expect(rootElement.querySelector('#plural-signal')?.textContent).toBe('5 items');

            root.destroy();
        });

        test('uses the language plural rules', async () => {
            vi.stubGlobal('fetch', makeFetch());

            const PluralComponent: PC = (_, { dictionaryResource }) => {
                const { translate } = dictionaryResource('keys');
                return h('div', {
                    children: [
                        h('span', { id: 'p1', children: [translate('items', 1)] }),
                        h('span', { id: 'p2', children: [translate('items', 2)] }),
                        h('span', { id: 'p5', children: [translate('items', 5)] }),
                    ],
                });
            };

            const root = createRoot({ dictionaryURL: 'https://cdn.test/intl', initialLang: 'ru' });
            root.mount(PluralComponent, { node: rootElement });
            await tick(20);

            expect(rootElement.querySelector('#p1')?.textContent).toBe('1 предмет');
            expect(rootElement.querySelector('#p2')?.textContent).toBe('2 предмета');
            expect(rootElement.querySelector('#p5')?.textContent).toBe('5 предметов');

            root.destroy();
        });

        test('falls back to the base language, then to initialLang', async () => {
            const fetchMock = makeFetch();
            vi.stubGlobal('fetch', fetchMock);

            const root = createRoot({ dictionaryURL: 'https://cdn.test/intl', initialLang: 'en' });
            root.mount(DictComponent, { node: rootElement });
            await tick(20);
            expect(rootElement.querySelector(ID_ATTR.title)?.textContent).toBe('Hello');

            // 'de-DE' is missing: 'de-DE' -> 'de' -> 'en'
            await root.setLang('de-DE');
            await tick(20);

            expect(rootElement.querySelector('#title')?.textContent).toBe('Hello');

            root.destroy();
        });

        test('language switch reloads every registered dictionary', async () => {
            const fetchMock = makeFetch();
            vi.stubGlobal('fetch', fetchMock);

            const idFirst = 'id-1';
            const idSecond = 'id-2';

            const TwoDicts: PC = (_, { dictionaryResource }) => {
                const keys = dictionaryResource('keys');
                const extra = dictionaryResource('extra');
                return h('div', {
                    children: [
                        h('span', { id: idFirst, children: [keys.translate('title')] }),
                        h('span', { id: idSecond, children: [extra.translate('badge')] }),
                    ],
                });
            };

            const root = createRoot({ dictionaryURL: 'https://cdn.test/intl', initialLang: 'en' });
            root.mount(TwoDicts, { node: rootElement });
            await tick(20);

            expect(rootElement.querySelector('#' + idFirst)?.textContent).toBe('Hello');
            expect(rootElement.querySelector('#' + idSecond)?.textContent).toBe('New');

            await root.setLang('ru');
            await tick(20);

            expect(rootElement.querySelector('#' + idFirst)?.textContent).toBe('Привет');
            expect(rootElement.querySelector('#' + idSecond)?.textContent).toBe('Новое');

            root.destroy();
        });

        test('language switch is atomic — no fallback flash', async () => {
            vi.stubGlobal('fetch', makeFetch());

            const idFirst = 'id-1';
            const idSecond = 'id-2';

            const StatusComponent: PC = (_, { dictionaryResource, computed }) => {
                const { translate, pending } = dictionaryResource('keys');
                return h('div', {
                    children: [
                        h('span', { id: idFirst, children: [translate('title')] }),
                        h('span', { id: idSecond, children: [computed(() => '' + pending.value)] }),
                    ],
                });
            };

            const root = createRoot({ dictionaryURL: 'https://cdn.test/intl', initialLang: 'en' });
            root.mount(StatusComponent, { node: rootElement });
            await tick(20);

            await root.setLang('ru');
            await tick(20);

            // Dictionary `pending` is per-component and is not touched by setLang
            expect(rootElement.querySelector('#' + idSecond)?.textContent).toBe('false');
            expect(rootElement.querySelector('#' + idFirst)?.textContent).toBe('Привет');

            root.destroy();
        });

        test('keeps previous data and reports an error when every candidate fails', async () => {
            vi.stubGlobal('fetch', makeFetch());

            const idFirst = 'id-1';
            const idSecond = 'id-2';
            const idThird = 'id-3';

            const StatusComponent: PC = (_, { dictionaryResource, computed }) => {
                const { translate, error, ready } = dictionaryResource('keys');
                return h('div', {
                    children: [
                        h('span', { id: idFirst, children: [translate('title')] }),
                        h('span', { id: idSecond, children: [computed(() => error.value?.message ?? '')] }),
                        h('span', { id: idThird, children: [computed(() => '' + ready.value)] }),
                    ],
                });
            };

            const root = createRoot({ dictionaryURL: 'https://cdn.test/intl', initialLang: 'en' });
            root.mount(StatusComponent, { node: rootElement });
            await tick(20);

            expect(rootElement.querySelector('#' + idFirst)?.textContent).toBe('Hello');
            expect(rootElement.querySelector('#' + idSecond)?.textContent).toBe('');
            expect(rootElement.querySelector('#' + idThird)?.textContent).toBe('true');

            // every candidate for 'ru' fails
            vi.stubGlobal('fetch', makeFetch(new Set(['ru/keys', 'en/keys'])));
            await root.setLang('ru');
            await tick(20);

            // previous data is kept, error is reported
            expect(rootElement.querySelector('#' + idFirst)?.textContent).toBe('Hello');
            expect(rootElement.querySelector('#' + idSecond)?.textContent).toContain('keys');
            expect(rootElement.querySelector('#' + idThird)?.textContent).toBe('false');

            root.destroy();
        });

        test('loads from `${dictionaryURL}/${name}.json` when `initialLang` is omitted', async () => {
            const fetchMock = makeFetch();
            vi.stubGlobal('fetch', fetchMock);

            const root = createRoot({ dictionaryURL: 'https://cdn.test/intl' });
            root.mount(DictComponent, { node: rootElement });
            await tick(20);

            expect(fetchMock).toHaveBeenCalledTimes(1);
            expect(String(fetchMock.mock.calls[0][0])).toBe('https://cdn.test/intl/keys.json');
            expect(rootElement.querySelector('#title')?.textContent).toBe('Hello');

            root.destroy();
        });

        test('returns the key itself when it is missing', async () => {
            vi.stubGlobal('fetch', makeFetch());

            const id = 'missing';

            const MissingComponent: PC = (_, { dictionaryResource }) => {
                const { translate } = dictionaryResource('keys');
                return h('span', { id, children: [translate('unknown.key')] });
            };

            const root = createRoot({ dictionaryURL: 'https://cdn.test/intl', initialLang: 'en' });
            root.mount(MissingComponent, { node: rootElement });
            await tick(20);

            expect(rootElement.querySelector('#' + id)?.textContent).toBe('unknown.key');

            root.destroy();
        });

        test('deduplicates concurrent loads of the same dictionary', async () => {
            const fetchMock = makeFetch();
            vi.stubGlobal('fetch', fetchMock);

            const idFirst = 'id-1';
            const idSecond = 'id-2';

            const Twice: PC = (_, { dictionaryResource }) => {
                const a = dictionaryResource('keys');
                const b = dictionaryResource('keys');
                return h('div', {
                    children: [
                        h('span', { id: idFirst, children: [a.translate('title')] }),
                        h('span', { id: idSecond, children: [b.translate('title')] }),
                    ],
                });
            };

            const root = createRoot({ dictionaryURL: 'https://cdn.test/intl', initialLang: 'en' });
            root.mount(Twice, { node: rootElement });
            await tick(20);

            expect(fetchMock).toHaveBeenCalledTimes(1);
            expect(rootElement.querySelector('#' + idFirst)?.textContent).toBe('Hello');
            expect(rootElement.querySelector('#' + idSecond)?.textContent).toBe('Hello');

            root.destroy();
        });

        test('hydrates from the server preload without refetching', async () => {
            const fetchMock = makeFetch();
            vi.stubGlobal('fetch', fetchMock);

            const server = createServerRoot({
                prefix: 'app',
                dictionaryURL: 'https://cdn.test/intl',
                initialLang: 'en',
            });
            const app = () => h(DictComponent as any, {});
            const { preload, serialize } = server.renderToString(app);
            await preload();
            const html = serialize();

            expect(html).toContain('Hello');
            expect(html).toContain('data-preffx-preload=');

            const hydRoot = globalThis.document.createElement('div');
            globalThis.document.body.appendChild(hydRoot);
            hydRoot.innerHTML = html;

            const callsBeforeMount = fetchMock.mock.calls.length;
            const client = createRoot({
                prefix: 'app',
                dictionaryURL: 'https://cdn.test/intl',
                initialLang: 'en',
            });
            client.mount(DictComponent, { node: hydRoot });
            await tick(20);

            expect(hydRoot.querySelector(ID_ATTR.title)?.textContent).toBe('Hello');
            expect(fetchMock.mock.calls.length).toBe(callsBeforeMount);

            client.destroy();
            hydRoot.remove();
        });

        test('setLang(null) falls back to `initialLang`', async () => {
            vi.stubGlobal('fetch', makeFetch());

            const root = createRoot({ dictionaryURL: 'https://cdn.test/intl', initialLang: 'en' });
            root.mount(DictComponent, { node: rootElement });
            await tick(20);
            expect(rootElement.querySelector(ID_ATTR.title)?.textContent).toBe('Hello');

            await root.setLang('ru');
            await tick(20);
            expect(rootElement.querySelector(ID_ATTR.title)?.textContent).toBe('Привет');

            await root.setLang(null);
            await tick(20);
            expect(rootElement.querySelector(ID_ATTR.title)?.textContent).toBe('Hello');

            root.destroy();
        });

        test('setLang with the current language does not refetch', async () => {
            const fetchMock = makeFetch();
            vi.stubGlobal('fetch', fetchMock);

            const root = createRoot({ dictionaryURL: 'https://cdn.test/intl', initialLang: 'en' });
            root.mount(DictComponent, { node: rootElement });
            await tick(20);

            const calls = fetchMock.mock.calls.length;
            await root.setLang('en');
            await tick(20);

            expect(fetchMock.mock.calls.length).toBe(calls);

            root.destroy();
        });

        test('keeps the previous text visible until the new dictionary resolves', async () => {
            const { fn, calls } = makeDeferredFetch();
            vi.stubGlobal('fetch', fn);

            const root = createRoot({ dictionaryURL: 'https://cdn.test/intl', initialLang: 'en' });
            root.mount(DictComponent, { node: rootElement });

            await vi.waitFor(() => expect(calls.length).toBe(1));
            calls[0].resolve(enKeys);
            await vi.waitFor(() =>
                expect(rootElement.querySelector('#title')?.textContent).toBe('Hello'));

            const switching = root.setLang('ru');
            await vi.waitFor(() => expect(calls.length).toBe(2));

            // the old dictionary is still rendered — no fallback flash
            expect(rootElement.querySelector(ID_ATTR.title)?.textContent).toBe('Hello');

            calls[1].resolve(ruKeys);
            await switching;
            await tick();

            expect(rootElement.querySelector(ID_ATTR.title)?.textContent).toBe('Привет');

            root.destroy();
        });

        test('the last setLang wins when switches overlap', async () => {
            const { fn, calls } = makeDeferredFetch();
            vi.stubGlobal('fetch', fn);

            const root = createRoot({ dictionaryURL: 'https://cdn.test/intl', initialLang: 'en' });
            root.mount(DictComponent, { node: rootElement });

            await vi.waitFor(() => expect(calls.length).toBe(1));
            calls[0].resolve(enKeys);
            await vi.waitFor(() =>
                expect(rootElement.querySelector(ID_ATTR.title)?.textContent).toBe('Hello'));

            const toRu = root.setLang('ru');
            await vi.waitFor(() => expect(calls.length).toBe(2));
            const toDe = root.setLang('de');
            await vi.waitFor(() => expect(calls.length).toBe(3));

            // resolve out of order: the stale `ru` first, then the winning `de`
            calls[1].resolve(ruKeys);
            await toRu;
            calls[2].resolve({ title: 'Hallo' });
            await toDe;
            await tick();

            expect(rootElement.querySelector(ID_ATTR.title)?.textContent).toBe('Hallo');

            root.destroy();
        });

        test('uses the `other` plural form for zero', async () => {
            vi.stubGlobal('fetch', makeFetch());

            const Zero: PC = (_, { dictionaryResource }) => {
                const { translate } = dictionaryResource('keys');
                return h('span', { id: 'zero', children: [translate('items', 0)] });
            };

            const root = createRoot({ dictionaryURL: 'https://cdn.test/intl', initialLang: 'en' });
            root.mount(Zero, { node: rootElement });
            await tick(20);

            expect(rootElement.querySelector('#zero')?.textContent).toBe('0 items');

            root.destroy();
        });

        test('keeps unknown placeholders untouched', async () => {
            vi.stubGlobal('fetch', makeFetch());

            const Partial: PC = (_, { dictionaryResource }) => {
                const { translate } = dictionaryResource('keys');
                return h('span', { id: 'partial', children: [translate('greeting', {})] });
            };

            const root = createRoot({ dictionaryURL: 'https://cdn.test/intl', initialLang: 'en' });
            root.mount(Partial, { node: rootElement });
            await tick(20);

            expect(rootElement.querySelector('#partial')?.textContent).toBe('My name is {name}');

            root.destroy();
        });
    });

    describe('dictionary (in-code)', () => {
        let rootElement: HTMLDivElement;

        beforeAll(() => {
            rootElement = globalThis.document.createElement('div');
            rootElement.id = 'code-dicts-app';
            globalThis.document.body.appendChild(rootElement);
        });

        afterAll(() => {
            rootElement.remove();
        });

        const source = {
            en: enKeys,
            ru: ruKeys,
        };

        const CodeDictComponent: PC = (_, { dictionary }) => {
            const translate = dictionary(source);
            return h('div', {
                children: [
                    h('span', { id: ID.title, children: [translate('title')] }),
                    h('span', { id: ID.deep, children: [translate('nested.deep')] }),
                    h('span', { id: ID.greeting, children: [translate('greeting', { name: 'PreffX' })] }),
                    h('span', { id: ID.plural, children: [translate('items', 2)] }),
                ],
            });
        };

        test('resolves values from the current language without fetching', async () => {
            const fetchMock = makeFetch();
            vi.stubGlobal('fetch', fetchMock);

            const root = createRoot({ initialLang: 'en' });
            root.mount(CodeDictComponent, { node: rootElement });
            await tick(20);

            expect(fetchMock).not.toHaveBeenCalled();
            expect(rootElement.querySelector(ID_ATTR.title)?.textContent).toBe('Hello');
            expect(rootElement.querySelector(ID_ATTR.deep)?.textContent).toBe('Nested string');
            expect(rootElement.querySelector(ID_ATTR.greeting)?.textContent).toBe('My name is PreffX');
            expect(rootElement.querySelector(ID_ATTR.plural)?.textContent).toBe('2 items');

            root.destroy();
        });

        test('switches the locale on setLang', async () => {
            vi.stubGlobal('fetch', makeFetch());

            const root = createRoot({ initialLang: 'en' });
            root.mount(CodeDictComponent, { node: rootElement });
            await tick(20);

            expect(rootElement.querySelector('#' + ID.title)?.textContent).toBe('Hello');

            await root.setLang('ru');
            await tick(20);

            expect(rootElement.querySelector(ID_ATTR.title)?.textContent).toBe('Привет');
            expect(rootElement.querySelector(ID_ATTR.greeting)?.textContent).toBe('Меня зовут PreffX');

            root.destroy();
        });

        test('uses the language plural rules', async () => {
            vi.stubGlobal('fetch', makeFetch());

            const idFirst = 'id-1';
            const idSecond = 'id-2';
            const idThird = 'id-3';

            const PluralComponent: PC = (_, { dictionary }) => {
                const translate = dictionary(source);
                return h('div', {
                    children: [
                        h('span', { id: idFirst, children: [translate('items', 1)] }),
                        h('span', { id: idSecond, children: [translate('items', 2)] }),
                        h('span', { id: idThird, children: [translate('items', 5)] }),
                    ],
                });
            };

            const root = createRoot({ initialLang: 'ru' });
            root.mount(PluralComponent, { node: rootElement });
            await tick(20);

            expect(rootElement.querySelector('#' + idFirst)?.textContent).toBe('1 предмет');
            expect(rootElement.querySelector('#' + idSecond)?.textContent).toBe('2 предмета');
            expect(rootElement.querySelector('#' + idThird)?.textContent).toBe('5 предметов');

            root.destroy();
        });

        test('falls back to the base language, then to initialLang', async () => {
            vi.stubGlobal('fetch', makeFetch());

            const root = createRoot({ initialLang: 'en' });
            root.mount(CodeDictComponent, { node: rootElement });
            await tick(20);

            // 'de-DE' is missing: 'de-DE' -> 'de' -> 'en'
            await root.setLang('de-DE');
            await tick(20);

            expect(rootElement.querySelector(ID_ATTR.title)?.textContent).toBe('Hello');

            root.destroy();
        });

        test('falls back to the first locale when nothing matches', async () => {
            vi.stubGlobal('fetch', makeFetch());

            const id = 'code-only-ru';

            const OnlyRu: PC = (_, { dictionary }) => {
                const translate = dictionary({ ru: ruKeys });
                return h('span', { id, children: [translate('title')] });
            };

            const root = createRoot({ initialLang: 'en' });
            root.mount(OnlyRu, { node: rootElement });
            await tick(20);

            expect(rootElement.querySelector('#' + id)?.textContent).toBe('Привет');

            root.destroy();
        });

        test('returns the key itself when it is missing', async () => {
            vi.stubGlobal('fetch', makeFetch());

            const id = 'code-missing';

            const MissingComponent: PC = (_, { dictionary }) => {
                const translate = dictionary(source);
                // a missing key is not part of the typed union
                return h('span', { id, children: [translate('unknown.key' as any)] });
            };

            const root = createRoot({ initialLang: 'en' });
            root.mount(MissingComponent, { node: rootElement });
            await tick(20);

            expect(rootElement.querySelector('#' + id)?.textContent).toBe('unknown.key');

            root.destroy();
        });

        test('returns `translate` directly, not a resource-like object', async () => {
            const id = 'code-shape';

            const Shape: PC = (_, { dictionary }) => {
                const translate = dictionary(source);
                return h('span', {
                    id,
                    children: [typeof translate === 'function' ? 'function' : 'object'],
                });
            };

            const root = createRoot({ initialLang: 'en' });
            root.mount(Shape, { node: rootElement });
            await tick(20);

            expect(rootElement.querySelector('#' + id)?.textContent).toBe('function');

            root.destroy();
        });

        test('does not register in intl.names, so setLang does not wait for it', async () => {
            const fetchMock = makeFetch();
            vi.stubGlobal('fetch', fetchMock);

            const root = createRoot({ initialLang: 'en' });
            root.mount(CodeDictComponent, { node: rootElement });
            await tick(20);

            await root.setLang('ru');
            await tick(20);

            expect(fetchMock).not.toHaveBeenCalled();

            root.destroy();
        });

        test('renders on the server without fetching', async () => {
            const fetchMock = makeFetch();
            vi.stubGlobal('fetch', fetchMock);

            const server = createServerRoot({ prefix: 'code', initialLang: 'ru' });
            const { preload, serialize } = server.renderToString(() => h(CodeDictComponent as any, {}));
            await preload();
            const html = serialize();

            expect(fetchMock).not.toHaveBeenCalled();
            expect(html).toContain('Привет');
            expect(html).toContain('Меня зовут PreffX');
        });

        test('prefers a literal key over dot-path traversal', async () => {
            const id = 'literal-dot';

            const Literal: PC = (_, { dictionary }) => {
                const translate = dictionary({ en: { 'a.b': 'literal' } });
                return h('span', { id, children: [translate('a.b')] });
            };

            const root = createRoot({ initialLang: 'en' });
            root.mount(Literal, { node: rootElement });
            await tick(20);

            expect(rootElement.querySelector('#' + id)?.textContent).toBe('literal');

            root.destroy();
        });
    });
});

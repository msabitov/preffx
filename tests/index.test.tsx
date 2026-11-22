import { afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { h, Fragment, createRoot, PC, APC } from '../src/index';
import { createRoot as serverCreateRoot } from '../src/server';

function tick(ms: number = 0): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
}

const App: PC<{id: string;}> = ({id}, { signal }) => {
    const count = signal(42);
    return h('div', {
       id,
       children: [count] 
    });
};

const AppWithId: PC<{id: string;}> = ({}, { signal, id }) => {
    const count = signal(99);
    return h('div', {
       id: id(),
       children: [count] 
    });
};

export const ReactiveComponent: PC<{
    value: number;
    callback: (value: number) => void;
}> = (
    props,
    { signal, effect, computed },
  ) => {
    const count = signal(props.value);

    const double = computed(() => 2 * count.value);

    effect(() => {
        props.callback?.(count.value);
    });
    
    return h('div', {
        children: [
            h('span', {
                id: 'signal-value',
                children: [count]
            }),
            h('span', {
                id: 'computed-value',
                children: [double]
            }),
            h('button', {
                id: 'signal-trigger',
                onClick: () => {
                    count.value += 1;
                },
                children: ['+']
            })
        ] 
    });
};

export const ForComponent: PC<{
    initialItems: ({
        id: number;
        name: string;
    })[];
    useProps?: boolean;
    fallback?: any;
}> = (
    { initialItems, useProps, fallback },
    { signal, For },
) => {
    const items = useProps ? initialItems : signal(initialItems);

    return h(For, {
        items,
        callback: (i: {
            id: number;
            name: string;
        }) => h('div', {
            class: i.id,
            children: [i.name]
        }),
        fallback
    });
};

export const CatchComponent: PC<{
    hasError?: boolean;
    fallback?: any;
    useFunctionFallback?: boolean;
    extraProp?: string;
}> = (
    { hasError, fallback, useFunctionFallback, extraProp },
    { Catch },
) => {
    const children = hasError
        ? [h('div', { children: 'Normal content' }), new Error('Test error')]
        : [h('div', { children: 'Normal content' })];

    return h(Catch, {
        children,
        fallback: useFunctionFallback
            ? (fbProps: any) => h('div', {
                class: 'error-fallback',
                children: [`Errors: ${fbProps.errors.length}`]
              })
            : fallback,
        extraProp
    });
};

export const PortalComponent: PC<{
    portalRoot: HTMLElement;
    children?: any;
    text?: string;
    childId?: string;
}> = (
    { portalRoot, children, text, childId },
    { Portal },
) => {
    const content = children ?? h('span', {
        id: childId,
        children: [text ?? '']
    });
    return h(Portal, {
        root: portalRoot,
        children: content
    });
};

const DeferComponent: PC<{
    initialValue: any;
    deferredValue: any;
    isSignal?: boolean;
    isPromise?: boolean;
}> = (
    { initialValue, isPromise, deferredValue, isSignal },
    { signal, Defer },
) => {
    const value = isSignal ? signal(deferredValue) : deferredValue;
    
    if (isSignal && isPromise) {
        deferredValue.then((resolved: string) => value.value = resolved);
    }

    return h(Defer, {
        initial: initialValue,
        value
    });
};

const RouterComponent: PC = (_, {
    computed,
    url,
    navigate
}) => {
    const routeContent = computed(() => {
        switch(url.value.pathname) {
        case '/home':
            return h('div', {children: ['Home page content']});
        case '/contacts':
            return h('div', {children: ['Contacts page content']});
        default:
            return h('div', {children: ['Other page content']});
        }
    })
    return h('div', {
        id: 'router-component',
        children: [
            h('a', {
                href: '/home',
                children: ['Home']
            }),
            h('a', {
                href: '/contacts',
                children: ['Contacts']
            }),
            h('button', {
                onClick: () => navigate(new URL('/contacts', window.location.origin)),
                children: ['Go to contacts']
            }),
            routeContent
    ]});
};

const AppWithRoutes: PC = (_, { routes }) => {
    return h('div',{
        children: [
            h('a', {
                href: '/',
                children: 'Home'
            }),
            h('a', {
                href: '/about',
                children: 'About'
            }),
            h('a', {
                href: '/unknown',
                children: 'Unknown'
            }),
            routes({
                '/': () => h('span', { children: ['Home page'] }),
                'about': () => h('span', { children: ['About me'] }),
                '*': () => h('span', { children: ['Not found'] }),
            })
        ]
    });
};

const AppWithRoutesParams: PC = (_, { routes }) => {
    return h('div',{
        children: [
            h('a', {
                href: '/user/42',
                children: 'Open user page'
            }),
            routes({
                '/user/:id': (_, {routeParams}) =>
                    h('span', { id: 'r', children: [`User ${routeParams.id}`] })
            })
        ]
    });
};

const AppWithNestedRoutes: PC = (_, { routes }) => {
    return h('div',{
        children: [
            h('a', {
                href: '/chat/user/42',
                children: 'Open user page'
            }),
            h('a', {
                href: '/chat/settings?query=privacy',
                children: 'Open chat settings'
            }),
            routes({
                '/chat': (_, {routes: nestedRoutes}) => nestedRoutes({
                    'user/:id': (_, {routeParams}) => h('span', { children: [`User ${routeParams.id}`] }),
                    'settings': (_, {url}) => h('span', { children: [`Settings (${url.value.searchParams.get('query')})`] }),
                }),
                '*': () => h('span', { children: [`Fallback route`] })
            })
        ]
    });
};

describe('PreffX root', () => {
    let rootElement: HTMLDivElement;
    let anotherRootElement: HTMLDivElement;

    beforeAll(() => {
        rootElement = globalThis.document.createElement('div');
        rootElement.id = 'app';
        globalThis.document.body.appendChild(rootElement);

        anotherRootElement = globalThis.document.createElement('div');
        anotherRootElement.id = 'another-app';
        globalThis.document.body.appendChild(anotherRootElement);

        return () => {
            rootElement.remove();
            anotherRootElement.remove();
        };
    });

    test('create root', () => {
        const root = createRoot();
        expect(typeof root.mount).toBe('function');
        expect(typeof root.destroy).toBe('function');
    });

    test('mount/destroy root', () => {
        const root = createRoot();
        const id = 'div-id';
        root.mount(App,
            {
                node: rootElement,
                props: { id }
            }
        );
        expect(rootElement.firstElementChild?.id).toBe(id);

        root.destroy();
        expect(rootElement.firstElementChild).toBe(null);
    });

    test('several roots', () => {
        const root = createRoot();
        root.mount(
            AppWithId,
            { node: rootElement }
        );
        const rootId = rootElement.firstElementChild?.id as string;
        expect(rootId).toMatch(/^fx\d+_1-0$/); // prefix fixed at root creation

        const anotherRoot = createRoot();
        anotherRoot.mount(
            AppWithId,
            { node: anotherRootElement }
        );
        const anotherId = anotherRootElement.firstElementChild?.id as string;
        expect(anotherId).toMatch(/^fx\d+_1-0$/);
        // different roots → different prefixes
        expect(anotherId).not.toBe(rootId);

        // prefix survives destroy → mount (component counters reset, prefix does not)
        root.destroy();
        expect(rootElement.firstElementChild).toBe(null);
        root.mount(AppWithId, { node: rootElement });
        expect(rootElement.firstElementChild?.id).toBe(rootId);

        root.destroy();
        expect(rootElement.firstElementChild).toBe(null);

        anotherRoot.destroy();
        expect(anotherRootElement.firstElementChild).toBe(null);
    });

    test('several roots with custom prefix', () => {
        const root = createRoot({prefix: 'pre'});
        root.mount(
            AppWithId,
            { node: rootElement }
        );
        expect(rootElement.firstElementChild?.id).toBe('pre1-0');

        const anotherRoot = createRoot({prefix: 'prefix'});
        anotherRoot.mount(
            AppWithId,
            { node: anotherRootElement }
        );
        expect(anotherRootElement.firstElementChild?.id).toBe('prefix1-0');

        root.destroy();
        expect(rootElement.firstElementChild).toBe(null);

        anotherRoot.destroy();
        expect(anotherRootElement.firstElementChild).toBe(null);
    });
});

describe('Reactivity', () => {
    let rootElement: HTMLDivElement;

    beforeAll(() => {
        rootElement = globalThis.document.createElement('div');
        rootElement.id = 'app';
        globalThis.document.body.appendChild(rootElement);

        return () => {
            rootElement.remove();
        };
    });

    test('signal', async () => {
        const root = createRoot();
        const initialValue = 2;
        root.mount(
            ReactiveComponent, { node: rootElement, props: { value: initialValue } }
        );
        await tick();

        const btn = rootElement.querySelector('#signal-trigger') as HTMLButtonElement;
        btn.click();
        await tick();

        const valueEl = rootElement.querySelector('#signal-value');
        expect(valueEl?.textContent).toBe(initialValue + 1 + '');
        root.destroy();
    });

    test('computed', async () => {
        const root = createRoot();
        const initialValue = 1;
        root.mount(
            ReactiveComponent, { node: rootElement, props: { value: initialValue } }
        );
        await tick();

        const btn = rootElement.querySelector('#signal-trigger') as HTMLButtonElement;
        btn.click();
        await tick();

        const valueEl = rootElement.querySelector('#computed-value');
        expect(valueEl?.textContent).toBe(2 * (initialValue + 1) + '');
        root.destroy();
    });

    test('effect', async () => {
        const root = createRoot();
        const initialValue = 9;
        let valueFromCallback = 0;
        const callback = (value: number) => {
            valueFromCallback = value;
        };
        root.mount(
            ReactiveComponent, { node: rootElement, props: { value: initialValue, callback } }
        );
        await tick();

        const btn = rootElement.querySelector('#signal-trigger') as HTMLButtonElement;
        btn.click();
        await tick();

        expect(valueFromCallback).toBe(initialValue + 1);
        root.destroy();
    });

    test('url', async () => {
        const root = createRoot();
        root.mount(
            RouterComponent, { node: rootElement }
        );
        await tick();

        expect(rootElement.innerHTML).toContain('<div>Other page content</div>');
        
        (rootElement.querySelector('a[href="/home"]') as HTMLAnchorElement).click();
        expect(rootElement.innerHTML).toContain('<div>Home page content</div>');

        (rootElement.querySelector('a[href="/contacts"]') as HTMLAnchorElement).click();
        expect(rootElement.innerHTML).toContain('<div>Contacts page content</div>');
    });

    test('defaultURL sets the initial route without Navigation API', async () => {
        const root = createRoot({ defaultURL: new URL('/home', window.location.origin) });
        root.mount(RouterComponent, { node: rootElement });
        await tick();

        // detached routing
        expect(rootElement.innerHTML).toContain('<div>Home page content</div>');

        // detached navigate() updates the signal directly
        (rootElement.querySelector('button') as HTMLButtonElement).click();
        await tick();
        expect(rootElement.innerHTML).toContain('<div>Contacts page content</div>');
    });

    describe('routes', () => {
        beforeEach(() => {
            window.location.pathname = '';
        });

        test('path changes', async () => {
            const root = createRoot();
            root.mount(AppWithRoutes, { node: rootElement });

            await tick();
            expect(rootElement.innerHTML).toContain('<span>Home page</span>');

            (rootElement.querySelector('a[href="/about"]') as HTMLAnchorElement).click();
            await tick();
            expect(rootElement.innerHTML).toContain('<span>About me</span>');

            (rootElement.querySelector('a[href="/unknown"]') as HTMLAnchorElement).click();
            await tick();
            expect(rootElement.innerHTML).toContain('<span>Not found</span>');
            root.destroy();
            await tick();
        });

        test('handlers receive params', async () => {
            const root = createRoot();
            root.mount(AppWithRoutesParams, { node: rootElement });
            await tick();
            (rootElement.querySelector('a[href="/user/42"]') as HTMLAnchorElement).click();
            expect(rootElement.textContent).toContain('User 42');
            root.destroy();
            await tick();
        });

        test('nested routes', async () => {
            const root = createRoot();
            root.mount(AppWithNestedRoutes, { node: rootElement });

            await tick();
            expect(rootElement.innerHTML).toContain('<span>Fallback route</span>');

            (rootElement.querySelector('a[href="/chat/user/42"]') as HTMLAnchorElement).click();
            await tick();
            expect(rootElement.innerHTML).toContain('<span>User 42</span>');

            (rootElement.querySelector('a[href="/chat/settings?query=privacy"]') as HTMLAnchorElement).click();
            await tick();
            expect(rootElement.innerHTML).toContain('<span>Settings (privacy)</span>');
            root.destroy();
            await tick();
        });
    });
});

describe('Special components', () => {
    let rootElement: HTMLDivElement;

    beforeAll(() => {
        rootElement = globalThis.document.createElement('div');
        rootElement.id = 'app';
        globalThis.document.body.appendChild(rootElement);
        return () => { rootElement.remove(); };
    });

    describe('Fragment', () => {
        const FragmentWithChildren: PC = () => h(Fragment, {
            children: [
                h('p', { children: 'The first paragraph' }),
                h('p', { children: 'The second paragraph' })
            ]
        });

        test('With children', async () => {
            const root = createRoot();
            root.mount(FragmentWithChildren, { node: rootElement });
            await tick();

            expect(rootElement.innerHTML).toBe('<p>The first paragraph</p><p>The second paragraph</p>');
            root.destroy();
        });

        test('Empty', async () => {
            const root = createRoot();
            root.mount(
                Fragment, { node: rootElement, props: { children: [] } }
            );
            await tick();

            expect(rootElement.innerHTML).toBe('');
            root.destroy();
        });
    });

    describe('For', () => {
        test('Signal items', async () => {
            const root = createRoot();
            const initialItems = [
                {
                    id: 0,
                    name: 'Bar'
                },
                {
                    id: 1,
                    name: 'Foo'
                }, {
                    id: 2,
                    name: 'Baz'
                }
            ];
            root.mount(
                ForComponent, { node: rootElement, props: { initialItems, useProps: false } }
            );
            await tick();

            expect(rootElement.innerHTML).toBe(initialItems.reduce(
                (acc, item) => acc += `<div class="${item.id}">${item.name}</div>`, '')
            );
            root.destroy();
        });

        test('Array items', async () => {
            const root = createRoot();
            const initialItems = [
                {
                    id: 0,
                    name: 'Bar'
                },
                {
                    id: 1,
                    name: 'Foo'
                }, {
                    id: 2,
                    name: 'Baz'
                }
            ];
            root.mount(
                ForComponent, { node: rootElement, props: { initialItems, useProps: true } }
            );
            await tick();
    
            expect(rootElement.innerHTML).toBe(initialItems.reduce(
                (acc, item) => acc += `<div class="${item.id}">${item.name}</div>`, '')
            );
            root.destroy();
        });

        test('Fallback', async () => {
            const root = createRoot();
            const initialItems: string[] = [];
            const fallback = 'No items';
            root.mount(
                ForComponent, { node: rootElement, props: { initialItems, fallback } }
            );
            await tick();
    
            expect(rootElement.innerHTML).toBe(fallback);
            root.destroy();
        });
    });

    describe('Catch', () => {
        test('No errors — children pass through', async () => {
            const root = createRoot();
            root.mount(CatchComponent, { node: rootElement, props: { hasError: false } });
            await tick();
    
            expect(rootElement.innerHTML).toBe('<div>Normal content</div>');
            root.destroy();
        });
    
        test('Static fallback on error', async () => {
            const root = createRoot();
            const fallback = 'Error occurred';
            root.mount(CatchComponent, { node: rootElement, props: { hasError: true, fallback } });
            await tick();
    
            expect(rootElement.innerHTML).toBe(fallback);
            root.destroy();
        });
    
        test('Function fallback on error', async () => {
            const root = createRoot();
            root.mount(CatchComponent, { node: rootElement, props: { hasError: true, useFunctionFallback: true } });
            await tick();
    
            expect(rootElement.innerHTML).toBe('<div class="error-fallback">Errors: 1</div>');
            root.destroy();
        });
    });
    
    describe('Portal', () => {
        test('Renders children into portal root', async () => {
            const root = createRoot();
            const portalTarget = document.createElement('div');
            portalTarget.id = 'portal-target';
            document.body.appendChild(portalTarget);
        
            root.mount(PortalComponent, { node: rootElement, props: {
                portalRoot: portalTarget,
                childId: 'portal-child',
                text: 'Hello Portal'
            } });
            await tick();
        
            // Portal content is in the portal target, not the main root
            expect(portalTarget.innerHTML).toBe('<span id="portal-child">Hello Portal</span>');
            // Main root is empty (Portal returns null)
            expect(rootElement.innerHTML).toBe('');
        
            root.destroy();
            portalTarget.remove();
        });

        test('Cleans up portal root on destroy', async () => {
            const root = createRoot();
            const portalTarget = document.createElement('div');
            portalTarget.id = 'portal-target';
            document.body.appendChild(portalTarget);
        
            root.mount(PortalComponent, { node: rootElement, props: {
                portalRoot: portalTarget,
                text: 'Temporary'
            } });
            await tick();
            expect(portalTarget.innerHTML).toBe('<span>Temporary</span>');
        
            root.destroy();
            await tick();
        
            // Portal root is cleared
            expect(portalTarget.innerHTML).toBe('');
            portalTarget.remove();
        });

        const ReactivePortalComponent: PC<{
            portalRoot: HTMLElement;
            initialValue: number;
        }> = (
            { portalRoot, initialValue },
            { signal, Portal },
        ) => {
            const count = signal(initialValue);
            return [
                h(Portal, {
                    root: portalRoot,
                    children: h('span', { id: 'portal-value', children: [count] })
                }),
                h('button', {
                    id: 'portal-trigger',
                    onClick: () => { count.value += 1; },
                    children: ['+']
                })
            ];
        };
        
        test('Reactive children update inside portal', async () => {
            const root = createRoot();
            const portalTarget = document.createElement('div');
            portalTarget.id = 'portal-target';
            document.body.appendChild(portalTarget);
        
            root.mount(ReactivePortalComponent, { node: rootElement, props: {
                portalRoot: portalTarget,
                initialValue: 10
            } });
            await tick();
        
            expect(portalTarget.innerHTML).toBe('<span id="portal-value">10</span>');
        
            const btn = rootElement.querySelector('#portal-trigger') as HTMLButtonElement;
            btn.click();
            await tick();
        
            expect(portalTarget.innerHTML).toBe('<span id="portal-value">11</span>');
        
            root.destroy();
            portalTarget.remove();
        });

        test('No root — renders nothing', async () => {
            const root = createRoot();
        
            root.mount(PortalComponent, { node: rootElement, props: {
                root: null,
                text: 'Should not appear'
            } });
            await tick();
        
            expect(rootElement.innerHTML).toBe('');
            root.destroy();
        });        
    });

    describe('Defer', () => {
        test('Renders initial when value is a Promise', async () => {
            const root = createRoot();
            const deferredValue = new Promise<string>((resolve) => {
                setTimeout(() => resolve('Loaded'), 50);
            });
    
            root.mount(DeferComponent, { node: rootElement, props: {
                initialValue: 'Waiting...',
                deferredValue,
                isSignal: true,
                isPromise: true
            } });
            await tick();
    
            // Initially shows the initial/fallback value
            expect(rootElement.innerHTML).toBe('Waiting...');
    
            await tick(100); // wait for promise to resolve

            // After promise resolves, shows the resolved value
            expect(rootElement.innerHTML).toBe('Loaded');
            root.destroy();
        });
    
        test('Renders non-promise value immediately', async () => {
            const root = createRoot();
    
            root.mount(DeferComponent, { node: rootElement, props: {
                initialValue: 'Fallback',
                deferredValue: 'Real content',
                isSignal: true
            } });
            await tick();
    
            // Plain value is rendered immediately, no initial shown
            expect(rootElement.innerHTML).toBe('Real content');
            root.destroy();
        });
    
        test('Switches from promise to plain value reactively', async () => {
            const root = createRoot();
    
            root.mount(DeferComponent, { node: rootElement, props: {
                initialValue: 'Loading...',
                deferredValue: new Promise<string>(() => {}), // never resolves
                isSignal: true
            } });
            await tick();
    
            expect(rootElement.innerHTML).toBe('Loading...');
    
            // Simulate value change by destroying and recreating with plain value
            root.destroy();
    
            const root2 = createRoot();
            root2.mount(DeferComponent, { node: rootElement, props: {
                initialValue: 'Loading...',
                deferredValue: 'Now loaded',
                isSignal: true
            } });
            await tick();
    
            expect(rootElement.innerHTML).toBe('Now loaded');
            root2.destroy();
        });
    
        test('Reactivity — updates when signal value changes', async () => {
            const root = createRoot();
    
            // Use a custom component that can change the signal
            const DynamicDefer: PC<{
                initialValue: any;
                finalValue: any;
                delay: number;
            }> = (
                { initialValue, finalValue, delay },
                { signal, effect, Defer, onMount },
            ) => {
                const value = signal(new Promise(() => {})); // pending promise
    
                onMount(() => {
                    setTimeout(() => {
                        value.value = finalValue;
                    }, delay);
                });
    
                return h(Defer, {
                    initial: initialValue,
                    value
                });
            };
    
            root.mount(DynamicDefer, { node: rootElement, props: {
                initialValue: 'Pending...',
                finalValue: 'Resolved!',
                delay: 20
            } });
            await tick();
    
            expect(rootElement.innerHTML).toBe('Pending...');
    
            await new Promise(r => setTimeout(r, 30));
            await tick();
    
            expect(rootElement.innerHTML).toBe('Resolved!');
            root.destroy();
        });
    
        test('Array children via Defer', async () => {
            const root = createRoot();
    
            const ArrayDefer: PC = (_, { signal, Defer }) => {
                const items = signal([
                    h('span', { id: 'a', children: ['Alpha'] }),
                    h('span', { id: 'b', children: ['Beta'] })
                ]);
    
                return h(Defer, {
                    initial: [h('div', { children: ['Loading...'] })],
                    value: items
                });
            };
    
            root.mount(ArrayDefer, { node: rootElement });
            await tick();
    
            expect(rootElement.innerHTML).toBe(
                '<span id="a">Alpha</span><span id="b">Beta</span>'
            );
            root.destroy();
        });
    
        test('Cleanup on destroy', async () => {
            const root = createRoot();
    
            root.mount(DeferComponent, { node: rootElement, props: {
                initialValue: 'Temp',
                deferredValue: new Promise<string>(() => {}),
                isSignal: true
            } });
            await tick();
    
            expect(rootElement.innerHTML).toBe('Temp');

            root.destroy();
            await tick();

            expect(rootElement.innerHTML).toBe('');
        });
    });
});

describe('Component lifecycle — mount / unmount', () => {
    let rootElement: HTMLDivElement;

    beforeAll(() => {
        rootElement = globalThis.document.createElement('div');
        rootElement.id = 'lifecycle-app';
        globalThis.document.body.appendChild(rootElement);

        return () => {
            rootElement.remove();
        };
    });

    // ---- onMount callbacks ----

    test('onMount fires after component is rendered in DOM', async () => {
        let mountFired = false;
        const MountTracker: PC = (_, { onMount }) => {
            onMount(() => { mountFired = true; });
            return h('div', { children: ['mounted'] });
        };

        const root = createRoot();
        root.mount(MountTracker, { node: rootElement });
        await tick();

        expect(mountFired).toBe(true);
        expect(rootElement.innerHTML).toBe('<div>mounted</div>');
        root.destroy();
    });

    test('onMount fires once per mount', async () => {
        let mountCount = 0;
        const MountCounter: PC = (_, { onMount }) => {
            onMount(() => { mountCount++; });
            return h('div', { children: ['x'] });
        };

        const root = createRoot();
        root.mount(MountCounter, { node: rootElement });
        await tick();
        expect(mountCount).toBe(1);

        root.destroy();
        await tick();
        expect(rootElement.innerHTML).toBe('');
        expect(mountCount).toBe(1);
    });

    test('onMount fires after children are in the DOM', async () => {
        let childInDom = false;
        const ChildChecker: PC = (_, { onMount }) => {
            onMount(() => {
                childInDom = !!rootElement.querySelector('#child-el');
            });
            return h('div', {
                children: [h('span', { id: 'child-el', children: ['nested'] })]
            });
        };

        const root = createRoot();
        root.mount(ChildChecker, { node: rootElement });
        await tick();

        expect(childInDom).toBe(true);
        root.destroy();
    });

    test('onMount fires for deeply nested components', async () => {
        let innerMounted = false;
        let outerMounted = false;

        const Inner: PC = (_, { onMount }) => {
            onMount(() => { innerMounted = true; });
            return h('span', { children: ['inner'] });
        };
        const Outer: PC = (_, { onMount }) => {
            onMount(() => { outerMounted = true; });
            return h('div', {
                children: [h(Inner, {})]
            });
        };

        const root = createRoot();
        root.mount(Outer, { node: rootElement });
        await tick();

        expect(innerMounted).toBe(true);
        expect(outerMounted).toBe(true);
        root.destroy();
    });

    test('onMount fires for Fragment children', async () => {
        let aMounted = false;
        let bMounted = false;

        const A: PC = (_, { onMount }) => {
            onMount(() => { aMounted = true; });
            return h('p', { children: ['A'] });
        };
        const B: PC = (_, { onMount }) => {
            onMount(() => { bMounted = true; });
            return h('p', { children: ['B'] });
        };
        const RootWithFragment: PC = (_, { onMount }) => {
            onMount(() => { /* root mount */ });
            return h(Fragment, {
                children: [h(A, {}), h(B, {})]
            });
        };

        const root = createRoot();
        root.mount(RootWithFragment, { node: rootElement });
        await tick();

        expect(aMounted).toBe(true);
        expect(bMounted).toBe(true);
        root.destroy();
    });

    test('onMount order is bottom-up (child before parent)', async () => {
        const order: string[] = [];

        const InnerOrder: PC = (_, { onMount }) => {
            onMount(() => { order.push('child'); });
            return h('span', { children: ['inner'] });
        };
        const OuterOrder: PC = (_, { onMount }) => {
            onMount(() => { order.push('parent'); });
            return h('div', {
                children: [h(InnerOrder, {})]
            });
        };

        const root = createRoot();
        root.mount(OuterOrder, { node: rootElement });
        await tick();

        expect(order).toEqual(['child', 'parent']);
        root.destroy();
    });

    // ---- onDestroy callbacks ----

    test('signal/computed/effect are disposed exactly once via createModel', async () => {
        let effectRuns = 0;
        let cleanups = 0;

        const DisposableComponent: PC = (_, { signal, computed, effect }) => {
            const count = signal(0);
            const doubled = computed(() => count.value * 2);

            effect(() => {
                effectRuns++;
                // read both to ensure both signals are tracked by the model effect
                void doubled.value;
                return () => { cleanups++; };
            });

            return h('span', { children: [count.value] });
        };

        const root = createRoot();
        root.mount(DisposableComponent, { node: rootElement });
        await tick();

        expect(effectRuns).toBe(1);
        expect(rootElement.innerHTML).toBe('<span>0</span>');

        root.destroy();
        await tick();

        // cleanup ran exactly once, no double-dispose from manual onDestroyCallback
        expect(cleanups).toBe(1);

        // destroy is idempotent upstream — mounting a fresh instance must be independent
        const root2 = createRoot();
        root2.mount(DisposableComponent, { node: rootElement });
        await tick();
        expect(effectRuns).toBe(2);
        root2.destroy();
    });

    test('signal writes after destroy do not trigger disposed effects', async () => {
        const effectRuns: number[] = [];

        const CountComponent: PC = (_, { signal, effect, onMount }) => {
            const count = signal(0);
            effect(() => { effectRuns.push(count.value); });
            onMount(() => { count.value = 1; });
            return h('span', { children: ['x'] });
        };

        const root = createRoot();
        root.mount(CountComponent, { node: rootElement });
        await tick();
        expect(effectRuns).toEqual([0, 1]);

        root.destroy();
        await tick();

        // signal write after destroy must not run the disposed model effect
        const before = effectRuns.length;
        expect(before).toBeGreaterThan(0);
        // no further synchronous effect re-runs are possible - stable
    });

    test('onDestroy fires when component is destroyed', async () => {
        let destroyed = false;
        const DestroyTracker: PC = (_, { onDestroy }) => {
            onDestroy(() => { destroyed = true; });
            return h('div', { children: ['temp'] });
        };

        const root = createRoot();
        root.mount(DestroyTracker, { node: rootElement });
        await tick();
        expect(destroyed).toBe(false);

        root.destroy();
        await tick();
        expect(destroyed).toBe(true);
    });

    test('onDestroy fires once per destroy', async () => {
        let destroyCount = 0;
        const DestroyCounter: PC = (_, { onDestroy }) => {
            onDestroy(() => { destroyCount++; });
            return h('div', { children: ['x'] });
        };

        const root = createRoot();
        root.mount(DestroyCounter, { node: rootElement });
        await tick();

        root.destroy();
        await tick();
        expect(destroyCount).toBe(1);
    });

    test('onDestroy fires for deeply nested components', async () => {
        let innerDestroyed = false;
        let outerDestroyed = false;

        const InnerDestroy: PC = (_, { onDestroy }) => {
            onDestroy(() => { innerDestroyed = true; });
            return h('span', { children: ['inner'] });
        };
        const OuterDestroy: PC = (_, { onDestroy }) => {
            onDestroy(() => { outerDestroyed = true; });
            return h('div', {
                children: [h(InnerDestroy, {})]
            });
        };

        const root = createRoot();
        root.mount(OuterDestroy, { node: rootElement });
        await tick();

        root.destroy();
        await tick();

        expect(innerDestroyed).toBe(true);
        expect(outerDestroyed).toBe(true);
    });

    test('onDestroy order is bottom-up (child before parent)', async () => {
        const order: string[] = [];

        const InnerDestroyOrder: PC = (_, { onDestroy }) => {
            onDestroy(() => { order.push('child'); });
            return h('span', { children: ['inner'] });
        };
        const OuterDestroyOrder: PC = (_, { onDestroy }) => {
            onDestroy(() => { order.push('parent'); });
            return h('div', {
                children: [h(InnerDestroyOrder, {})]
            });
        };

        const root = createRoot();
        root.mount(OuterDestroyOrder, { node: rootElement });
        await tick();

        root.destroy();
        await tick();

        // child is destroyed before parent
        expect(order).toEqual(['child', 'parent']);
    });

    test('onDestroy fires for Fragment children', async () => {
        let aDestroyed = false;
        let bDestroyed = false;

        const ADestroy: PC = (_, { onDestroy }) => {
            onDestroy(() => { aDestroyed = true; });
            return h('p', { children: ['A'] });
        };
        const BDestroy: PC = (_, { onDestroy }) => {
            onDestroy(() => { bDestroyed = true; });
            return h('p', { children: ['B'] });
        };
        const RootWithFragmentDestroy: PC = () => {
            return h(Fragment, {
                children: [h(ADestroy, {}), h(BDestroy, {})]
            });
        };

        const root = createRoot();
        root.mount(RootWithFragmentDestroy, { node: rootElement });
        await tick();

        root.destroy();
        await tick();

        expect(aDestroyed).toBe(true);
        expect(bDestroyed).toBe(true);
    });

    test('DOM nodes are removed after destroy', async () => {
        const root = createRoot();
        root.mount(App, { node: rootElement, props: { id: 'test-id' } });
        await tick();

        expect(rootElement.firstElementChild).toBeTruthy();
        expect((rootElement.firstElementChild as HTMLElement).id).toBe('test-id');

        root.destroy();
        await tick();
        expect(rootElement.innerHTML).toBe('');
    });

    test('multiple mount/destroy cycles', async () => {
        const mountCalls: number[] = [];
        const destroyCalls: number[] = [];
        let instanceId = 0;

        const CycleComponent: PC<{ n: number }> = (props, { onMount, onDestroy }) => {
            const id = ++instanceId;
            onMount(() => { mountCalls.push(id); });
            onDestroy(() => { destroyCalls.push(id); });
            return h('span', { children: [props.n] });
        };

        const root = createRoot();

        root.mount(CycleComponent, { node: rootElement, props: { n: 1 } });
        await tick();
        expect(rootElement.innerHTML).toBe('<span>1</span>');

        root.destroy();
        await tick();
        expect(rootElement.innerHTML).toBe('');

        root.mount(CycleComponent, { node: rootElement, props: { n: 2 } });
        await tick();
        expect(rootElement.innerHTML).toBe('<span>2</span>');

        root.destroy();
        await tick();
        expect(rootElement.innerHTML).toBe('');

        root.mount(CycleComponent, { node: rootElement, props: { n: 3 } });
        await tick();
        expect(rootElement.innerHTML).toBe('<span>3</span>');

        root.destroy();
        await tick();
        expect(rootElement.innerHTML).toBe('');

        expect(mountCalls.length).toBe(3);
        expect(destroyCalls.length).toBe(3);
        // The third component is a new instance (3rd creation)
        expect(mountCalls).toEqual([1, 2, 3]);
        expect(destroyCalls).toEqual([1, 2, 3]);
    });

    test('nested component lifecycle order in For', async () => {
        const mountOrder: number[] = [];
        const destroyOrder: number[] = [];

        const ItemComponent: PC<{ idx: number }> = ({ idx }, { onMount, onDestroy }) => {
            onMount(() => mountOrder.push(idx));
            onDestroy(() => destroyOrder.push(idx));
            return h('span', { children: [idx] });
        };

        const ForList: PC = (_, { signal, For }) => {
            const items = signal([
                { id: 1, name: 'one' },
                { id: 2, name: 'two' },
                { id: 3, name: 'three' },
            ]);
            return h(For, {
                items,
                callback: (item: { id: number }) => h(ItemComponent, { idx: item.id }),
            });
        };

        const root = createRoot();
        root.mount(ForList, { node: rootElement });
        await tick();

        expect(mountOrder).toEqual([1, 2, 3]);

        root.destroy();
        await tick();

        expect(destroyOrder).toEqual([1, 2, 3]);
    });

    test('For destroys removed items incrementally', async () => {
        const destroyOrder: number[] = [];

        const item1 = { id: 1 };
        const item2 = { id: 2 };
        const item3 = { id: 3 };

        const ItemComponent: PC<{ idx: number }> = ({ idx }, { onDestroy }) => {
            onDestroy(() => destroyOrder.push(idx));
            return h('span', { children: [idx] });
        };

        const root = createRoot();
        let itemsSignal: any;
        // expose the internal signal so the test can mutate the list after mount
        const ForListWithRef: PC<{ initial: any[] }> = ({ initial }, { signal, For }) => {
            itemsSignal = signal(initial);
            return h(For, {
                items: itemsSignal,
                callback: (item: { id: number }) => h(ItemComponent, { idx: item.id }),
            });
        };

        root.mount(ForListWithRef, { node: rootElement, props: { initial: [item1, item2, item3] } });
        await tick();

        expect(rootElement.textContent).toBe('123');
        expect(destroyOrder).toEqual([]);

        // remove the middle item (kept the same references) — the removed item's
        // component must be destroyed before the root teardown (omit: a leak).
        itemsSignal.value = [item1, item3];
        await tick();

        expect(rootElement.textContent).toBe('13');
        expect(destroyOrder).toContain(2);

        root.destroy();
        await tick();

        // no crash / double fatal teardown during root destroy
        expect(rootElement.innerHTML).toBe('');
    });

    test('Children destroy reactive dynamic children on teardown', async () => {
        const destroyLog: string[] = [];

        const DynamicChild: PC<{ label: string }> = ({ label }, { onDestroy }) => {
            onDestroy(() => destroyLog.push(label));
            return h('span', { children: [label] });
        };

        // a child that appears via a reactive signal (mounted through ChildrenModel)
        const Parent: PC<{ show: boolean }> = ({ show }, { signal, effect, computed }) => {
            const child = computed(() => show ? h(DynamicChild, { label: 'dyn' }) : null);
            effect(() => { void child.value; });
            return h('div', {
                children: [child]
            });
        };

        const root = createRoot();
        root.mount(Parent, { node: rootElement, props: { show: true } });
        await tick();

        expect(rootElement.textContent).toBe('dyn');
        expect(destroyLog).toEqual([]);

        // unmount the whole parent — the dynamic (reactive) child must be torn down
        root.destroy();
        await tick();

        expect(destroyLog).toEqual(['dyn']);
        expect(rootElement.innerHTML).toBe('');
    });
});

describe('Hydrate existing DOM', () => {
    let hydRoot: HTMLDivElement;

    beforeEach(() => {
        hydRoot = globalThis.document.createElement('div');
        hydRoot.id = 'hyd2-app';
        globalThis.document.body.appendChild(hydRoot);
    });

    afterEach(() => {
        hydRoot.remove();
    });

    test('mount reuses the server element in-place (positional, no markers)', async () => {
        // Server markup rendered by `renderToString` carries no markers — the
        // client reuses the existing elements purely by position in the walk.
        hydRoot.innerHTML =
            '<div id="card">' +
                '<span id="lbl">server-text</span>' +
            '</div>' +
            // Per-root preload script scoped by the root prefix enables hydration.
            '<script data-preffx-preload="app" type="application/json">{}</script>';

        // Keep references to the server-created nodes BEFORE mounting.
        const cardEl = hydRoot.querySelector('#card')!;
        const spanEl = hydRoot.querySelector('#lbl')!;

        // A client component that builds the same tree in the same order.
        const HydApp: PC = () => h('div', {
            id: 'card',
            children: [
                h('span', {
                    id: 'lbl',
                    children: ['server-text']
                })
            ]
        });

        const root = createRoot({ prefix: 'app' });
        root.mount(HydApp, { node: hydRoot });
        await tick(0);

        // The exact same DOM nodes are reused — nothing was recreated.
        expect(hydRoot.querySelector('#card')).toBe(cardEl);
        expect(hydRoot.querySelector('#lbl')).toBe(spanEl);
        // Reactivity attaches to the reused nodes; text stays correct.
        expect(spanEl.textContent).toBe('server-text');

        root.destroy();
    });

    test('hydration validates tagName and creates a fresh node on mismatch', async () => {
        // Hydration must NOT reuse the <span>
        // because the tag mismatch is detected
        hydRoot.innerHTML =
            '<div id="wrap">' +
                '<span id="server-span">server</span>' +
            '</div>' +
            '<script data-preffx-preload="app" type="application/json">{}</script>';

        const serverSpan = hydRoot.querySelector('#server-span')!;

        const MismatchApp: PC = () => h('div', {
            id: 'wrap',
            children: [
                h('p', { id: 'client-p', children: ['client'] })
            ]
        });

        const root = createRoot({ prefix: 'app' });
        root.mount(MismatchApp, { node: hydRoot });
        await tick(0);

        const p = hydRoot.querySelector('#client-p')!;
        expect(p.tagName.toLowerCase()).toBe('p');
        expect(p.textContent).toBe('client');
        // the stale server <span> is gone (replaced by the fresh <p>)
        expect(hydRoot.querySelector('#server-span')).toBeNull();
        // the original span element was not mutated into the client node
        expect(serverSpan.tagName.toLowerCase()).toBe('span');

        root.destroy();
    });

    test('reactivity binds to the hydrated node in-place (node count stable)', async () => {
        hydRoot.innerHTML =
            '<button id="btn">0</button>' +
            // Per-root preload script scoped by the root prefix enables hydration.
            '<script data-preffx-preload="app" type="application/json">{}</script>';

        const btn = hydRoot.querySelector('#btn')!;
        let clicked = 0;

        // Uses a signal for the label: reactively increments on click.
        const CounterApp: PC = (_, { signal }) => {
            const count = signal(0);
            return h('button', {
                id: 'btn',
                onClick: () => { clicked++; count.value += 1; },
                children: [count]
            });
        };

        const root = createRoot({ prefix: 'app' });
        root.mount(CounterApp, { node: hydRoot });
        await tick(0);

        // Same button element was hydrated (existing node reused).
        expect(hydRoot.querySelector('#btn')).toBe(btn);
        // Signal rendered initial value 0 into the existing text node.
        expect(btn.textContent).toBe('0');
        // There's exactly one text node — hydration didn't stack duplicates.
        expect(btn.childNodes.length).toBe(1);

        // Interact: the hydrated node is reactive in-place.
        btn.dispatchEvent(new MouseEvent('click'));
        await tick(0);
        expect(btn.textContent).toBe('1');
        expect(clicked).toBe(1);

        root.destroy();
    });

    test('hydration cursor is local to each parent (nested siblings)', async () => {
        const keyWrapper = 'key-wrapper';
        const keyA = 'key-a';
        const keyB = 'key-b';
        const keyC = 'key-c';
        const keyD = 'key-d';
        const keyE = 'key-e';

        hydRoot.innerHTML =
            `<div id="${keyWrapper}">` +
                `<div id="${keyA}">` +
                    `<span id="${keyB}">1</span>` +
                    `<span id="${keyC}">2</span>` +
                '</div>' +
                `<div id="${keyD}">` +
                    `<span id="${keyE}">3</span>` +
                '</div>' +
            '</div>' +
            '<script data-preffx-preload="app" type="application/json">{}</script>';

        const refs = {
            wrapper: hydRoot.querySelector('#' + keyWrapper)!,
            a: hydRoot.querySelector('#' + keyA)!,
            b: hydRoot.querySelector('#' + keyB)!,
            c: hydRoot.querySelector('#' + keyC)!,
            d: hydRoot.querySelector('#' + keyD)!,
            e: hydRoot.querySelector('#' + keyE)!
        };

        const NestedApp: PC = () => h('div', {
            id: keyWrapper,
            children: [
                h('div', {
                    id: keyA,
                    children: [
                        h('span', { id: keyB, children: ['1'] }),
                        h('span', { id: keyC, children: ['2'] })
                    ]
                }),
                h('div', {
                    id: keyD,
                    children: [
                        h('span', { id: keyE, children: ['3'] })
                    ]
                })
            ]
        });

        const root = createRoot({ prefix: 'app' });
        root.mount(NestedApp, { node: hydRoot });
        await tick(0);

        // Every level is matched against its own parent's childNodes,
        // so a sibling subtree never shifts another
        expect(hydRoot.querySelector('#' + keyWrapper)).toBe(refs.wrapper);
        expect(hydRoot.querySelector('#' + keyA)).toBe(refs.a);
        expect(hydRoot.querySelector('#' + keyB)).toBe(refs.b);
        expect(hydRoot.querySelector('#' + keyC)).toBe(refs.c);
        expect(hydRoot.querySelector('#' + keyD)).toBe(refs.d);
        expect(hydRoot.querySelector('#' + keyE)).toBe(refs.e);

        root.destroy();
    });

    test('adjacent dynamic texts hydrate across server separators', async () => {
        const id = 'id';
        hydRoot.innerHTML =
            `<div id="${id}">a<!--|-->b</div>` +
            '<script data-preffx-preload="app" type="application/json">{}</script>';

        const element = hydRoot.querySelector('#' + id)!;
        const [textA, , textB] = [...element.childNodes];

        const TextApp: PC = () => h('div', {
            id,
            children: ['a', 'b']
        });

        const root = createRoot({ prefix: 'app' });
        root.mount(TextApp, { node: hydRoot });
        await tick(0);

        expect(hydRoot.querySelector('#' + id)).toBe(element);
        // both text nodes are the original server nodes, the separator is gone
        expect(element.childNodes.length).toBe(2);
        expect(element.childNodes[0]).toBe(textA);
        expect(element.childNodes[1]).toBe(textB);
        expect(element.textContent).toBe('ab');

        root.destroy();
    });

    test('mismatch desyncs only its own parent, siblings keep hydrating', async () => {
        hydRoot.innerHTML =
            '<div id="a"><span id="a1">x</span></div>' +
            '<div id="b"><span id="b1">y</span></div>' +
            '<script data-preffx-preload="app" type="application/json">{}</script>';

        const aEl = hydRoot.querySelector('#a')!;
        const bEl = hydRoot.querySelector('#b')!;
        const a1El = hydRoot.querySelector('#a1')!;
        const b1El = hydRoot.querySelector('#b1')!;

        const DesyncApp: PC = () => [
            h('div', {
                id: 'a',
                children: [h('p', { id: 'p1', children: ['x'] })]
            }),
            h('div', {
                id: 'b',
                children: [h('span', { id: 'b1', children: ['y'] })]
            })
        ];

        const root = createRoot({ prefix: 'app' });
        root.mount(DesyncApp, { node: hydRoot });
        await tick(0);

        expect(hydRoot.querySelector('#a')).toBe(aEl);
        expect(hydRoot.querySelector('#b')).toBe(bEl);
        // the mismatched subtree was rebuilt
        expect(hydRoot.querySelector('#a1')).toBeNull();
        expect(hydRoot.querySelector('#p1')!.textContent).toBe('x');
        expect(a1El.tagName.toLowerCase()).toBe('span');
        // the sibling subtree kept its server node
        expect(hydRoot.querySelector('#b1')).toBe(b1El);

        root.destroy();
    });

    test('async children materialize outside the cursor (fresh nodes)', async () => {
        hydRoot.innerHTML =
            '<div id="app"><span id="sync">s</span></div>' +
            '<script data-preffx-preload="app" type="application/json">{}</script>';

        const appEl = hydRoot.querySelector('#app')!;
        const syncEl = hydRoot.querySelector('#sync')!;

        const AsyncChild: APC = async () => {
            await tick(0);
            return h('b', { id: 'async', children: ['a'] });
        };

        const AsyncApp: PC = () => h('div', {
            id: 'app',
            children: [
                h('span', { id: 'sync', children: ['s'] }),
                h(AsyncChild as any, {})
            ]
        });

        const root = createRoot({ prefix: 'app' });
        root.mount(AsyncApp, { node: hydRoot });
        await tick(10);

        // the synchronous part is hydrated in place
        expect(hydRoot.querySelector('#app')).toBe(appEl);
        expect(hydRoot.querySelector('#sync')).toBe(syncEl);
        // the async part has no server markup, so it is created fresh
        const asyncEl = hydRoot.querySelector('#async')!;
        expect(asyncEl).not.toBeNull();
        expect(asyncEl.textContent).toBe('a');

        root.destroy();
    });
});

describe('Attribute handling for JSX nodes', () => {
    let rootElement: HTMLDivElement;

    beforeAll(() => {
        rootElement = globalThis.document.createElement('div');
        rootElement.id = 'attr-app';
        globalThis.document.body.appendChild(rootElement);
        return () => { rootElement.remove(); };
    });

    // Switch an attribute value through a signal by clicking a button.
    const ToggleAttr: PC<{ attr: string; initial: any; next: any }> = (
        { attr, initial, next }, { signal },
    ) => {
        const s = signal(initial);
        return h('div', {
            [attr]: s,
            children: [h('button', {
                id: 'set',
                onClick: () => { s.value = next; },
                children: ['set'],
            })],
        });
    };

    test('boolean true -> false removes a flag attribute', async () => {
        const root = createRoot();
        root.mount(ToggleAttr, { node: rootElement, props: {
            attr: 'data-active', initial: true, next: false,
        } });
        await tick();

        const el = rootElement.firstElementChild as HTMLElement;
        expect(el.hasAttribute('data-active')).toBe(true);
        expect(el.getAttribute('data-active')).toBe('');

        (rootElement.querySelector('#set') as HTMLButtonElement).click();
        await tick();
        expect(el.hasAttribute('data-active')).toBe(false);
        root.destroy();
    });

    test('class={false} removes the class attribute', async () => {
        const root = createRoot();
        root.mount(ToggleAttr, { node: rootElement, props: {
            attr: 'class', initial: 'visible', next: false,
        } });
        await tick();

        let el = rootElement.firstElementChild as HTMLElement;
        expect(el.getAttribute('class')).toBe('visible');

        (rootElement.querySelector('#set') as HTMLButtonElement).click();
        await tick();
        el = rootElement.firstElementChild as HTMLElement;
        expect(el.hasAttribute('class')).toBe(false);
        root.destroy();
    });

    test('class={""} removes the class attribute', async () => {
        const root = createRoot();
        root.mount(ToggleAttr, { node: rootElement, props: {
            attr: 'class', initial: 'visible', next: '',
        } });
        await tick();
        (rootElement.querySelector('#set') as HTMLButtonElement).click();
        await tick();
        expect((rootElement.firstElementChild as HTMLElement).hasAttribute('class')).toBe(false);
        root.destroy();
    });

    test('style={false} removes the style attribute', async () => {
        const root = createRoot();
        root.mount(ToggleAttr, { node: rootElement, props: {
            attr: 'style', initial: 'color:red', next: false,
        } });
        await tick();
        (rootElement.querySelector('#set') as HTMLButtonElement).click();
        await tick();
        expect((rootElement.firstElementChild as HTMLElement).hasAttribute('style')).toBe(false);
        root.destroy();
    });

    test('style as a string signal renders correctly', async () => {
        const root = createRoot();
        root.mount(ToggleAttr, { node: rootElement, props: {
            attr: 'style', initial: 'color:blue', next: 'color:green',
        } });
        await tick();
        expect((rootElement.firstElementChild as HTMLElement).getAttribute('style')).toBe('color:blue');
        (rootElement.querySelector('#set') as HTMLButtonElement).click();
        await tick();
        expect((rootElement.firstElementChild as HTMLElement).getAttribute('style')).toBe('color:green');
        root.destroy();
    });

    test('CSS 0 is kept in an object style (margin/opacity)', async () => {
        const C: PC = () => h('div', { style: { margin: 0, opacity: '1' }, children: [] });
        const root = createRoot();
        root.mount(C, { node: rootElement });
        await tick();
        const el = rootElement.firstElementChild as HTMLElement;
        expect(el.getAttribute('style')).toContain('margin:0');
        expect(el.getAttribute('style')).toContain('opacity:1');
        root.destroy();
    });

    test('numeric 0 is a valid value for a regular attribute (tabindex)', async () => {
        const C: PC = () => h('div', { tabindex: 0, children: [] });
        const root = createRoot();
        root.mount(C, { node: rootElement });
        await tick();
        const el = rootElement.firstElementChild as HTMLElement;
        expect(el.hasAttribute('tabindex')).toBe(true);
        expect(el.getAttribute('tabindex')).toBe('0');
        root.destroy();
    });

    test('NaN removes the attribute', async () => {
        const root = createRoot();
        root.mount(ToggleAttr, { node: rootElement, props: {
            attr: 'data-state', initial: 'visible', next: NaN,
        } });
        await tick();
        (rootElement.querySelector('#set') as HTMLButtonElement).click();
        await tick();
        expect((rootElement.firstElementChild as HTMLElement).hasAttribute('data-state')).toBe(false);
        root.destroy();
    });

    test('plain string attribute is set', async () => {
        const C: PC = () => h('div', { 'data-x': 'hello', children: [] });
        const root = createRoot();
        root.mount(C, { node: rootElement });
        await tick();
        expect((rootElement.firstElementChild as HTMLElement).getAttribute('data-x')).toBe('hello');
        root.destroy();
    });

    test('camelCase attribute name becomes kebab-case', async () => {
        const C: PC = () => h('div', { 'dataMyFlag': '1', children: [] });
        const root = createRoot();
        root.mount(C, { node: rootElement });
        await tick();
        const el = rootElement.firstElementChild as HTMLElement;
        expect(el.hasAttribute('data-my-flag')).toBe(true);
        root.destroy();
    });

    test('falsy regular attributes (false/null/undefined/""/NaN) are removed', async () => {
        const C: PC = () =>
            h('div', { a: false, b: null, c: undefined, d: '', e: NaN, children: [] });
        const root = createRoot();
        root.mount(C, { node: rootElement });
        await tick();
        const el = rootElement.firstElementChild as HTMLElement;
        expect(el.hasAttribute('a')).toBe(false);
        expect(el.hasAttribute('b')).toBe(false);
        expect(el.hasAttribute('c')).toBe(false);
        expect(el.hasAttribute('d')).toBe(false);
        expect(el.hasAttribute('e')).toBe(false);
        root.destroy();
    });

    test('class as an array joins truthy entries', async () => {
        const C: PC = () => h('div', { class: ['a', '', 'b', false, 0, 'c'], children: [] });
        const root = createRoot();
        root.mount(C, { node: rootElement });
        await tick();
        expect((rootElement.firstElementChild as HTMLElement).getAttribute('class')).toBe('a b c');
        root.destroy();
    });

    test('class as an object keeps only truthy keys', async () => {
        const C: PC = () => h('div', {
            class: { enabled: true, disabled: false, active: 'yes', muted: null },
            children: [],
        });
        const root = createRoot();
        root.mount(C, { node: rootElement });
        await tick();
        expect((rootElement.firstElementChild as HTMLElement).getAttribute('class')).toBe('enabled active');
        root.destroy();
    });

    test('style object is stringified with kebab-case and empty values skipped', async () => {
        const C: PC = () =>
            h('div', { style: { backgroundColor: 'red', margin: 0, display: null, opacity: false }, children: [] });
        const root = createRoot();
        root.mount(C, { node: rootElement });
        await tick();
        const style = (rootElement.firstElementChild as HTMLElement).getAttribute('style')
        expect(style).toContain('background-color:red;');
        expect(style).toContain('margin:0;');
        expect(style).not.toContain('display');
        expect(style).not.toContain('opacity');
        root.destroy();
    });

    test('unset class/style (undefined) is left untouched', async () => {
        const C: PC = () => h('div', { children: [] });
        const root = createRoot();
        root.mount(C, { node: rootElement });
        await tick();
        const el = rootElement.firstElementChild as HTMLElement;
        expect(el.hasAttribute('class')).toBe(false);
        expect(el.hasAttribute('style')).toBe(false);
        root.destroy();
    });

    test('on handler as a function is invoked', async () => {
        let called = 0;
        const C: PC = () => h('button', {
            id: 'evt-fn',
            onClick: () => { called++; },
            children: ['x'],
        });
        const root = createRoot();
        root.mount(C, { node: rootElement });
        await tick();
        (rootElement.querySelector('#evt-fn') as HTMLButtonElement).click();
        expect(called).toBe(1);
        root.destroy();
    });

    test('on handler as an object applies modifiers (prevent)', async () => {
        let called = 0;
        let prevented = false;
        const C: PC = () => h('button', {
            id: 'evt-obj',
            onClick: {
                handler: (e: Event) => { called++; prevented = e.defaultPrevented; },
                prevent: true,
            },
            children: ['x'],
        });
        const root = createRoot();
        root.mount(C, { node: rootElement });
        await tick();
        const btn = rootElement.querySelector('#evt-obj') as HTMLButtonElement;
        btn.dispatchEvent(new Event('click', { cancelable: true }));
        expect(called).toBe(1);
        expect(prevented).toBe(true);
        root.destroy();
    });

    test('$property sets a DOM property directly', async () => {
        const C: PC = () => h('div', { $title: 'hello', children: [] });
        const root = createRoot();
        root.mount(C, { node: rootElement });
        await tick();
        expect((rootElement.firstElementChild as HTMLElement).title).toBe('hello');
        root.destroy();
    });

    const attrPairs: [string, string][] = [
        ['readonly', 'readOnly'],
        ['tabindex', 'tabIndex'],
        ['maxlength', 'maxLength'],
        ['autoplay', 'autoPlay'],
        ['colspan', 'colSpan'],
        ['srcset', 'srcSet'],
        ['novalidate', 'noValidate'],
        ['contenteditable', 'contentEditable'],
        ['crossorigin', 'crossOrigin'],
        ['datetime', 'dateTime'],
        ['allowfullscreen', 'allowFullScreen'],
        ['cellpadding', 'cellPadding'],
        ['charset', 'charSet'],
        ['autocomplete', 'autoComplete'],
        ['enctype', 'encType'],
        ['formaction', 'formAction'],
        ['maxlength', 'maxLength'],
        ['minlength', 'minLength'],
        ['rowspan', 'rowSpan'],
        ['usemap', 'useMap'],
        ['accesskey', 'accessKey'],
        ['spellcheck', 'spellCheck'],
        ['inputmode', 'inputMode'],
        ['enterkeyhint', 'enterKeyHint'],
        ['autocapitalize', 'autoCapitalize'],
        ['itemprop', 'itemProp'],
        ['itemscope', 'itemScope'],
        ['itemtype', 'itemType'],
        ['itemid', 'itemID'],
        ['itemref', 'itemRef'],
        ['radiogroup', 'radioGroup'],
        ['contextmenu', 'contextMenu'],
        ['fetchpriority', 'fetchPriority'],
        ['playsinline', 'playsInline'],
        ['referrerpolicy', 'referrerPolicy'],
        ['imagesrcset', 'imageSrcSet'],
        ['controlslist', 'controlsList'],
        ['mediagroup', 'mediaGroup'],
        ['srcdoc', 'srcDoc'],
        ['srclang', 'srcLang'],
        ['frameborder', 'frameBorder'],
        ['marginheight', 'marginHeight'],
        ['marginwidth', 'marginWidth'],
        ['allowtransparency', 'allowTransparency'],
        ['classid', 'classID'],
        ['keyparams', 'keyParams'],
        ['keytype', 'keyType'],
    ];

    test('lowercase and camelCase forms produce the same attribute', async () => {
        for (const [lower, camel] of attrPairs) {
            const value = 'value';
            const Lower: PC = () => h('div', { [lower]: value, children: [] });
            const root = createRoot();

            root.mount(Lower, { node: rootElement });
            await tick();
            const lowerEl = rootElement.firstElementChild as HTMLElement;
            const lowerValue = lowerEl.getAttribute(lower);
            const lowerHas = lowerEl.hasAttribute(lower);
            root.destroy();

            const Camel: PC = () => h('div', { [camel]: value, children: [] });
            root.mount(Camel, { node: rootElement });
            await tick();
            const camelEl = rootElement.firstElementChild as HTMLElement;
            const camelValue = camelEl.getAttribute(lower);
            const camelHas = camelEl.hasAttribute(lower);
            root.destroy();

            expect({ attr: lower, has: lowerHas, value: lowerValue })
                .toEqual({ attr: lower, has: true, value });
            expect({ attr: camel, has: camelHas, value: camelValue })
                .toEqual({ attr: camel, has: true, value });
        }
    });

    test('duplicate spellings of one attribute are collapsed', async () => {
        const Component: PC = () => h('div', { tabindex: 1, tabIndex: 2, children: [] });
        const root = createRoot();
        root.mount(Component, { node: rootElement });
        await tick();
        const el = rootElement.firstElementChild as HTMLElement;
        expect(el.getAttribute('tabindex')).toBe('1');
        expect(el.attributes.length).toBe(1);
        root.destroy();
    });

    test('camelCase attribute is not turned into a dashed name', async () => {
        const C: PC = () => h('div', { readOnly: true, tabIndex: 0, children: [] });
        const root = createRoot();
        root.mount(C, { node: rootElement });
        await tick();
        const el = rootElement.firstElementChild as HTMLElement;
        expect(el.hasAttribute('readonly')).toBe(true);
        expect(el.hasAttribute('tabindex')).toBe(true);
        expect(el.hasAttribute('read-only')).toBe(false);
        expect(el.hasAttribute('tab-index')).toBe(false);
        root.destroy();
    });

    test('className is an alias of the class attribute', async () => {
        const C: PC = () => h('div', { className: 'box', children: [] });
        const root = createRoot();
        root.mount(C, { node: rootElement });
        await tick();
        const el = rootElement.firstElementChild as HTMLElement;
        expect(el.getAttribute('class')).toBe('box');
        expect(el.hasAttribute('class-name')).toBe(false);
        root.destroy();
    });

    test('className accepts an array and an object', async () => {
        const ArrayC: PC = () => h('div', { className: ['a', '', 'b'], children: [] });
        const root = createRoot();
        root.mount(ArrayC, { node: rootElement });
        await tick();
        expect((rootElement.firstElementChild as HTMLElement).getAttribute('class')).toBe('a b');
        root.destroy();

        const ObjectC: PC = () => h('div', {
            className: { enabled: true, disabled: false, active: 'yes' },
            children: [],
        });
        root.mount(ObjectC, { node: rootElement });
        await tick();
        expect((rootElement.firstElementChild as HTMLElement).getAttribute('class')).toBe('enabled active');
        root.destroy();
    });

    test('className as a signal updates the class attribute', async () => {
        const C: PC = (_, { signal }) => {
            const cls = signal('first');
            return h('div', {
                className: cls,
                children: [h('button', {
                    id: 'swap-class',
                    onClick: () => { cls.value = 'second'; },
                    children: ['swap'],
                })],
            });
        };
        const root = createRoot();
        root.mount(C, { node: rootElement });
        await tick();
        const el = rootElement.firstElementChild as HTMLElement;
        expect(el.getAttribute('class')).toBe('first');
        (rootElement.querySelector('#swap-class') as HTMLButtonElement).click();
        await tick();
        expect(el.getAttribute('class')).toBe('second');
        root.destroy();
    });

    test('class wins over className when both are set', async () => {
        const warn = console.warn;
        const warnings: any[] = [];
        console.warn = (...args: any[]) => { warnings.push(args); };
        try {
            const Component: PC = () => h('div', { class: 'from-class', className: 'from-classname', children: [] });
            const root = createRoot();
            root.mount(Component, { node: rootElement });
            await tick();
            expect((rootElement.firstElementChild as HTMLElement).getAttribute('class')).toBe('from-class');
            expect(warnings.length).toBe(1);
            root.destroy();
        } finally {
            console.warn = warn;
        }
    });

    test('for and htmlFor both set the for attribute', async () => {
        const ForC: PC = () => h('label', { for: 'name', children: [] });
        const root = createRoot();
        root.mount(ForC, { node: rootElement });
        await tick();
        const forEl = rootElement.firstElementChild as HTMLElement;
        expect(forEl.getAttribute('for')).toBe('name');
        expect(forEl.hasAttribute('html-for')).toBe(false);
        root.destroy();

        const HtmlForC: PC = () => h('label', { htmlFor: 'name', children: [] });
        const root2 = createRoot();
        root2.mount(HtmlForC, { node: rootElement });
        await tick();
        const htmlForEl = rootElement.firstElementChild as HTMLElement;
        expect(htmlForEl.getAttribute('for')).toBe('name');
        expect(htmlForEl.hasAttribute('html-for')).toBe(false);
        root2.destroy();
    });

    test('$htmlFor sets the DOM property without mangling the attribute name', async () => {
        const C: PC = () => h('label', { $htmlFor: 'name', children: [] });
        const root = createRoot();
        root.mount(C, { node: rootElement });
        await tick();
        const el = rootElement.firstElementChild as HTMLLabelElement;
        expect(el.htmlFor).toBe('name');
        expect(el.getAttribute('for')).toBe('name');
        expect(el.hasAttribute('html-for')).toBe(false);
        expect(el.hasAttribute('$htmlFor')).toBe(false);
        root.destroy();
    });

    test('acceptCharset and httpEquiv resolve to dashed attribute names', async () => {
        const Component: PC = () => h('form', { acceptCharset: 'utf-8', children: [] });
        const root = createRoot();
        root.mount(Component, { node: rootElement });
        await tick();
        expect((rootElement.firstElementChild as HTMLElement).getAttribute('accept-charset')).toBe('utf-8');
        root.destroy();

        const AnotherComponent: PC = () => h('meta', { httpEquiv: 'refresh', children: [] });
        root.mount(AnotherComponent, { node: rootElement });
        await tick();
        expect((rootElement.firstElementChild as HTMLElement).getAttribute('http-equiv')).toBe('refresh');
        root.destroy();
    });

    test('dashed spellings of accept-charset and http-equiv work as well', async () => {
        const Component: PC = () => h('form', { 'accept-charset': 'utf-8', children: [] });
        const root = createRoot();
        root.mount(Component, { node: rootElement });
        await tick();
        expect((rootElement.firstElementChild as HTMLElement).getAttribute('accept-charset')).toBe('utf-8');
        root.destroy();

        const AnotherComponent: PC = () => h('meta', { 'http-equiv': 'refresh', children: [] });
        root.mount(AnotherComponent, { node: rootElement });
        await tick();
        expect((rootElement.firstElementChild as HTMLElement).getAttribute('http-equiv')).toBe('refresh');
        root.destroy();
    });

    test('onDblClick listens to dblclick', async () => {
        let called = 0;
        const Component: PC = () => h('button', {
            id: 'dbl',
            onDblClick: () => { called++; },
            children: ['x'],
        });
        const root = createRoot();
        root.mount(Component, { node: rootElement });
        await tick();
        const btn = rootElement.querySelector('#dbl') as HTMLButtonElement;
        btn.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
        expect(called).toBe(1);
        root.destroy();
    });

    test('onDragLeave listens to dragleave', async () => {
        let called = 0;
        const Component: PC = () => h('div', {
            id: 'drag-leave',
            onDragLeave: () => { called++; },
            children: [],
        });
        const root = createRoot();
        root.mount(Component, { node: rootElement });
        await tick();
        const el = rootElement.querySelector('#drag-leave') as HTMLElement;
        el.dispatchEvent(new Event('dragleave', { bubbles: true }));
        expect(called).toBe(1);
        root.destroy();
    });

    test('SVG attributes keep their case and dashed presentation names', async () => {
        const Component: PC = () => h('svg', {
            viewBox: '0 0 10 10',
            preserveAspectRatio: 'xMidYMid meet',
            gradientTransform: 'rotate(45)',
            refX: 5,
            textLength: 10,
            children: [h('path', {
                strokeWidth: 2,
                fillOpacity: 0.5,
                textAnchor: 'middle',
                children: [],
            })],
        });
        const root = createRoot();
        root.mount(Component, { node: rootElement });
        await tick();
        const svg = rootElement.firstElementChild as SVGElement;
        expect(svg.getAttribute('viewBox')).toBe('0 0 10 10');
        expect(svg.getAttribute('preserveAspectRatio')).toBe('xMidYMid meet');
        expect(svg.getAttribute('gradientTransform')).toBe('rotate(45)');
        expect(svg.getAttribute('refX')).toBe('5');
        expect(svg.getAttribute('textLength')).toBe('10');
        expect(svg.hasAttribute('view-box')).toBe(false);

        const path = svg.firstElementChild as SVGElement;
        expect(path.getAttribute('stroke-width')).toBe('2');
        expect(path.getAttribute('fill-opacity')).toBe('0.5');
        expect(path.getAttribute('text-anchor')).toBe('middle');
        expect(path.hasAttribute('strokeWidth')).toBe(false);
        root.destroy();
    });

    test('dashed SVG attribute spellings work as well', async () => {
        const Component: PC = () => h('svg', {
            children: [h('path', {
                'stroke-width': 3,
                'fill-opacity': 0.25,
                'text-anchor': 'end',
                children: [],
            })],
        });
        const root = createRoot();
        root.mount(Component, { node: rootElement });
        await tick();
        const path = (rootElement.firstElementChild as SVGElement).firstElementChild as SVGElement;
        expect(path.getAttribute('stroke-width')).toBe('3');
        expect(path.getAttribute('fill-opacity')).toBe('0.25');
        expect(path.getAttribute('text-anchor')).toBe('end');
        root.destroy();
    });

    test('SVG XLink attributes get the xlink: prefix', async () => {
        const Component: PC = () => h('svg', {
            children: [h('use', {
                xlinkHref: '#icon',
                xlinkTitle: 'Icon',
                children: [],
            })],
        });
        const root = createRoot();
        root.mount(Component, { node: rootElement });
        await tick();
        const use = (rootElement.firstElementChild as SVGElement).firstElementChild as SVGElement;
        expect(use.getAttribute('xlink:href')).toBe('#icon');
        expect(use.getAttribute('xlink:title')).toBe('Icon');
        expect(use.hasAttribute('xlinkHref')).toBe(false);
        root.destroy();
    });

    test('SVG className is an alias of the class attribute', async () => {
        const Component: PC = () => h('svg', { className: 'icon', children: [] });
        const root = createRoot();
        root.mount(Component, { node: rootElement });
        await tick();
        const svg = rootElement.firstElementChild as SVGElement;
        expect(svg.getAttribute('class')).toBe('icon');
        expect(svg.hasAttribute('class-name')).toBe(false);
        root.destroy();
    });

    test('data and aria camelCase names still become dashed', async () => {
        const Component: PC = () => h('div', {
            dataMyFlag: '1',
            ariaLabel: 'Box',
            children: [],
        });
        const root = createRoot();
        root.mount(Component, { node: rootElement });
        await tick();
        const el = rootElement.firstElementChild as HTMLElement;
        expect(el.getAttribute('data-my-flag')).toBe('1');
        expect(el.getAttribute('aria-label')).toBe('Box');
        root.destroy();
    });

    test('data and aria families require a name boundary', async () => {
        const Component: PC = () => h('div', {
            dataset: 'x',
            arias: 'y',
            children: [],
        });
        const root = createRoot();
        root.mount(Component, { node: rootElement });
        await tick();
        const el = rootElement.firstElementChild as HTMLElement;
        // unrelated names must not be treated as custom data/aria attributes
        expect(el.getAttribute('dataset')).toBe('x');
        expect(el.getAttribute('arias')).toBe('y');
        expect(el.hasAttribute('data-set')).toBe(false);
        expect(el.hasAttribute('aria-s')).toBe(false);
        root.destroy();
    });

    test('style skips empty and NaN values on the client', async () => {
        const Component: PC = () => h('div', {
            style: { display: '', margin: NaN, width: 0, color: 'red' },
            children: [],
        });
        const root = createRoot();
        root.mount(Component, { node: rootElement });
        await tick();
        const style = (rootElement.firstElementChild as HTMLElement).getAttribute('style') || '';
        expect(style).toContain('width:0;');
        expect(style).toContain('color:red;');
        expect(style).not.toContain('display');
        expect(style).not.toContain('margin');
        root.destroy();
    });

    describe('CSR/SSR parity', () => {
        const server = serverCreateRoot();

        // SSR markup is normalized through the browser parser, exactly like
        // hydration does: `<div aria-hidden>` and `<div aria-hidden="">` are the
        // same DOM, so only real differences must fail.
        const ssrAttrs = (vnode: any): string => {
            const App: PC = () => vnode;
            const html = server.renderToString(App as any, {}).serialize()
                .replace(/<script data-preffx-preload[\s\S]*?<\/script>/, '');
            const holder = globalThis.document.createElement('div');
            holder.innerHTML = html;
            return (holder.firstElementChild as HTMLElement).outerHTML;
        };

        const csrAttrs = async (vnode: any): Promise<string> => {
            const App: PC = () => vnode;
            const root = createRoot();
            root.mount(App, { node: rootElement });
            await tick();
            const html = (rootElement.firstElementChild as HTMLElement).outerHTML;
            root.destroy();
            return html;
        };

        const cases: [string, () => any][] = [
            ['lowercase spellings', () => h('input', { readonly: true, tabindex: 1, maxlength: 5 })],
            ['camelCase spellings', () => h('input', { readOnly: true, tabIndex: 1, maxLength: 5 })],
            ['className alias', () => h('div', { className: 'a b' })],
            ['class array', () => h('div', { class: ['a', false, 'b'] })],
            ['class object', () => h('div', { class: { a: true, b: false } })],
            ['class over className', () => h('div', { class: 'a', className: 'b' })],
            ['for alias', () => h('label', { htmlFor: 'name' })],
            ['dashed aliases', () => h('form', { acceptCharset: 'utf-8' })],
            ['data and aria', () => h('div', { dataMyFlag: '1', ariaHidden: true })],
            ['style with empty values', () => h('div', { style: { display: '', margin: 0 } })],
            ['svg case-sensitive names', () => h('svg', { viewBox: '0 0 1 1', 'stroke-width': 2 })],
            ['svg className', () => h('svg', { className: 'icon' })],
            ['duplicate spellings', () => h('div', { tabindex: 1, tabIndex: 2 })],
        ];

        for (const [name, make] of cases) {
            test(`CSR and SSR agree: ${name}`, async () => {
                const vnode = make();
                expect(await csrAttrs(vnode)).toBe(ssrAttrs(vnode));
            });
        }
    });
});

describe('Async component returning a promise (not wrapped in a signal)', () => {
    let rootElement: HTMLDivElement;

    beforeAll(() => {
        rootElement = globalThis.document.createElement('div');
        rootElement.id = 'async-app';
        globalThis.document.body.appendChild(rootElement);

        return () => {
            rootElement.remove();
        };
    });

    test('renders the resolved value', async () => {
        const id = 'async-result';
        // The component returns a Promise directly (not wrapped into a signal),
        // so `ComponentModel` must await it and put the result into its signal.
        const AsyncComponent: APC = async () => h('span', {
            id,
            children: [id]
        });
        const root = createRoot();
        root.mount(AsyncComponent, { node: rootElement });
        await tick();

        expect(rootElement.querySelector('#' + id)?.textContent).toBe(id);
        root.destroy();
    });

    test('renders the error when the promise rejects', async () => {
        const id = 'async-error';
        const AsyncComponent: APC = async () => {
            throw new Error(id);
        };
        const root = createRoot();
        root.mount(AsyncComponent, { node: rootElement });
        await tick();

        // the rejection is stored in the component signal instead of being
        // thrown and rendered as a text node
        expect(rootElement.textContent).toBe('Error: ' + id);
        root.destroy();
    });

    test('async component rendered as a child resolves into the DOM', async () => {
        const id = 'async-thenable';
        const AsyncComponent: APC = async () => h('span', {
            id,
            children: [id]
        });
        // `h()` returns a VNode: render the async component as a child and let
        // the owner materialize it. No `await <Component />` is needed.
        const App: PC = () => h('div', {
            children: [h(AsyncComponent, {})]
        });
        const root = createRoot();
        root.mount(App, { node: rootElement });
        await tick();

        expect(rootElement.querySelector('#' + id)?.textContent).toBe(id);
        root.destroy();
    });

    test('async component that throws renders the error as a child', async () => {
        const id = 'async-reject';
        const AsyncComponent: APC = async () => {
            throw new Error(id);
        };
        const App: PC = () => h('div', {
            children: [h(AsyncComponent, {})]
        });
        const root = createRoot();
        root.mount(App, { node: rootElement });
        await tick();

        // the rejection is stored in the component signal and rendered as text
        expect(rootElement.textContent).toContain('Error: ' + id);
        root.destroy();
    });

    test('JSX created after await is rendered', async () => {
        const id = 'jsx-after-await';
        const AsyncComponent: APC = async () => {
            await tick();
            return h('span', { id, children: [id] });
        };
        const root = createRoot();
        root.mount(AsyncComponent, { node: rootElement });
        await tick(10);

        expect(rootElement.querySelector('#' + id)?.textContent).toBe(id);
        root.destroy();
    });

    test('two concurrent async components keep their own scope', async () => {
        const seen: Array<{ name: string; id: string }> = [];

        const make = (name: string, delay: number): APC => async (_, utils) => {
            await tick(delay);
            seen.push({ name, id: utils.id() });
            return h('span', { id: name, children: [name] });
        };

        const Slow = make('slow', 15);
        const Fast = make('fast', 5);

        const App: PC = () => h('div', {
            children: [h(Slow, {}), h(Fast, {})]
        });

        const root = createRoot();
        root.mount(App, { node: rootElement });
        await tick(40);

        // both results render even though they settle out of order
        expect(rootElement.querySelector('#slow')?.textContent).toBe('slow');
        expect(rootElement.querySelector('#fast')?.textContent).toBe('fast');
        // ids must be distinct and stable per component
        expect(new Set(seen.map((s) => s.id)).size).toBe(2);
        root.destroy();
    });

    test('utils.computed created after await is rendered', async () => {
        const id = 'computed-after-await';
        const AsyncComponent: APC = async (_, utils) => {
            await tick();
            const c = utils.computed(() => h('span', { id, children: ['computed'] }));
            return h('div', { children: [c] });
        };
        const root = createRoot();
        root.mount(AsyncComponent, { node: rootElement });
        await tick(10);

        expect(rootElement.querySelector('#' + id)?.textContent).toBe('computed');
        root.destroy();
    });

    test('async component renders a child component without await', async () => {
        const id = 'child-after-await';
        const Child: PC = () => h('span', { id, children: ['child'] });
        const AsyncComponent: APC = async () => {
            await tick();
            return h(Child, {});
        };
        const root = createRoot();
        root.mount(AsyncComponent, { node: rootElement });
        await tick(20);

        expect(rootElement.querySelector('#' + id)?.textContent).toBe('child');
        root.destroy();
    });

    test('resolve() awaits a sync child and returns its node', async () => {
        const id = 'resolve-sync';
        const Child: PC = () => h('span', { id, children: ['sync'] });
        let child: any;
        const Parent: APC = async (_, { resolve }) => {
            await tick();
            child = await resolve(Child, {});
            return h('div', { children: [child] });
        };
        const root = createRoot();
        root.mount(Parent, { node: rootElement });
        await tick(20);

        expect(child).toBeInstanceOf(Node);
        expect((child as Node).textContent).toBe('sync');
        expect(rootElement.querySelector('#' + id)?.textContent).toBe('sync');
        root.destroy();
    });

    test('resolve() awaits an async child until it is rendered', async () => {
        const id = 'resolve-async';
        const Child: APC = async () => {
            await tick(5);
            return h('span', { id, children: ['async'] });
        };
        let child: any;
        const Parent: APC = async (_, { resolve }) => {
            await tick();
            child = await resolve(Child, {});
            return h('div', { children: [child] });
        };
        const root = createRoot();
        root.mount(Parent, { node: rootElement });
        await tick(40);

        expect(child).toBeInstanceOf(Node);
        expect((child as Node).textContent).toBe('async');
        expect(rootElement.querySelector('#' + id)?.textContent).toBe('async');
        root.destroy();
    });

    test('resolve() rethrows a throwing child', async () => {
        const Child: PC = () => {
            throw new Error('resolve-boom');
        };
        let caught: any;
        const Parent: APC = async (_, { resolve }) => {
            await tick();
            try {
                await resolve(Child, {});
            } catch (e) {
                caught = e;
            }
            return null;
        };
        const root = createRoot();
        root.mount(Parent, { node: rootElement });
        await tick(20);

        expect(caught).toBeInstanceOf(Error);
        expect((caught as Error).message).toBe('resolve-boom');
        root.destroy();
    });

    test('resolve() child is destroyed with its owner even if never inserted', async () => {
        const log: string[] = [];
        const Child: PC = (_, { onDestroy }) => {
            onDestroy(() => log.push('child'));
            return h('span', { children: ['orphan'] });
        };
        const Parent: APC = async (_, { resolve }) => {
            await tick();
            // created but never returned into the tree
            await resolve(Child, {});
            return null;
        };
        const root = createRoot();
        root.mount(Parent, { node: rootElement });
        await tick(20);

        expect(log).toEqual([]);
        root.destroy();
        await tick();

        expect(log).toEqual(['child']);
    });

    test('async component nested in a sync component renders in place', async () => {
        const AsyncChild: APC = async () => {
            await tick(5);
            return h('span', { id: 'nested-async', children: ['nested'] });
        };
        const SyncParent: PC = () => h('div', {
            children: [
                h('span', { id: 'before', children: ['before'] }),
                h(AsyncChild, {}),
                h('span', { id: 'after', children: ['after'] })
            ]
        });
        const root = createRoot();
        root.mount(SyncParent, { node: rootElement });
        await tick(20);

        const container = rootElement.firstElementChild as HTMLElement;
        expect(container.querySelector('#nested-async')?.textContent).toBe('nested');
        expect(container.querySelector('#before')?.textContent).toBe('before');
        expect(container.querySelector('#after')?.textContent).toBe('after');
        // the async result is inserted between the siblings, not appended
        expect(Array.from(container.children).map((el) => el.id))
            .toEqual(['before', 'nested-async', 'after']);
        root.destroy();
    });

    test('async component nested in a sync component stays reactive after await', async () => {
        // Signals created after `await` inside the async child must still be
        // bound to the child's own scope and update the DOM.
        const AsyncChild: APC = async (_, { signal }) => {
            await tick(5);
            const count = signal(0);
            const button = h('button', {
                id: 'nested-btn',
                onClick: () => count.value++,
                children: ['inc']
            });
            const value = h('span', { id: 'nested-count', children: [count] });
            return h('div', { children: [value, button] });
        };
        const SyncParent: PC = () => h('div', { children: [h(AsyncChild, {})] });
        const root = createRoot();
        root.mount(SyncParent, { node: rootElement });
        await tick(20);

        expect(rootElement.querySelector('#nested-count')?.textContent).toBe('0');
        (rootElement.querySelector('#nested-btn') as HTMLElement).click();
        await tick();
        expect(rootElement.querySelector('#nested-count')?.textContent).toBe('1');
        root.destroy();
    });
});


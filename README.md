<p align="center">
  <a href="https://effnd.tech/preffx/">
    <img alt="PreffX" src="https://effnd.tech/preffx/logo.svg" height="256px" />
  </a>
</p>

<h1 align="center">PreffX</h1>

<div align="center">

[![license](https://badgen.net/static/license/Apache%202.0/blue)](https://sourcecraft.dev/msabitov/preffx/browse/LICENSE?rev=master)
[![npm latest package](https://badgen.net/npm/v/preffx)](https://www.npmjs.com/package/preffx)
![npm package minimized gzipped size](https://img.shields.io/bundlejs/size/preffx?cacheSeconds=0)
![install size](https://badgen.net/packagephobia/install/preffx)
[![Coverage Status](https://coveralls.io/repos/github/msabitov/preffx/badge.svg?branch=main)](https://coveralls.io/github/msabitov/preffx?branch=main)

</div>

PreffX is a self-confident JS library for creating reactive DOM. It is inspired by React, Preact and SolidJS, but offers its own signal-based approach.

⚠️ The project is in an experimental stage, do not use in a production environment ⚠️

## Basic principles

-   React-like JSX syntax;
-   [Preact signals](https://preactjs.com/guide/v10/signals/) as reactivity core;
-   only signals cause rerender;
-   each component is executed only once;
-   component props come as the first argument and all utilities come as the second argument - there is no need to import them,
-   both sync and async function components support;
-   distinction between properties and attributes (all properties are prefixed with `$`) - for example, `$value` is a property, and `value` is an attribute.

## Attributes

Write attributes the way the specification spells them. Names are resolved per namespace, so the same prop works for HTML, SVG and MathML:

```tsx
// HTML: names are case-insensitive
<input readonly tabindex={1} maxlength={5} />

// SVG: names are case-sensitive
<svg viewBox="0 0 10 10" preserveAspectRatio="none">
    <path stroke-width={2} fill-opacity={0.5} />
</svg>
```

React-style spellings are also supported as aliases:

| React-style | Resolves to |
| --- | --- |
| `className` | `class` |
| `htmlFor` | `for` |
| `acceptCharset` | `accept-charset` |
| `httpEquiv` | `http-equiv` |

Any other camelCase spelling is lowercased in HTML (`readOnly` → `readonly`, `tabIndex` → `tabindex`) and mapped to its dashed form in SVG (`strokeWidth` → `stroke-width`). `data*` and `aria*` are the only families where a hyphen is always inserted: `dataMyFlag` → `data-my-flag`, `ariaHidden` → `aria-hidden`.

If two spellings of the same attribute are passed at once, the canonical one wins:

```tsx
<div class="a" className="b" />   // class="a"
<div tabindex={1} tabIndex={2} /> // tabindex="1"
```

`class` accepts a string, an array of truthy entries, or a record of truthy keys.
`style` accepts a string or an object; empty values (`''`, `null`, `undefined`, `false`, `NaN`) are skipped.

## Links

-   [Docs](https://effnd.tech/preffx/)
-   [SourceCraft](https://sourcecraft.dev/msabitov/preffx)
-   [GitHub](https://github.com/msabitov/preffx)
-   [NPM](https://www.npmjs.com/package/preffx)

## Installation

The recommended way is to use the `create-preffx` interactive utility, which allows you to define name, language, and CSS solution for the project:

```bash
npx create-preffx
```

Alternatively you can use [degit](https://github.com/Rich-Harris/degit):

```bash
npx degit msabitov/vite-preffx preffx-starter 
cd preffx-starter         
npm install        
npm run dev
```

You can also try [StackBlitz demo](https://stackblitz.com/edit/vitejs-preffx?file=src%2FApp.tsx)

## Quick start

Create a root and mount your component:

```tsx
import { createRoot } from 'preffx';
import { App } from './App';

createRoot().mount(App, { node: document.getElementById('app')! });
```

Define the component — props and utilities come as arguments:

```tsx
import type { PC } from 'preffx';

export const App: PC = (props, { signal }) => {
    const count = signal(0);
    return (
        <button onClick={() => { count.value += 1 }}>
            Count is {count}
        </button>
    );
};
```

## Examples

- Simple counter:

```tsx
import type { PC } from 'preffx';

export const App: PC = (props, { signal }) => {
    const count = signal(0);
    return <button
        onClick={() => {
            count.value += 1
        }}
    >
        Count is {count}
    </button>
};
```

- How to create element refs:

```tsx
import type { PC } from 'preffx';

export const App: PC = (props, { signal }) => {
    const signalRef = signal<HTMLDivElement | null>(null);
    return <div $ref={signalRef}>
        <div
            $ref={(refVal) => {
                // it will be called after element mounted with refVal = HTMLDivElement
                // and before element destroyed with refVal = null
            }}
            $onMount={(refVal) => {
                // it will be called after element mounted with refVal = HTMLDivElement
            }}
            $onDestroy={(refVal) => {
                // it will be called before element destroyed with refVal = HTMLDivElement
            }}
        >
            Refs
        </div>
    </div>
};
```

- Lifecycle hooks:

```tsx
import type { PC } from 'preffx';

export const App: PC = (props, { onMount, onDestroy }) => {
    const { count } = props;

    onMount(() => {
        // some mount logic
    });
    
    onDestroy(() => {
        // some destroy logic
    });
    return <button
        onClick={() => {
            count.value += 1
        }}
    >
        Count is {count}
    </button>
};
```

- List rendering:

```tsx
import type { PC } from 'preffx';

export const App: PC = (props, { signal, For }) => {
    const items = signal([
        {
            name: 'First'
        },
        {
            name: 'Second'
        }
    ]);

    return <ul>
        <For
            items={items}
            callback={(item) => <li>Item with name: {item.name}</li>}
            fallback={<li>No items</li>}
        />
    </ul>;
};
```

- Context handling:

```tsx
import type { PC } from 'preffx';

const contextKey = 'ctx-counter';

const AnotherComponent: PC = (props, { context }) => {
    // read context
    const counter = context[contextKey];
    return <span>
        {counter}
    </span>;
};

export const App: PC = (props, { signal, context }) => {
    const counter = signal(0);
    // modify context
    context[contextKey] = counter;
    return <p>
        {counter}
        <AnotherComponent />
    </p>;
};
```

- Async components:

```tsx
import type { APC } from 'preffx';
import { getData } from './data';
import { AnotherComponent, AnotherAsyncComponent } from './components';

const AsyncComponent: APC<{
    name: string;
}> = async (props, { resolve }) => {
    const data = await getData()
    // `resolve` materializes a child in the current component scope
    // and returns its node, so `await` waits for async children too
    const componentRoot = await resolve(AnotherAsyncComponent, { name: 'nested' });
    return <div>
        <AnotherComponent data={data} />
        {componentRoot}
    </div>;
}
```

> `resolve` is only needed when you want the child's node in hand or must wait for an
> async child before continuing. A plain child can be inserted directly.
> Note that `await <Child />` does **not** work.

- Error handling:

```tsx
import type { PC } from 'preffx';
import { AnotherComponent } from './components';

export const App: PC = (props, { Catch }) => {
    return <div>
        Sometimes components return errors
        <Catch fallback={<div>Catched!</div>}>
            <AnotherComponent />
        </Catch>
    </div>;
};
```

- Defered value handling:

```tsx
import type { PC } from 'preffx';
import { AsyncComponent } from './components';

export const App: PC = (props, { computed, Defer }) => {
    const def = computed(() => <AsyncComponent id={props.id} />);
    return <Defer
        value={def}
        initial={<div>Please wait</div>}
    />;
};
```

- Portal:

```tsx
import type { PC } from 'preffx';

export const App: PC = (props, { Portal }) => {
    return <>
        <span>Some text inside current tree</span>
        <Portal root={document.getElementById('portal')}>
            <div>Text inside portal</div>
        </Portal>
    </>;
};
```

- Unique identifiers:

```tsx
import type { PC } from 'preffx';

export const App: PC = (props, { id }) => {
    // get unique id
    const inputId = id();
    return <>
        <label>
            Password:
            <input
                type="password"
                aria-describedby={inputId}
            />
        </label>
        <p id={inputId}>
            The password should contain at least 18 characters
        </p>
    </>;
};
```

- Simple routing:

```tsx
import type { PC } from 'preffx';

export const App: PC = (props, { computed, url }) => {
    const routeContent = computed(() => {
        // depends on url signal
        switch(url.value.pathname) {
            case '/home':
                return <div>Home page content</div>
            case '/contacts':
                return <div>Contacts page content</div>;
            default:
                return <div>Other page content</div>
        }
    });
    return <div>
        <a href='/home'>Home</a>
        <a href='/contacts'>Contacts</a>
        {routeContent}
    </div>;
};
```

- Advanced routing:

```tsx
import type { PC } from 'preffx';

export const App: PC = (props, { routes }) => {
    const routesContent = routes({
        // root
        '/': () => <div>Home page content</div>,
        // route params
        '/:lang?/user/:id': (_, {routeParams}) => <div>User #{routeParams.id} ({routeParams.lang || 'en'})</div>,
        // fallback
        '*': () => <div>Not found</div>
    });
    return <div>
        <a href='/'>Home</a>
        <a href='/user/42'>User page</a>
        <a href='/ru/user/42'>User page (ru)</a>
        <a href='/inknown'>Unknown page</a>
        {routesContent}
    </div>;
};
```

- Simple i18n example with an in-code dictionary:

```tsx
import type { PC } from 'preffx';

const source = {
    en: {
        openProfile: 'Open profile',
        showStats: 'Show statistics'
    },
    ru: {
        openProfile: 'Открыть профиль',
        showStats: 'Показать статистику'
    }
};

export const App: PC = (props, { dictionary }) => {
    // synchronized with the lang signal
    const translate = dictionary(source);
    return <div>
        <button>{translate('openProfile')}</button>
        <button>{translate('showStats')}</button>
    </div>;
};
```

- Advanced i18n example with dictionaries loaded as resources. Dictionaries are plain JSON files fetched from `${dictionaryURL}/${lang}/${name}.json`. For example, `dictionaryURL='my-site.com/public/intl'` then dictionaries will be fetched from:

```
my-site.com/public/intl/en/keys.json
my-site.com/public/intl/ru/keys.json
```

A dictionary is a simple JSON:

```json
{
    "openProfile": "Open profile {id}",
    "showStats": "Show statistics",
    "friends": {
        "one": "{count} friend",
        "other": "{count} friends"
    }
}
```

Configure the root once:

```tsx
import { createRoot } from 'preffx';
import { App } from './App';

createRoot({
    dictionaryURL: 'https://my-site.com/public/intl',
    initialLang: 'en'
}).mount(App, { node: document.getElementById('app')! });
```

Use `dictionaryResource()` inside a component. It is just a specialized `resource` version with `translate` function:

```tsx
import type { PC } from 'preffx';

type Keys = {
    openProfile: string;
    showStats: string;
    friends: { one: string; other: string };
};

export const App: PC = (props, { dictionaryResource, signal }) => {
    const { translate, pending, error } = dictionaryResource<Keys>('keys');
    const id = signal('42');
    return <div>
        <button>{translate('openProfile', { id })}</button>
        <button>{translate('showStats')}</button>
        <button>{translate('friends', 3)}</button>
        {pending.value ? 'loading…' : null}
        {error.value?.message}
    </div>;
};
```

`dictionary(source)` returns the `translate` function directly. `dictionaryResource(name)` returns a resource-like object with `translate`, `pending`, `error` and `ready`. Both share the same `translate` signature, so the arguments form selects the mode:

- `translate(key)` — plain value by dot-path key;
- `translate(key, params)` — `{name}` placeholders substituted; param values may be signals;
- `translate(key, count)` — plural form via `Intl.PluralRules(lang)`; `count` may be a signal.

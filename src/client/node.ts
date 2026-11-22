// common types
import type { HydrateCursor, RootScope } from '../types';
// common deps
import { createModel, effect, Signal } from '../state';
import {
    mount, destroy, onMountCallback, onDestroyCallback,
    isSignal, resolveValue, isEmptyValue, TPreffXItem
} from '../utils/core';
import { NS, resolveNs, type AttrNs } from '../utils/namespaces';
import {
    resolveAttrKeys, resolveEventName, serializeClass, serializeStyle
} from '../utils/attributes';
// client deps
import { childrenEffects } from './children';
import { createNode } from './utils';
import { createCursor, hydrateNode } from './hydration';

/**
 * Create an element in the correct namespace (SVG/MathML aware)
 */
export const createElement = (ns: AttrNs | undefined, name: string, options?: object) => {
    return createNode(NS[resolveNs(name, ns)], name, options);
};


// utils
const resolveRef = (ref: Signal | ((node: Node | null) => void), value: Node | null = null) => {
    if (ref) {
        if (typeof ref === 'function') ref(value);
        else if (isSignal(ref)) ref.value = value;
    }
};
const isDefined = (arg: any) => arg !== null && arg !== undefined;

const createListener = (value: any) => {
    let fn: Function;
    let listenerOptions: Partial<Record<'stop' | 'prevent' | 'once' | 'capture' | 'passive', boolean>>;
    if (typeof value === 'object') {
        const {handler, ...mods} = value;
        listenerOptions = mods;
        fn = handler;
    } else {
        fn = value;
        listenerOptions = {
            once: false,
            passive: false,
            capture: false,
            prevent: false,
            stop: false
        };
    }
    return {
        listener: (e: Event) => {
            if (listenerOptions.prevent) e.preventDefault?.();
            if (listenerOptions.stop) e.stopPropagation?.();
            fn(e);
        },
        options: listenerOptions
    };  
};

// node reactive model
const NodeModel = createModel<any, any>(({
    node, props, ns
}) => {
    const {
        style,
        class: classAttr,
        className,
        ...restProps
    } = props;

    // `class` wins over the `className` alias
    if (classAttr !== undefined && className !== undefined) {
        console.warn('Node class conflict: both "class" and "className" are set, "class" wins');
    }
    const classValue = classAttr !== undefined ? classAttr : className;
    // one attribute per resolved name, canonical spelling wins
    const attrKeys = resolveAttrKeys(restProps, ns);

    const unsubscribeArray: Function[] = [];
    // props effect
    Object.entries(restProps).forEach(([key, val]) => {
        // event listeners
        if (key.startsWith('on') && key.length > 2) {
            const event = resolveEventName(key);
            if (isSignal(val)) {
                effect(() => {
                    const { listener, options } = createListener(val.value);
                    (node as HTMLElement).addEventListener(event, listener, options);
                    return () => {
                        node.removeEventListener(event, listener, options);
                    };
                });
            } else {
                const { listener, options } = createListener(val);
                (node as HTMLElement).addEventListener(event, listener, options);
                unsubscribeArray.push(() => {
                    node.removeEventListener(event, listener, options);
                });
            }
        // properties
        } else if (key.startsWith('$')) {
            const prop = key.slice(1);
            if (isSignal(val)) {
                effect(() => {
                    let nextResolved = val.value;
                    node[prop] = nextResolved;
                });
            } else {
                node[prop] = val;
            }
        // attributes
        } else {
            const attr = attrKeys.get(key);
            // an alias of another prop already won this attribute name
            if (!attr) return;
            if (isSignal(val)) {
                effect(() => {
                    const nextValue = val.value;
                    if (isEmptyValue(nextValue)) {
                        node.removeAttribute(attr);
                    } else if (typeof nextValue === 'boolean') {
                        node.setAttribute(attr, '');
                    } else {
                        node.setAttribute(attr, '' + nextValue);
                    }
                });
            } else if (!isEmptyValue(val)) {
                if (typeof val === 'boolean') {
                    node.setAttribute(attr, '');
                } else {
                    node.setAttribute(attr, '' + val);
                }
            }
        }
    });
    // class
    if (isDefined(classValue)) {
        if (isSignal(classValue)) {
            effect(() => {
                const nextValue = resolveValue(classValue);
                // unified falsy rule: empty values remove the class attribute
                if (isEmptyValue(nextValue)) {
                    node.removeAttribute('class');
                    return;
                }
                const strValue = serializeClass(nextValue);
                node.setAttribute('class', strValue);
            });
        } else if (!isEmptyValue(classValue)) {
            const strValue = serializeClass(classValue);
            node.setAttribute('class', strValue);
        }
    }
    // style
    if (style) {
        if (isSignal(style)) {
            effect(() => {
                const nextValue = resolveValue(style);
                if (isEmptyValue(nextValue)) {
                    node.removeAttribute('style');
                    return;
                }
                const strValue = serializeStyle(nextValue);
                node.setAttribute('style', strValue);
            });
        } else if (!isEmptyValue(style)) {
            const strValue = serializeStyle(style);
            node.setAttribute('style', strValue);
        }
    }

    effect(() => {
        // remove all static event listeners
        return () => unsubscribeArray.forEach((fn) => fn());
    });

    return {};
});

const nodeEffects = ({
    node, props, ns
}: {
    node: Node;
    props: object;
    ns: AttrNs;
}) => {
    const model = new NodeModel({node, props, ns});
    return model[Symbol.dispose];
};

export const node = ({
    type,
    props
}: {
    type: string;
    props: any;
}, scope: RootScope, cursor?: HydrateCursor) => {
    const {
        $ref,
        $ns,
        $onMount,
        $onDestroy,
        children,
        ...clearProps
    } = props;

    const ns = resolveNs(type, $ns);
    // during active hydration reuse the existing server-rendered element
    // instead of constructing a fresh one.
    // A tag/namespace mismatch marks the cursor mismatch flag,
    // so only this parent's remaining children are rebuilt
    const hydratedNode = hydrateNode(cursor, {
        tag: type, ns: NS[ns]
    });
    const node = (hydratedNode || createElement(ns, type, props && props.is ? {
        is: props.is
    } : undefined)) as unknown as (Node & TPreffXItem);

    // reactive node
    const clearNodeEffects = nodeEffects({node, props: clearProps, ns})
    // children are constructed AFTER the parent element, and
    // the hydration cursor is local to this element's `childNodes`
    const childCursor = cursor ? createCursor(node) : undefined;
    const childEffects = childrenEffects({
        root: node as unknown as (Node & ParentNode),
        children,
        scope,
        cursor: childCursor
    });
    const constructedChildren = childEffects.children;

    onMountCallback(node, () => {
        resolveRef($ref, node);
        mount(constructedChildren);
        if ($onMount) {
            try {
                $onMount(node);
            } catch (e) {
                console.error(`Node $onMount error: `, e);
            }
        }
    });

    onDestroyCallback(node, () => {
        destroy(constructedChildren);
        childEffects.dispose();
        clearNodeEffects();
        resolveRef($ref);
        if ($onDestroy) {
            try {
                $onDestroy(node);
            } catch (e) {
                console.error(`Node $onDestroy error: `, e);
            }
        }
        (node as unknown as Element).remove();
    });

    return node;
};

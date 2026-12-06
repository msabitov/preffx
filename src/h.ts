import type { JSX } from './jsx';
import type { APC, PC, VNode } from './types';
import { Fragment } from './utils/component';
import { h as createVNode } from './vnode';

/**
 * Props accepted by a tag
 */
type TagProps<K extends string> = K extends keyof JSX.IntrinsicElements
    ? JSX.IntrinsicElements[K]
    : Record<string, any>;

/**
 * Create a PreffX virtual node
 */
export function h<T extends string>(type: T, props?: TagProps<T>): VNode;
export function h<P extends object>(type: PC<P, any> | APC<P, any>, props?: P): VNode;
export function h(type: any, rawProps?: any): VNode {
    return createVNode(type, rawProps);
}

export { Fragment };

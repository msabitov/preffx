import type { JSX } from './jsx';
import { Fragment } from './h';
import { h } from './vnode';

export type { JSX };
export type { JSX as JSXInternal };

/**
 * JSX factory used by the automatic runtime
 * (`jsx: "react-jsx"`)
 */
function jsx(type: JSX.ElementType, props: Record<string, any>): JSX.Element {
  return h(type, props);
}

/**
 * Static-children variant of the JSX factory
 */
function jsxs(type: JSX.ElementType, props: Record<string, any>): JSX.Element {
  return h(type, props);
}

/**
 * Development JSX factory
 * (`jsx: "react-jsxdev"`)
 */
function jsxDEV(
  type: JSX.ElementType,
  props: Record<string, any>,
  _key?: unknown,
  _isStaticChildren?: boolean,
  _source?: unknown,
  _self?: unknown
): JSX.Element {
  return h(type, props);
}

export { jsx, jsxs, jsxDEV, Fragment };

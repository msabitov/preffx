// common deps
import { kebabCase, isEmptyValue } from './core';
import type { AttrNs } from './namespaces';

/**
 * `data*` / `aria*` families
 */
const DASHED_FAMILY = /^(?:data|aria)(?:[A-Z]|-)/;

/**
 * React-style names
 */
export const HTML_ALIASES: Record<string, string> = {
    className: 'class',
    htmlFor: 'for',
    acceptCharset: 'accept-charset',
    httpEquiv: 'http-equiv'
};

/**
 * SVG attributes with hyphens
 */
export const SVG_DASHED_ATTRS = new Set([
    'alignmentBaseline',
    'baselineShift',
    'clipPath',
    'clipRule',
    'colorInterpolation',
    'colorInterpolationFilters',
    'colorProfile',
    'colorRendering',
    'dominantBaseline',
    'enableBackground',
    'fillOpacity',
    'fillRule',
    'floodColor',
    'floodOpacity',
    'fontFamily',
    'fontSize',
    'fontSizeAdjust',
    'fontStretch',
    'fontStyle',
    'fontVariant',
    'fontWeight',
    'glyphOrientationHorizontal',
    'glyphOrientationVertical',
    'imageRendering',
    'letterSpacing',
    'lightingColor',
    'markerEnd',
    'markerMid',
    'markerStart',
    'paintOrder',
    'pointerEvents',
    'shapeRendering',
    'stopColor',
    'stopOpacity',
    'strokeDasharray',
    'strokeDashoffset',
    'strokeLinecap',
    'strokeLinejoin',
    'strokeMiterlimit',
    'strokeOpacity',
    'strokeWidth',
    'textAnchor',
    'textDecoration',
    'textRendering',
    'transformOrigin',
    'unicodeBidi',
    'vectorEffect',
    'wordSpacing',
    'writingMode'
]);

/**
 * SVG attributes with a namespace
 */
export const SVG_NS_ATTRS = new Set([
    'xlinkActuate',
    'xlinkArcrole',
    'xlinkHref',
    'xlinkRole',
    'xlinkShow',
    'xlinkTitle',
    'xlinkType',
    'xmlBase',
    'xmlLang',
    'xmlSpace',
    'xmlnsXlink'
]);


/**
 * Resolve an SVG attribute name
 */
const resolveSvgAttrName = (key: string): string => {
    if (SVG_DASHED_ATTRS.has(key)) return kebabCase(key);
    if (SVG_NS_ATTRS.has(key)) {
        if (key.startsWith('xlink')) return 'xlink:' + key.slice(5).toLowerCase();
        if (key.startsWith('xmlns')) return 'xmlns:' + key.slice(5).toLowerCase();
        return 'xml:' + key.slice(3).toLowerCase();
    }
    return key;
};

/**
 * Resolve a JSX prop name into a DOM attr
 */
export const resolveAttrName = (key: string, ns: AttrNs = 'html'): string => {
    // `data*` and `aria*` share one rule, so both behave the same
    if (DASHED_FAMILY.test(key)) return kebabCase(key);
    // React-style aliases are namespace-independent
    const alias = HTML_ALIASES[key];
    if (alias) return alias;
    // SVG names are case-sensitive
    if (ns === 'svg') return resolveSvgAttrName(key);
    // HTML/MathML attribute names are case-insensitive
    return key.toLowerCase();
};

/**
 * Resolve event name
 */
export const resolveEventName = (key: string): string => key.slice(2).toLowerCase();

/**
 * Filter not attributes (children, event handlers, DOM properties)
 */
export const isNonAttrProp = (key: string): boolean =>
    key === 'children' || key.startsWith('on') || key.startsWith('$');

/**
 * Resolve the attribute keys map
 */
export const resolveAttrKeys = (
    props: Record<string, any>,
    ns: AttrNs = 'html'
): Map<string, string> => {
    // attribute name -> prop key that currently owns it
    const owners = new Map<string, string>();
    return Object.keys(props).reduce((acc, key) => {
        if (isNonAttrProp(key)) return acc;
        const attr = resolveAttrName(key, ns);
        const owner = owners.get(attr);
        if (owner !== undefined) {
            if (key !== attr) return acc;
            acc.delete(owner);
        }
        owners.set(attr, key);
        acc.set(key, attr);
        return acc;
    }, new Map<string, string>());
};

/**
 * Serialize a `class` value
 */
export const serializeClass = (value: any): string => {
    switch(true) {
        case Array.isArray(value):
            return value.filter(Boolean).join(' ');
        case value && typeof value === 'object':
            return Object.keys(value).filter((key) => value[key]).join(' ');
        default:
            return '' + value;
    }
};

/**
 * Serialize a `style` value
 */
export const serializeStyle = (value: any): string => {
    switch(true) {
        case typeof value === 'string':
            return value;
        case value && typeof value === 'object':
            return Object.entries(value).reduce(
                (acc, [key, val]) => acc + (isEmptyValue(val) ? '' : `${kebabCase(key)}:${'' + val};`),
                ''
            );
        default:
            return '';
    }
};

export const HTML = 'html';
export const SVG = 'svg';
export const MATHML = 'mathml';

export type AttrNs = typeof HTML | typeof SVG | typeof MATHML;

export const NS = {
    [HTML]: 'http://www.w3.org/1999/xhtml',
    [SVG]: 'http://www.w3.org/2000/svg',
    [MATHML]: 'http://www.w3.org/1998/Math/MathML'
} as const;

// mapping between tagname and namespace
export const TAG_NS: Record<string, AttrNs> = {
    // a - html/svg,
    // image - html/svg,
    // style, script - html/svg
    animate: SVG,
    animateMotion: SVG,
    animateTransform: SVG,
    circle: SVG,
    clipPath: SVG,
    defs: SVG,
    desc: SVG,
    ellipse: SVG,
    feBlend: SVG,
    feColorMatrix: SVG,
    feComponentTransfer: SVG,
    feComposite: SVG,
    feConvolveMatrix: SVG,
    feDiffuseLighting: SVG,
    feDisplacementMap: SVG,
    feDistantLight: SVG,
    feDropShadow: SVG,
    feFlood: SVG,
    feFuncA: SVG,
    feFuncB: SVG,
    feFuncG: SVG,
    feFuncR: SVG,
    feGaussianBlur: SVG,
    feImage: SVG,
    feMerge: SVG,
    feMergeNode: SVG,
    feMorphology: SVG,
    feOffset: SVG,
    fePointLight: SVG,
    feSpecularLighting: SVG,
    feSpotLight: SVG,
    feTile: SVG,
    feTurbulence: SVG,
    filter: SVG,
    foreignObject: SVG,
    g: SVG,
    line: SVG,
    linearGradient: SVG,
    marker: SVG,
    mask: SVG,
    metadata: SVG,
    mpath: SVG,
    path: SVG,
    pattern: SVG,
    polygon: SVG,
    polyline: SVG,
    radialGradient: SVG,
    rect: SVG,
    set: SVG,
    stop: SVG,
    svg: SVG,
    switch: SVG,
    symbol: SVG,
    text: SVG,
    textPath: SVG,
    title: SVG,
    tspan: SVG,
    use: SVG,
    view: SVG,
    // mathml
    math: MATHML,
    annotation: MATHML,
    'annotation-xml': MATHML,
    merror: MATHML,
    mfrac: MATHML,
    mi: MATHML,
    mmultiscripts: MATHML,
    mn: MATHML,
    mo: MATHML,
    mover: MATHML,
    mpadded: MATHML,
    mphantom: MATHML,
    mprescripts: MATHML,
    mroot: MATHML,
    mrow: MATHML,
    ms: MATHML,
    semantics: MATHML,
    mspace: MATHML,
    msqrt: MATHML,
    mstyle: MATHML,
    msub: MATHML,
    msup: MATHML,
    msubsup: MATHML,
    mtable: MATHML,
    mtd: MATHML,
    mtext: MATHML,
    mtr: MATHML,
    munder: MATHML,
    munderover: MATHML
};

/**
 * Resolve the namespace of an element.
 * An explicit `$ns` wins over the tag-name lookup.
 */
export const resolveNs = (type: string, $ns?: AttrNs): AttrNs =>
    $ns || TAG_NS[type] || HTML;

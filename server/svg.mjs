import {DOMParser,XMLSerializer} from '@xmldom/xmldom';

const svg='http://www.w3.org/2000/svg';
const elements=new Set(('svg g defs symbol use path rect circle ellipse line polyline polygon text tspan textPath title desc '+
 'linearGradient radialGradient stop pattern clipPath mask marker filter feGaussianBlur feOffset feBlend feColorMatrix '+
 'feComposite feFlood feMerge feMergeNode feMorphology feTurbulence feDisplacementMap feComponentTransfer '+
 'feFuncR feFuncG feFuncB feFuncA feDropShadow style').split(' '));
const attributes=new Set(('xmlns xmlns:xlink xlink:href href id class viewBox width height x y x1 x2 y1 y2 cx cy r rx ry d points '+
 'transform fill fill-opacity fill-rule stroke stroke-width stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset '+
 'stroke-opacity opacity color display visibility preserveAspectRatio gradientUnits gradientTransform spreadMethod offset '+
 'stop-color stop-opacity fx fy fr patternUnits patternContentUnits patternTransform clip-path clip-rule clipPathUnits '+
 'mask maskUnits maskContentUnits marker-start marker-mid marker-end markerWidth markerHeight refX refY orient '+
 'font-family font-size font-weight font-style text-anchor dominant-baseline dx dy rotate textLength lengthAdjust '+
 'filter filterUnits primitiveUnits stdDeviation in in2 result mode type values operator k1 k2 k3 k4 flood-color flood-opacity '+
 'color-interpolation-filters scale xChannelSelector yChannelSelector baseFrequency numOctaves seed radius '+
 'tableValues slope intercept amplitude exponent style version '+
 'stroke-miterlimit stroke-width stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset '+
 'vector-effect paint-order shape-rendering text-rendering image-rendering color-interpolation '+
 'color-rendering color-interpolation-filters overflow font-stretch font-variant font-kerning '+
 'letter-spacing word-spacing text-decoration alignment-baseline baseline-shift direction unicode-bidi '+
 'clip opacity fill-opacity stroke-opacity pathLength href xml:space xml:lang').split(' '));
function safeCss(value){
 if(/[\\@<>]|\/\*|(?:expression|javascript|data|https?|file|behavior|binding)\s*[:(]/i.test(value))return false;
 return !/url\s*\((?!\s*['"]?#[\w:.-]+['"]?\s*\))/i.test(value);
}
export function validateSvg(bytes){
 const source=Buffer.isBuffer(bytes)?bytes.toString('utf8'):String(bytes);
 if(source.length>8*1024*1024||/<!DOCTYPE|<!ENTITY|<\?(?!xml\s)/i.test(source))throw Error('Unsafe SVG document');
 const errors=[];
 const doc=new DOMParser({errorHandler:{warning:m=>errors.push(m),error:m=>errors.push(m),fatalError:m=>errors.push(m)}}).parseFromString(source,'image/svg+xml');
 if(errors.length||doc.documentElement?.localName!=='svg'||doc.documentElement.namespaceURI!==svg)throw Error('Invalid SVG document');
 let count=0;
 function visit(node){
  if(++count>100000)throw Error('SVG is too complex');
  if(node.nodeType===1){
   if(node.namespaceURI!==svg||!elements.has(node.localName))throw Error('Unsafe SVG element');
   for(let i=0;i<node.attributes.length;i++){
    const a=node.attributes.item(i),v=a.value;
    if(!attributes.has(a.name)||(!a.name.startsWith('xmlns')&&!safeCss(v)))throw Error('Unsafe SVG attribute: '+a.name);
    if(a.name==='xmlns'&&v!==svg||a.name==='xmlns:xlink'&&v!=='http://www.w3.org/1999/xlink')throw Error('Invalid SVG namespace');
    if((a.localName==='href'||a.name==='xlink:href')&&!/^#[\w:.-]+$/.test(v))throw Error('External SVG references are unavailable');
   }
   if(node.localName==='style'&&!safeCss(node.textContent))throw Error('Unsafe SVG style');
  }else if(![3,4,8,9].includes(node.nodeType)&&!(node.nodeType===7&&node.target==='xml'))throw Error('Unsafe SVG node');
  for(let child=node.firstChild;child;child=child.nextSibling)visit(child);
 }
 visit(doc);
 return Buffer.from(new XMLSerializer().serializeToString(doc));
}

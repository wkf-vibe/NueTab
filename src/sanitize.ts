const ALLOWED_SVG_TAGS = new Set([
  'svg',
  'g',
  'path',
  'circle',
  'rect',
  'line',
  'polyline',
  'polygon',
  'ellipse',
  'title',
]);

const ALLOWED_SVG_ATTRS = new Set([
  'viewbox',
  'fill',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'fill-rule',
  'clip-rule',
  'd',
  'cx',
  'cy',
  'r',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'width',
  'height',
  'transform',
  'opacity',
  'points',
  'rx',
  'ry',
  'xmlns',
]);

const UNSAFE_ATTR_VALUE_RE = /javascript:|expression\s*\(|url\s*\(/i;

export function escapeHtml(str: unknown): string {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isSafeSvgAttr(name: string, value: string): boolean {
  return ALLOWED_SVG_ATTRS.has(name.toLowerCase()) && !UNSAFE_ATTR_VALUE_RE.test(value);
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function ensureSvgXmlns(svg: string): string {
  const trimmed = svg.trim();
  if (/^<svg\b[^>]*\bxmlns\s*=/i.test(trimmed)) return trimmed;
  return trimmed.replace(/^<svg\b/i, `<svg xmlns="${SVG_NS}"`);
}

export function sanitizeSvg(svg: unknown): string {
  if (typeof svg !== 'string' || !svg.trim().startsWith('<svg')) return '';
  const prepared = ensureSvgXmlns(svg);
  if (typeof DOMParser === 'undefined' || typeof XMLSerializer === 'undefined') {
    // 非浏览器环境（如纯 Node 单测）基础回退：移除 script/on* 与危险属性值
    if (/<script/i.test(prepared) || /\son\w+\s*=/i.test(prepared) || UNSAFE_ATTR_VALUE_RE.test(prepared)) {
      return '';
    }
    return prepared;
  }
  const doc = new DOMParser().parseFromString(prepared, 'image/svg+xml');
  const root = doc.documentElement;
  if (!root || root.nodeName.toLowerCase() !== 'svg') return '';

  Array.from(root.attributes).forEach((a) => {
    if (!isSafeSvgAttr(a.name, a.value)) root.removeAttribute(a.name);
  });
  if (!root.getAttribute('xmlns')) {
    root.setAttribute('xmlns', SVG_NS);
  }

  const clean = (node: Element) => {
    Array.from(node.children).forEach((child) => {
      if (!ALLOWED_SVG_TAGS.has(child.nodeName.toLowerCase())) {
        child.remove();
        return;
      }
      Array.from(child.attributes).forEach((a) => {
        if (!isSafeSvgAttr(a.name, a.value)) child.removeAttribute(a.name);
      });
      clean(child);
    });
  };
  clean(root);
  return new XMLSerializer().serializeToString(root);
}

/**
 * 将清洗后的 SVG 以真正的 SVG 命名空间 DOM 节点挂载到容器，
 * 并通过 DOM style 属性设置颜色和尺寸，避免 HTML 字符串拼接注入及 XML 节点无 .style 崩溃。
 */
export function mountSanitizedSvg(
  container: HTMLElement,
  svgMarkup: string,
  opts?: { sizePercent?: number; fill?: string; stroke?: string }
): SVGSVGElement | null {
  const clean = sanitizeSvg(svgMarkup);
  if (!clean) return null;
  const doc = new DOMParser().parseFromString(clean, 'image/svg+xml');
  const root = doc.documentElement;
  if (!root || root.nodeName.toLowerCase() !== 'svg') return null;

  const cloneAsSvgElement = (src: Element): SVGElement => {
    const el = document.createElementNS(SVG_NS, src.localName || src.nodeName.toLowerCase());
    Array.from(src.attributes).forEach((a) => {
      if (a.name.toLowerCase() === 'xmlns') return;
      if (isSafeSvgAttr(a.name, a.value)) {
        el.setAttribute(a.name, a.value);
      }
    });
    Array.from(src.children).forEach((child) => {
      if (ALLOWED_SVG_TAGS.has(child.nodeName.toLowerCase())) {
        el.appendChild(cloneAsSvgElement(child));
      }
    });
    return el;
  };

  const svgEl = cloneAsSvgElement(root) as SVGSVGElement;
  if (svgEl.style) {
    if (opts?.sizePercent) {
      svgEl.style.width = `${opts.sizePercent}%`;
      svgEl.style.height = `${opts.sizePercent}%`;
    }
    if (opts?.fill) svgEl.style.fill = opts.fill;
    if (opts?.stroke) svgEl.style.stroke = opts.stroke;
  }
  container.appendChild(svgEl);
  return svgEl;
}

export function isSafeImageUrl(url: unknown): url is string {
  if (typeof url !== 'string' || !url.trim()) return false;
  const u = url.trim();
  return (
    u.startsWith('https://') ||
    u.startsWith('http://') ||
    u.startsWith('data:image/') ||
    u.startsWith('blob:') ||
    u.startsWith('idb://') ||
    u.startsWith('chrome-extension://') ||
    u.startsWith('moz-extension://')
  );
}

export function isSafeHttpUrl(url: unknown): url is string {
  if (typeof url !== 'string' || !url.trim()) return false;
  const u = url.trim();
  return u.startsWith('https://') || u.startsWith('http://');
}

export function isSafeLinkUrl(url: unknown): url is string {
  if (typeof url !== 'string' || !url.trim()) return false;
  const u = url.trim();
  return u.startsWith('https://') || u.startsWith('http://') || u.startsWith('ext://');
}

export function isSafeCssColorValue(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  if (!val.trim()) return true;
  return !/url\s*\(|expression\s*\(|javascript:|[;{}\r\n]/i.test(val);
}

export function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

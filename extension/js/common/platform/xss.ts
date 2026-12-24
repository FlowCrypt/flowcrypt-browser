/* ©️ 2016 - present FlowCrypt a.s. Limitations apply. Contact human@flowcrypt.com */

'use strict';

import * as DOMPurify from 'dompurify';

import { checkValidURL, CID_PATTERN, Str } from '../core/common.js';

export type SanitizeImgHandling = 'IMG-DEL' | 'IMG-KEEP' | 'IMG-TO-PLAIN-TEXT';
/**
 * This class is in platform/ folder because most of it depends on platform specific code
 *  - in browser the implementation uses DOMPurify
 *  - in node it uses sanitize-html
 */
export class Xss {
  private static ALLOWED_HTML_TAGS = [
    'p',
    'div',
    'br',
    'u',
    'i',
    'em',
    'b',
    'ol',
    'ul',
    'pre',
    'li',
    'table',
    'tr',
    'td',
    'th',
    'img',
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'hr',
    'address',
    'blockquote',
    'dl',
    'fieldset',
    'a',
    'font',
    'colgroup',
    'col',
  ];
  private static ADD_ATTR = ['email', 'page', 'addurltext', 'longid', 'index', 'target', 'fingerprint', 'cryptup-data'];
  private static FORBID_ATTR = ['background', 'srcset', 'ping'];
  private static FORBID_TAGS = [
    'script',
    'noscript',
    'style',
    'link',
    'meta',
    'base',
    'title',
    'head',
    'html',
    'body',
    'template',
    'iframe',
    'object',
    'embed',
    'math',
    'form',
    'textarea',
    'menu',
    'dialog',
    'video',
    'audio',
    'source',
    'canvas',
  ];
  private static HREF_REGEX_CACHE: RegExp | undefined;
  private static EMOJI_REGEX = /([*#0-9])|[\p{Emoji}\p{Emoji_Modifier}\p{Emoji_Component}\p{Emoji_Modifier_Base}\p{Emoji_Presentation}]/gu;
  private static readonly ALLOWED_EMAIL_CSS_PROPERTIES = new Set<string>([
    // Colors
    'color',
    'background-color',
    // Fonts
    'font-family',
    'font-style',
    'font-variant',
    'font-weight',
    'letter-spacing',
    'word-spacing',
    // Text
    'text-align',
    'text-decoration',
    'text-decoration-color',
    'text-decoration-line',
    'text-decoration-style',
    'text-transform',
    'vertical-align',
    'white-space',
    'word-break',
    'overflow-wrap',
    // Spacing
    'margin',
    'margin-top',
    'margin-right',
    'margin-bottom',
    'margin-left',
    'padding',
    'padding-top',
    'padding-right',
    'padding-bottom',
    'padding-left',
    // Borders
    'border',
    'border-top',
    'border-right',
    'border-bottom',
    'border-left',
    'border-color',
    'border-style',
    'border-width',
    'border-top-color',
    'border-top-style',
    'border-top-width',
    'border-right-color',
    'border-right-style',
    'border-right-width',
    'border-bottom-color',
    'border-bottom-style',
    'border-bottom-width',
    'border-left-color',
    'border-left-style',
    'border-left-width',
    'border-radius',
    'border-top-left-radius',
    'border-top-right-radius',
    'border-bottom-right-radius',
    'border-bottom-left-radius',
    // Lists and tables
    'list-style-type',
    'border-collapse',
    'border-spacing',
    'caption-side',
    'empty-cells',
    // Direction and writing
    'direction',
    'unicode-bidi',
  ]);
  // prettier-ignore
  private static readonly DANGEROUS_CSS_PROPERTIES = new Set<string>(['z-index', 'pointer-events', 'transform', 'translate', 'rotate', 'scale', 'offset', 'offset-path', 'offset-distance', 'offset-rotate', 'offset-anchor', 'offset-position', 'filter', 'clip-path', 'clip', 'top', 'right', 'bottom', 'left', 'inset', 'inset-block-start', 'inset-block-end', 'inset-inline-start', 'inset-inline-end']); // xss-none
  private static readonly NEGATIVE_CSS_LENGTH = /(?:^|\s|\()-(?:\d|\.)/;

  public static sanitizeRender = (selector: string | HTMLElement | JQuery, dirtyHtml: string) => {
    // browser-only (not on node)
    return $(selector as HTMLElement).html(Xss.htmlSanitize(dirtyHtml)); // xss-sanitized
  };

  public static sanitizeAppend = (selector: string | HTMLElement | JQuery, dirtyHtml: string) => {
    // browser-only (not on node)
    return $(selector as HTMLElement).append(Xss.htmlSanitize(dirtyHtml)); // xss-sanitized
  };

  public static sanitizePrepend = (selector: string | HTMLElement | JQuery, dirtyHtml: string) => {
    // browser-only (not on node)
    return $(selector as HTMLElement).prepend(Xss.htmlSanitize(dirtyHtml)); // xss-sanitized
  };

  public static sanitizeReplace = (selector: string | HTMLElement | JQuery, dirtyHtml: string) => {
    // browser-only (not on node)
    return $(selector as HTMLElement).replaceWith(Xss.htmlSanitize(dirtyHtml)); // xss-sanitized
  };

  /**
   * Sanitize HTML to protect from nasty content from untrusted sources
   *
   * This is the most tolerant sanitisation method we use.
   * Typically we will only use this method for internally generated content,
   * content that we already believe is safe but want to have a second layer of defense.
   */
  public static htmlSanitize = (dirtyHtml: string, tagCheck = false): string => {
    Xss.throwIfNotSupported();
    const purgeStyleHook = (node: Node) => {
      if (!(node instanceof Element)) {
        return;
      }
      if (node.hasAttribute('style')) {
        const style = Xss.purgeDangerousCss(node.getAttribute('style') || ''); // xss-none
        if (style) {
          node.setAttribute('style', style);
        } else {
          node.removeAttribute('style');
        }
      }
      if (node.tagName === 'A' && (node.getAttribute('target') || '').toLowerCase().includes('_blank')) {
        node.setAttribute('rel', 'noopener noreferrer');
      }
    };
    DOMPurify.addHook('afterSanitizeAttributes', purgeStyleHook);
    /* eslint-disable @typescript-eslint/naming-convention */
    const cleanHtml = DOMPurify.sanitize(dirtyHtml, {
      ADD_ATTR: Xss.ADD_ATTR,
      FORBID_ATTR: Xss.FORBID_ATTR,
      FORBID_TAGS: Xss.FORBID_TAGS,
      ...(tagCheck && { ALLOWED_TAGS: Xss.ALLOWED_HTML_TAGS }),
      ALLOWED_URI_REGEXP: Xss.sanitizeHrefRegexp(),
    });
    /* eslint-enable @typescript-eslint/naming-convention */
    DOMPurify.removeHook('afterSanitizeAttributes', purgeStyleHook);
    return cleanHtml;
  };

  /**
   * Sanitize HTML to protect from nasty user-generated external content, and make it "less rich"
   *
   * This method is less tolerant and sanitizes everything we don't belive should be sent as email content.
   * Used when rendering rich-text emails (from untrusted sources - that is, all sources).
   *
   * @property {string} dirtyHtml     - HTML to be sanitized
   * @property {string} imgHandling   - how should images be treated, with the following options:
   *   - IMG-DEL: remove images, only leaving text
   *   - IMG-KEEP: keep images as they are
   */
  public static htmlSanitizeKeepBasicTags = (dirtyHtml: string, imgHandling: SanitizeImgHandling = 'IMG-KEEP'): string => {
    Xss.throwIfNotSupported();
    // used whenever untrusted remote content (eg html email) is rendered, but we still want to preserve html
    DOMPurify.removeAllHooks();
    DOMPurify.addHook('afterSanitizeAttributes', node => {
      // Ensure the node is an Element
      if (!(node instanceof Element)) {
        return;
      }

      // Handle style attributes
      if (node.hasAttribute('style')) {
        const style = Xss.sanitizeCssStyle(node.getAttribute('style') || '');
        if (style) {
          node.setAttribute('style', style);
        } else {
          node.removeAttribute('style');
        }
      }

      // Handle image attributes
      if (node.tagName === 'IMG') {
        const img = node as HTMLImageElement; // Narrow type to HTMLImageElement
        const src = img.getAttribute('src');
        if (imgHandling === 'IMG-DEL') {
          img.remove(); // just skip images
        } else if (!src) {
          img.remove(); // src that exists but is null is suspicious
        } else if (imgHandling === 'IMG-KEEP' && checkValidURL(src)) {
          let pathname: string;
          try {
            pathname = new URL(src).pathname;
          } catch {
            img.remove();
            return;
          }
          const normalizedPathnames = [pathname];
          let currentPathname = pathname;
          let stabilized = false;
          for (let i = 0; i < 10; i++) {
            try {
              const nextPathname = decodeURIComponent(currentPathname);
              if (nextPathname === currentPathname) {
                stabilized = true;
                break;
              }
              currentPathname = nextPathname;
              normalizedPathnames.push(currentPathname);
            } catch {
              // Malformed percent encoding cannot be verified safely.
              img.remove();
              return;
            }
          }
          if (!stabilized) {
            // Too many successive decodings to verify safely.
            img.remove();
            return;
          }
          if (normalizedPathnames.some(path => path.toLowerCase().includes('/logout') || path.toLowerCase().includes('/signout'))) {
            img.remove();
            return;
          }
          // replace remote image with remote_image_container
          const remoteImgEl = `
        <div class="remote_image_container" data-src="${Xss.escape(src)}" data-test="remote-image-container">
          <span>Authenticity of this remote image cannot be verified.</span>
        </div>`;
          Xss.replaceElementDANGEROUSLY(img, remoteImgEl); // xss-safe-value
        }
      }

      // Handle custom containers or CID-patterned src
      if ((node.classList.contains('remote_image_container') || CID_PATTERN.test(node.getAttribute('src') ?? '')) && imgHandling === 'IMG-TO-PLAIN-TEXT') {
        const replacement = node.getAttribute('data-src') ?? node.getAttribute('alt') ?? '';
        Xss.replaceElementDANGEROUSLY(node, Xss.escape(replacement)); // xss-safe-value
      }

      // Handle links (target and rel attributes, and restrict untrusted message links to external http(s))
      if (node.tagName === 'A') {
        node.setAttribute('target', '_blank'); // prevents https://www.owasp.org/index.php/Reverse_Tabnabbing
        node.setAttribute('rel', 'noopener noreferrer');
        const href = node.getAttribute('href');
        if (typeof href === 'string' && !Xss.isHttpUrl(href)) {
          node.removeAttribute('href');
        }
      }
    });

    const cleanHtml = Xss.htmlSanitize(dirtyHtml, true);
    DOMPurify.removeAllHooks();
    return cleanHtml;
  };

  /**
   * Append the remote image `img` element to the remote_image_container.
   * We couldn't add it directly to htmlSanitizeKeepBasicTags because doing so would cause an infinite loop.
   */
  public static appendRemoteImagesToContainer = () => {
    const imageContainerList = $('#pgp_block .remote_image_container');
    for (const imageContainer of imageContainerList) {
      const imgUrl = imageContainer.dataset.src;
      if (imgUrl) {
        Xss.sanitizeAppend(imageContainer, `<img crossorigin="anonymous" src="${Xss.escape(imgUrl)}"/>`);
      }
    }
  };

  /**
   * Convert untrusted rich html to plain text, preserving newlines caused by div/p/h1/pre/br and similar tags,
   * in a way that is consistent across browsers, unlike `element.textContent`. Maximum two consecutive newlines preserved.
   *
   * Will be used when generating a text/plain alternative to outgoing rich text email, or when quoting previous email in a reply.
   */
  public static htmlSanitizeAndStripAllTags = (dirtyHtml: string, outputNl: string, trim = true): string => {
    Xss.throwIfNotSupported();
    let html = Xss.htmlSanitizeKeepBasicTags(dirtyHtml, 'IMG-TO-PLAIN-TEXT');
    const random = Str.sloppyRandom(5);
    // DOMParser trims html when parsing, so we'll pad it at the beginning and/or the end when needed
    const beginPadding = !trim && /^\s/.test(html) ? '1' : '';
    const endPadding = !trim && /\s$/.test(html) ? '1' : '';
    const br = `CU_BR_${random}`;
    const blockStart = `CU_BS_${random}`;
    const blockEnd = `CU_BE_${random}`;
    html = html.replace(/<br[^>]*>/gi, br);
    // Preserve newlines inside of <pre> tags.
    const messageDomParser = new DOMParser();
    const messageDom = messageDomParser.parseFromString(`${beginPadding}${html}${endPadding}`, 'text/html');
    const preTags = messageDom.getElementsByTagName('pre');
    for (const pre of preTags) {
      pre.innerHTML = pre.innerHTML.replace(/\n/g, br); // xss-direct
    }
    html = messageDom.body.innerHTML;
    html = html.replace(/\n/g, '');
    html = html.replace(/<\/(p|h1|h2|h3|h4|h5|h6|ol|ul|pre|address|blockquote|dl|div|fieldset|form|hr|table)[^>]*>/gi, blockEnd);
    html = html.replace(/<(p|h1|h2|h3|h4|h5|h6|ol|ul|pre|address|blockquote|dl|div|fieldset|form|hr|table)[^>]*>/gi, blockStart);
    html = html.replace(RegExp(`(${blockStart})+`, 'g'), blockStart).replace(RegExp(`(${blockEnd})+`, 'g'), blockEnd);
    html = html
      .split(br + blockEnd + blockStart)
      .join(br)
      .split(blockEnd + blockStart)
      .join(br)
      .split(br + blockEnd)
      .join(br);
    let text = html
      .split(br)
      .join('\n')
      .split(blockStart)
      .filter(v => !!v)
      .join('\n')
      .split(blockEnd)
      .filter(v => !!v)
      .join('\n');
    text = text.replace(/\n{2,}/g, '\n\n');
    // not all tags were removed above. Remove all remaining tags
    // eslint-disable-next-line @typescript-eslint/naming-convention
    text = DOMPurify.sanitize(text, { ALLOWED_TAGS: [] });
    if (trim) {
      text = text.trim();
    } else if (text.startsWith(beginPadding) && text.endsWith(endPadding)) {
      text = text.slice(beginPadding.length, -endPadding.length || undefined);
    } else {
      throw Error('Unexpected failure in htmlSanitizeAndStripAllTags: missing padding');
    }
    if (outputNl !== '\n') {
      text = text.replace(/\n/g, outputNl);
    }
    return text;
  };

  public static escape = (str: string) => {
    return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\//g, '&#x2F;');
  };

  public static stripEmojis = (str: string) => {
    return str.replace(Xss.EMOJI_REGEX, (_match, asciiEmojiComponent: string | undefined) => asciiEmojiComponent ?? '');
  };

  public static htmlUnescape = (str: string) => {
    // the &nbsp; at the end is replaced with an actual NBSP character, not a space character. IDE won't show you the difference. Do not change.
    return str
      .replace(/&nbsp;/g, ' ')
      .replace(/&#x2F;/g, '/')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&');
  };

  // prettier-ignore
  public static replaceElementDANGEROUSLY = (el: Element, safeHtml: string) => { // xss-dangerous-function
    el.outerHTML = safeHtml; // xss-dangerous-function
  };

  // prettier-ignore
  public static setElementContentDANGEROUSLY = (el: Element, safeHtml: string) => { // xss-dangerous-function
    el.innerHTML = safeHtml; // xss-dangerous-function
  };

  private static throwIfNotSupported = () => {
    if (!DOMPurify.isSupported) {
      throw new Error('Your browser is not supported. Please use Firefox, Chrome or Edge.');
    }
  };

  // Function-based margins (calc/min/max/clamp/var/...) can resolve to a negative
  // length depending on layout, e.g. calc(1% - 200px), so none of them are safe to keep.
  private static isUnsafeMargin = (property: string, value: string): boolean =>
    property.toLowerCase().startsWith('margin') && (Xss.NEGATIVE_CSS_LENGTH.test(value) || value.includes('('));

  /**
   * Sanitize a CSS style string by keeping only explicitly allowed properties.
   * Uses the browser's native CSS parser for robustness (handles comments,
   * escape sequences, shorthand, vendor prefixes, etc.).
   */
  private static sanitizeCssStyle = (css: string): string => {
    if (!css || typeof document === 'undefined') {
      return '';
    }
    const style = document.createElement('span').style;
    style.cssText = css;
    for (const property of Array.from(style)) {
      const lower = property.toLowerCase();
      const value = style.getPropertyValue(property).trim();
      if (!this.ALLOWED_EMAIL_CSS_PROPERTIES.has(lower) || !value || this.isUnsafeMargin(property, value)) {
        style.removeProperty(property);
      }
    }
    return style.cssText;
  };

  // prettier-ignore
  private static purgeDangerousCss = (css: string): string => { // xss-none
    if (!css || typeof document === 'undefined') {
      return css;
    }
    const style = document.createElement('span').style;
    style.cssText = css;
    for (const property of Array.from(style)) {
      const lower = property.toLowerCase();
      const value = style.getPropertyValue(property).trim().toLowerCase();
      if (lower === 'position' && (['fixed', 'absolute', 'sticky'].includes(value) || value.includes('var('))) {
        style.removeProperty(property);
      } else if (
        this.isUnsafeMargin(property, value) ||
        this.DANGEROUS_CSS_PROPERTIES.has(lower) || // xss-none
        lower === 'backdrop-filter' ||
        lower.startsWith('mask') ||
        lower.startsWith('-webkit-mask')
      ) {
        style.removeProperty(property);
      }
    }
    return style.cssText;
  };

  private static isHttpUrl = (href: string): boolean => {
    try {
      const url = new URL(href);
      return url.protocol === 'http:' || url.protocol === 'https:';
    } catch {
      return false;
    }
  };

  /**
   * allow href links that have same origin as our extension + cid + inline image
   */
  private static sanitizeHrefRegexp = () => {
    if (typeof Xss.HREF_REGEX_CACHE === 'undefined') {
      Xss.HREF_REGEX_CACHE = new RegExp(
        `^(?:(http|https|cid):|data:image/|${Str.regexEscape(chrome.runtime.getURL('/'))}|[^a-z]|[a-z+.\\-]+(?:[^a-z+.\\-:]|$))`,
        'i'
      );
    }
    return Xss.HREF_REGEX_CACHE;
  };
}

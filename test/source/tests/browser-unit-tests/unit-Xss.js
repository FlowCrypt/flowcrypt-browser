/* ©️ 2016 - present FlowCrypt a.s. Limitations apply. Contact human@flowcrypt.com */

/**
 * These tests use JavaScript instead of TypeScript to avoid dealing with types in cross-environment setup.
 * (tests are injected from NodeJS through puppeteer into a browser environment)
 * While this makes them less convenient to write, the result is more flexible.
 *
 * Import your lib to `ci_unit_test.ts` to resolve `ReferenceError: SomeClass is not defined`
 *
 * Each test must return "pass" to pass. To reject, throw an Error.
 *
 * Each test must start with one of (depending on which flavors you want it to run):
 *  - BROWSER_UNIT_TEST_NAME(`some test name`);
 *  - BROWSER_UNIT_TEST_NAME(`some test name`).enterprise;
 *  - BROWSER_UNIT_TEST_NAME(`some test name`).consumer;
 *
 * This is not a JavaScript file. It's a text file that gets parsed, split into chunks, and
 *    parts of it executed as javascript. The structure is very rigid. The only flexible place is inside
 *    the async functions. For the rest, do not change the structure or our parser will get confused.
 *    Do not put any code whatsoever outside of the async functions.
 */

BROWSER_UNIT_TEST_NAME(`Xss.htmlSanitizeAndStripAllTags preserves leading tabs`);
(async () => {
  const html = '<pre>\tA\nB\tC<script>Script 1 \n 1</script>&amp; &quot; &#39; &lt;script&gt;Script \t 2 \n 2&lt;&#x2F;script&gt; \n \tD</pre>';
  const expectedPreText = `\tA\nB\tC& " ' <script>Script \t 2 \n 2</script> \n \tD`;
  {
    const text1 = Xss.htmlUnescape(Xss.htmlSanitizeAndStripAllTags(html, '\n', false));
    const expectedText1 = expectedPreText;
    if (text1 !== expectedText1) {
      throw Error(`With a single <pre> element expected "${expectedText1}" but got "${text1}" instead`);
    }
  }
  {
    // PRE wrapped in tabs
    const text2 = Xss.htmlUnescape(Xss.htmlSanitizeAndStripAllTags(`\t${html}\t`, '\n', false));
    const expectedText2 = `\t\n${expectedPreText}\n\t`; // a text preceding or following a tag also adds \n in place of the tag
    if (text2 !== expectedText2) {
      throw Error(`With a <pre> element wrapped in tabs expected "${expectedText2}" but got "${text2}" instead`);
    }
  }
  {
    // tabs and <br>
    const text3 = Xss.htmlUnescape(Xss.htmlSanitizeAndStripAllTags('\tline 1<br>\t\tline 2', '\n', false));
    const expectedText3 = '\tline 1\n\t\tline 2'; // preserve tabs and replace <br> with \n
    if (text3 !== expectedText3) {
      throw Error(`With tabs and <br> expected "${expectedText3}" but got "${text3}" instead`);
    }
  }
  return 'pass';
})();

BROWSER_UNIT_TEST_NAME(`Xss.htmlSanitizeKeepBasicTags strips image-set() CSS tracking`);
(async () => {
  const dirty = `<div style="background-image: image-set(&quot;https://attacker.example/track.png&quot; 1x)">message body</div>`;
  const clean = Xss.htmlSanitizeKeepBasicTags(dirty, 'IMG-KEEP');
  if (/image-set/i.test(clean)) {
    throw Error(`image-set() was not stripped from sanitized HTML: ${clean}`);
  }
  return 'pass';
})();

BROWSER_UNIT_TEST_NAME(`Xss.htmlSanitizeKeepBasicTags strips -webkit-image-set() CSS tracking`);
(async () => {
  const dirty = `<div style="background-image: -webkit-image-set(url(&quot;https://attacker.example/track.png&quot;) 1x)">message body</div>`;
  const clean = Xss.htmlSanitizeKeepBasicTags(dirty, 'IMG-KEEP');
  if (/-webkit-image-set/i.test(clean)) {
    throw Error(`-webkit-image-set() was not stripped from sanitized HTML: ${clean}`);
  }
  return 'pass';
})();

BROWSER_UNIT_TEST_NAME(`Xss.htmlSanitizeKeepBasicTags strips url() in CSS`);
(async () => {
  const dirty = `<div style="background-image: url('https://attacker.example/track.png')">message body</div>`;
  const clean = Xss.htmlSanitizeKeepBasicTags(dirty, 'IMG-KEEP');
  if (/url\(/i.test(clean)) {
    throw Error(`url() was not stripped from sanitized HTML: ${clean}`);
  }
  return 'pass';
})();

BROWSER_UNIT_TEST_NAME(`Xss.htmlSanitizeKeepBasicTags strips srcset attribute from img`);
(async () => {
  const dirty = `<img src="cid:test-image" srcset="https://accounts.google.com/Logout?me.png 1x, https://attacker.example/track.png 2x" width="200" height="100">`;
  const clean = Xss.htmlSanitizeKeepBasicTags(dirty, 'IMG-KEEP');
  if (/srcset/i.test(clean)) {
    throw Error(`srcset was not stripped from sanitized HTML: ${clean}`);
  }
  if (!/src="cid:test-image"/.test(clean)) {
    throw Error(`expected cid src to be preserved, got: ${clean}`);
  }
  return 'pass';
})();

BROWSER_UNIT_TEST_NAME(`Xss.htmlSanitize (used for CID replacement) strips srcset attribute from img`);
(async () => {
  const dirty = `<img src="cid:test-image" srcset="https://accounts.google.com/Logout?me.png 1x" alt="inline">`;
  const clean = Xss.htmlSanitize(dirty);
  if (/srcset/i.test(clean)) {
    throw Error(`srcset was not stripped from sanitized HTML: ${clean}`);
  }
  if (!/src="cid:test-image"/.test(clean)) {
    throw Error(`expected cid src to be preserved, got: ${clean}`);
  }
  return 'pass';
})();

BROWSER_UNIT_TEST_NAME(`Xss.htmlSanitizeKeepBasicTags keeps srcset-less inline images and gates remote src`);
(async () => {
  const dirty = `<img src="https://attacker.example/track.png" srcset="https://attacker.example/track2.png 1x">`;
  const clean = Xss.htmlSanitizeKeepBasicTags(dirty, 'IMG-KEEP');
  if (/srcset/i.test(clean)) {
    throw Error(`srcset was not stripped from sanitized HTML: ${clean}`);
  }
  if (!/remote_image_container/.test(clean)) {
    throw Error(`expected remote src to be replaced with remote_image_container, got: ${clean}`);
  }
  return 'pass';
})();

BROWSER_UNIT_TEST_NAME(`pgp badges stay above message content`);
(async () => {
  const stylesheet = document.createElement('link');
  stylesheet.rel = 'stylesheet';
  stylesheet.href = chrome.runtime.getURL('/css/cryptup.css');
  document.head.appendChild(stylesheet);
  await new Promise(resolve => stylesheet.addEventListener('load', () => resolve(), { once: true }));
  const badge = document.createElement('div');
  badge.className = 'pgp_badge';
  document.body.appendChild(badge);
  const style = window.getComputedStyle(badge);
  if (style.position !== 'relative' || style.zIndex !== '1') {
    throw Error(`pgp badge is not protected by its stacking order: position=${style.position}, z-index=${style.zIndex}`);
  }
  badge.remove();
  const messageContent = document.createElement('div');
  messageContent.id = 'pgp_block';
  document.body.appendChild(messageContent);
  const messageContentStyle = window.getComputedStyle(messageContent);
  if (messageContentStyle.isolation !== 'isolate') {
    throw Error(`pgp message content is not isolated: isolation=${messageContentStyle.isolation}`);
  }
  messageContent.remove();
  stylesheet.remove();
  return 'pass';
})();

BROWSER_UNIT_TEST_NAME(`Xss.htmlSanitizeKeepBasicTags strips negative margins`);
(async () => {
  const hasNegativeMargin = html => {
    for (const [, style] of html.matchAll(/style="([^"]*)"/g)) {
      for (const decl of style.split(';')) {
        const parts = decl.split(':');
        if (parts[0].trim().toLowerCase().startsWith('margin') && /(?:^|\s|\()-[\d.]/.test(parts.slice(1).join(':'))) {
          return true;
        }
      }
    }
    return false;
  };
  const retainedMargins = html => {
    const retained = [];
    for (const [, style] of html.matchAll(/style="([^"]*)"/g)) {
      for (const decl of style.split(';')) {
        if (decl.split(':')[0].trim().toLowerCase().startsWith('margin')) {
          retained.push(decl.trim());
        }
      }
    }
    return retained;
  };
  const negativePayloads = [
    `<div style="margin-top:-33px;margin-bottom:0"><b style="margin-left:72px;background-color:#31a217">signed</b></div>`,
    `<b style="margin:-1px 0 0 72px">signed</b>`,
    `<b style="margin-top:-2em!important">signed</b>`,
    `<b style="margin-top:calc(-33px + 1px)">signed</b>`,
    `<b style="margin-top:var(--m, -33px)">signed</b>`,
    `<b style="margin-block-start:-33px">signed</b>`,
  ];
  for (const dirty of negativePayloads) {
    const clean = Xss.htmlSanitizeKeepBasicTags(dirty, 'IMG-KEEP');
    if (hasNegativeMargin(clean)) {
      throw Error(`negative margin survived sanitization: ${clean}`);
    }
  }
  const functionPayloads = [
    `<b style="margin-top:calc(1% - 200px)">signed</b>`,
    `<b style="margin-top:clamp(0px, 1% - 200px, 10px)">signed</b>`,
    `<b style="margin-top:min(1%, -200px)">signed</b>`,
    `<b style="margin-top:max(-200px, 1%)">signed</b>`,
    `<b style="margin:calc(1% - 200px) 0 0 0">signed</b>`,
  ];
  for (const dirty of functionPayloads) {
    const clean = Xss.htmlSanitizeKeepBasicTags(dirty, 'IMG-KEEP');
    const retained = retainedMargins(clean);
    if (retained.some(decl => decl.includes('('))) {
      throw Error(`function-based margin survived sanitization: ${clean} (${retained.join(', ')})`);
    }
  }
  const safe = Xss.htmlSanitizeKeepBasicTags(`<b style="margin-top:12px;margin-left:40px;margin-right:2em">safe</b>`, 'IMG-KEEP');
  if (!/margin-top:\s*12px/.test(safe) || !/margin-left:\s*40px/.test(safe) || !/margin-right:\s*2em/.test(safe) || hasNegativeMargin(safe)) {
    throw Error(`valid margins were altered: ${safe}`);
  }
  const positiveCalc = Xss.htmlSanitizeKeepBasicTags(`<b style="margin-left:calc(100% - 40px);color:green">safe</b>`, 'IMG-KEEP');
  if (retainedMargins(positiveCalc).length) {
    throw Error(`function-based margin survived sanitization: ${positiveCalc}`);
  }
  return 'pass';
})();

BROWSER_UNIT_TEST_NAME(`Xss.htmlSanitize strips negative margins and displacement offsets`);
(async () => {
  const negative = Xss.htmlSanitize(`<b style="position:relative;z-index:-1;margin-top:-33px;color:green">signed</b>`);
  if (/margin-top/.test(negative)) {
    throw Error(`negative margin survived sanitization: ${negative}`);
  }
  const customProp = Xss.htmlSanitize(`<b style="margin-top:var(--m);--m:-33px;color:green">signed</b>`);
  if (/margin-top|var\(--m\)/.test(customProp)) {
    throw Error(`var() margin survived sanitization: ${customProp}`);
  }
  const offsets = Xss.htmlSanitize(`<b style="position:relative;top:-100px;left:72px;color:green">signed</b>`);
  if (/(?:^|[;\s])(?:top|right|bottom|left|inset)\s*:/.test(offsets)) {
    throw Error(`displacement offset survived sanitization: ${offsets}`);
  }
  const functionPayloads = [
    `<b style="margin-top:calc(1% - 200px)">signed</b>`,
    `<b style="margin-top:clamp(0px, 1% - 200px, 10px)">signed</b>`,
    `<b style="margin-top:min(1%, -200px)">signed</b>`,
    `<b style="margin-top:max(-200px, 1%)">signed</b>`,
  ];
  for (const dirty of functionPayloads) {
    const clean = Xss.htmlSanitize(dirty);
    if (/margin-(?:top|right|bottom|left|block-start|block-end|inline-start|inline-end)\s*:/.test(clean)) {
      throw Error(`function-based margin survived sanitization: ${clean}`);
    }
  }
  const transforms = Xss.htmlSanitize(`<b style="translate:0 -200px;rotate:45deg;scale:2;offset:10px;offset-path:path('M0 0 L10 0');offset-distance:50%;offset-rotate:45deg;color:green">signed</b>`);
  if (/(?:^|[;\s])(?:translate|rotate|scale|offset|offset-path|offset-distance|offset-rotate|offset-anchor|offset-position)\s*:/.test(transforms)) {
    throw Error(`transform/offset displacement survived sanitization: ${transforms}`);
  }
  if (!/color:\s*green/.test(negative) || !/color:\s*green/.test(customProp) || !/color:\s*green/.test(offsets) || !/color:\s*green/.test(transforms)) {
    throw Error(`safe color was removed`);
  }
  return 'pass';
})();

BROWSER_UNIT_TEST_NAME(`Xss.htmlSanitizeKeepBasicTags rejects encoded logout image paths`);
(async () => {
  const urls = [
    'https://accounts.google.com/%4Cogout',
    'https://accounts.google.com/%6Cogout',
    'https://accounts.google.com/%73ignout',
    'https://accounts.google.com/%256cogout',
    'https://accounts.google.com/%zzlogout',
  ];
  for (const url of urls) {
    const clean = Xss.htmlSanitizeKeepBasicTags(`<img src="${url}">`, 'IMG-KEEP');
    if (/remote_image_container|<img/i.test(clean)) {
      throw Error(`encoded logout image path was not removed: ${clean}`);
    }
  }
  return 'pass';
})();

BROWSER_UNIT_TEST_NAME(`Xss keeps only http(s) links in message HTML while preserving extension UI links and images`);
(async () => {
  const extensionId = chrome.runtime.id;
  const externalHref = 'https://example.com/external';
  const dirty = [
    `<p>`,
    `<a href="${externalHref}">external</a>`,
    `<a href="chrome-extension://${extensionId}/chrome/settings/modules/change_passphrase.htm">extension</a>`,
    `<a href="/chrome/settings/modules/change_passphrase.htm">root-relative</a>`,
    `<a href="//example.com/scheme-relative">scheme-relative</a>`,
    `</p>`,
  ].join('');
  const container = document.createElement('div');
  container.innerHTML = Xss.htmlSanitizeKeepBasicTags(dirty, 'IMG-KEEP');
  const hrefFor = label => {
    const link = Array.from(container.querySelectorAll('a')).find(a => a.textContent === label);
    return link ? link.getAttribute('href') : undefined;
  };
  if (hrefFor('external') !== externalHref) {
    throw Error(`safe external link was not retained: ${container.innerHTML}`);
  }
  for (const label of ['extension', 'root-relative', 'scheme-relative']) {
    if (hrefFor(label)) {
      throw Error(`${label} link was not stripped from message HTML: ${container.innerHTML}`);
    }
  }
  const retryHtml = Xss.htmlSanitize(`<div>${Ui.retryLink()}</div>`);
  const retryContainer = document.createElement('div');
  retryContainer.innerHTML = retryHtml;
  if (!retryContainer.querySelector('a')?.getAttribute('href')) {
    throw Error(`retry link href was stripped from internal UI: ${retryHtml}`);
  }
  const spinnerHtml = Xss.htmlSanitize(Ui.spinner('green'));
  const spinnerContainer = document.createElement('div');
  spinnerContainer.innerHTML = spinnerHtml;
  if (!spinnerContainer.querySelector('img')?.getAttribute('src')) {
    throw Error(`spinner image src was stripped from internal UI: ${spinnerHtml}`);
  }
  return 'pass';
})();

BROWSER_UNIT_TEST_NAME(`debug API page escapes URL query param instead of rendering HTML`);
(async () => {
  const acctEmail = `<h2>diagnostic-marker</h2><button>action</button>`;
  const iframe = document.createElement('iframe');
  const loaded = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Timed out waiting for debug API page')), 5000);
    const check = () => {
      const doc = iframe.contentDocument;
      if (doc?.querySelector('#content [data-test="container-pre"]')) {
        clearTimeout(timeout);
        resolve();
        return;
      }
      setTimeout(check, 50);
    };
    iframe.addEventListener('load', check, { once: true });
  });
  iframe.src = chrome.runtime.getURL(
    `chrome/settings/modules/debug_api.htm?acctEmail=${encodeURIComponent(acctEmail)}&which=local_store`
  );
  document.body.appendChild(iframe);
  try {
    await loaded;
    const content = iframe.contentDocument.getElementById('content');
    if (!content) {
      throw Error('debug API page content container missing');
    }
    if (content.querySelector('h2, button')) {
      throw Error(`debug API page rendered query param as HTML: ${content.innerHTML}`);
    }
    if (!content.textContent.includes(acctEmail)) {
      throw Error(`debug API page did not display escaped query param: ${content.textContent}`);
    }
  } finally {
    iframe.remove();
  }
  return 'pass';
})();

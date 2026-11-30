// Adapted from the MIT-licensed Sentinel VM adapter in the user-provided
// gpt-outlook-register workspace. This process never performs network I/O;
// Python owns the authenticated curl_cffi session and supplies the challenge.
const EXPOSE_PATCH = 'return o?r?.[n(63)]?ce({so:o,c:r[n(63)]},t):o:null},t.token=ye,t}({});';
const EXPOSE_REPLACEMENT =
  'return o?r?.[n(63)]?ce({so:o,c:r[n(63)]},t):o:null},t.token=ye,t.__debug_n=_n,t.__debug_bindProof=D,t}({});';
const INSTANCE_PATCH = 'var P=new _;';
const INSTANCE_REPLACEMENT = 'var P=new _;globalThis.__debugP=P;';
const SDK_GLOBAL_PATCH = 'var SentinelSDK=';
const SDK_GLOBAL_REPLACEMENT = 'globalThis.SentinelSDK=';
const CURRENT_EXPOSE_PATCH = 't.token=Ie,t}({});';
const CURRENT_EXPOSE_REPLACEMENT = 't.token=Ie,t.__debug_n=Pn,t}({});';

function bytesToBase64(bytes) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let output = '';
  let index = 0;
  while (index < bytes.length) {
    const first = bytes[index++] || 0;
    const second = bytes[index++] || 0;
    const third = bytes[index++] || 0;
    const value = (first << 16) | (second << 8) | third;
    output += chars[(value >> 18) & 63];
    output += chars[(value >> 12) & 63];
    output += index - 2 < bytes.length ? chars[(value >> 6) & 63] : '=';
    output += index - 1 < bytes.length ? chars[value & 63] : '=';
  }
  return output;
}

function base64ToBytes(value) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const clean = String(value || '').replace(/[^A-Za-z0-9+/=]/g, '');
  const bytes = [];
  for (let index = 0; index < clean.length; index += 4) {
    const first = chars.indexOf(clean[index]);
    const second = chars.indexOf(clean[index + 1]);
    const third = chars.indexOf(clean[index + 2]);
    const fourth = chars.indexOf(clean[index + 3]);
    const decoded =
      ((first & 63) << 18) |
      ((second & 63) << 12) |
      (((third < 0 ? 0 : third) & 63) << 6) |
      ((fourth < 0 ? 0 : fourth) & 63);
    bytes.push((decoded >> 16) & 255);
    if (clean[index + 2] !== '=') bytes.push((decoded >> 8) & 255);
    if (clean[index + 3] !== '=') bytes.push(decoded & 255);
  }
  return bytes;
}

function createStorage() {
  const values = new Map();
  return {
    get length() {
      return values.size;
    },
    clear() {
      values.clear();
    },
    getItem(key) {
      return values.has(String(key)) ? values.get(String(key)) : null;
    },
    setItem(key, value) {
      values.set(String(key), String(value));
    },
    removeItem(key) {
      values.delete(String(key));
    },
  };
}

function createElement(tagName) {
  const tag = String(tagName || 'div').toLowerCase();
  return {
    nodeType: 1,
    tagName: tag.toUpperCase(),
    nodeName: tag.toUpperCase(),
    style: {},
    children: [],
    src: '',
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    removeChild(child) {
      this.children = this.children.filter((item) => item !== child);
      return child;
    },
    setAttribute() {},
    getAttribute() {
      return null;
    },
    addEventListener() {},
    removeEventListener() {},
    getBoundingClientRect() {
      return { x: 0, y: 0, width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0 };
    },
  };
}

function installRuntime(payload) {
  // ★ flow → 页面(referrer / document.URL 用)。
  //
  //   注意:这里**不能**动 `window.location`。sdk.js 用
  //     `new URL('ping', <sdk base>).origin === window.location.origin`
  //   判断"是否在自己的 origin 上运行",而 sdk base 由 document.currentScript.src
  //   推导(见 sdk.js 的 Vn)。我们把 currentScript.src 报成
  //   `chatgpt.com/sentinel/<ver>/sdk.js` ⇒ base 的 origin 就是 chatgpt.com,
  //   所以 location.origin 必须保持 `https://chatgpt.com`,否则该判断翻转,
  //   SDK 会走另一条分支(性能观测路径)。
  //
  //   `document.referrer` 是另一回事:它描述"从哪个页面跳到注册页",
  //   真实浏览器在 create-account/password 上提交时 referrer 就是 create-account。
  //
  //   ⚠️ 这两个 const **必须**定义在下面的 document 字面量之前。原先它们写在
  //      函数尾部,而 document 字面量在函数开头就求值 `referrer: pageReferrer`,
  //      于是每次都抛
  //          ReferenceError: Cannot access 'pageReferrer' before initialization
  //      (const 的 temporal dead zone)。Node VM 里这个异常被 catch 成
  //      "Sentinel VM fallback",对上层表现为 official_sentinel_sdk_unavailable
  //      —— 整个协议注册第一步就挂,且 `node --check` 查不出来(语法合法)。
  const FLOW_REFERRERS = {
    authorize_continue: 'https://auth.openai.com/create-account',
    username_password_create: 'https://auth.openai.com/create-account',
    oauth_create_account: 'https://auth.openai.com/email-verification',
    password_verify: 'https://auth.openai.com/log-in',
  };
  const flowName = String(payload.flow || '');
  const pageReferrer = String(
    payload.page_referrer || FLOW_REFERRERS[flowName] || 'https://chatgpt.com/'
  );
  const screen = {
    width: Number(payload.screen_width || 1366),
    height: Number(payload.screen_height || 768),
    availWidth: Number(payload.screen_width || 1366),
    availHeight: Number(payload.screen_height || 768),
    colorDepth: 24,
    pixelDepth: 24,
  };
  const scripts = [];
  const documentElement = createElement('html');
  documentElement.clientWidth = screen.width;
  documentElement.clientHeight = screen.height;
  const document = {
    readyState: 'complete',
    hidden: false,
    visibilityState: 'visible',
    referrer: pageReferrer,
    URL: String(payload.frame_url || 'https://chatgpt.com/backend-api/sentinel/frame.html'),
    cookie: `oai-did=${encodeURIComponent(payload.device_id || '')}`,
    scripts,
    currentScript: {
      src: String(payload.sdk_url || 'https://chatgpt.com/sentinel/sdk.js'),
      getAttribute() {
        return null;
      },
    },
    documentElement,
    body: createElement('body'),
    head: createElement('head'),
    createElement(tag) {
      const element = createElement(tag);
      if (String(tag).toLowerCase() === 'script') scripts.push(element);
      return element;
    },
    createElementNS(_namespace, tag) {
      return this.createElement(tag);
    },
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
    getElementById() {
      return null;
    },
    getElementsByTagName() {
      return [];
    },
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() {
      return true;
    },
  };
  scripts.push(document.currentScript);

  // A page's performance.now() counts from performance.timeOrigin, and both
  // reach the token.  Returning a constant made every single registration carry
  // the same 12345.67 ms next to a timeOrigin fixed in March 2024, which is a
  // standing oddity an anti-fraud check can key on.  The pair is now real and
  // mutually consistent: timeOrigin is when this VM run started, and now() is
  // the elapsed time since -- exactly the relationship a browser reports.
  const TIME_ORIGIN = Number(payload.time_origin) || Date.now();
  const performance = {
    now: () => Date.now() - TIME_ORIGIN,
    timeOrigin: TIME_ORIGIN,
    memory: { jsHeapSizeLimit: Number(payload.js_heap_size_limit || 4294967296) },
  };

  // A real browser's TextEncoder emits UTF-8.  The previous version masked each
  // code unit with 255, which turned the localised time zone name the SDK reads
  // out of Date().toString() into one byte per character -- six bytes where a
  // browser sends seventeen for "Giờ Đông Dương".  The SDK does use this class
  // (a strict btoa changes nothing), so the truncation reached the token.
  function utf8Encode(value) {
    const text = String(value === undefined || value === null ? '' : value);
    const bytes = [];
    for (let index = 0; index < text.length; index += 1) {
      let code = text.charCodeAt(index);
      if (code >= 0xd800 && code <= 0xdbff && index + 1 < text.length) {
        const next = text.charCodeAt(index + 1);
        if (next >= 0xdc00 && next <= 0xdfff) {
          code = 0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00);
          index += 1;
        } else {
          code = 0xfffd;
        }
      } else if (code >= 0xdc00 && code <= 0xdfff) {
        code = 0xfffd;
      }
      if (code < 0x80) {
        bytes.push(code);
      } else if (code < 0x800) {
        bytes.push(0xc0 | (code >> 6), 0x80 | (code & 63));
      } else if (code < 0x10000) {
        bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63));
      } else {
        bytes.push(
          0xf0 | (code >> 18),
          0x80 | ((code >> 12) & 63),
          0x80 | ((code >> 6) & 63),
          0x80 | (code & 63),
        );
      }
    }
    return new Uint8Array(bytes);
  }

  function utf8Decode(value) {
    if (!value) return '';
    const bytes = value instanceof Uint8Array
      ? value
      : new Uint8Array(Array.from(value, (item) => Number(item) & 255));
    let output = '';
    let index = 0;
    while (index < bytes.length) {
      const first = bytes[index];
      let code = 0;
      let size = 0;
      if (first < 0x80) {
        code = first;
        size = 1;
      } else if ((first & 0xe0) === 0xc0) {
        code = first & 0x1f;
        size = 2;
      } else if ((first & 0xf0) === 0xe0) {
        code = first & 0x0f;
        size = 3;
      } else if ((first & 0xf8) === 0xf0) {
        code = first & 0x07;
        size = 4;
      } else {
        output += '\ufffd';
        index += 1;
        continue;
      }
      if (index + size > bytes.length) {
        output += '\ufffd';
        index += 1;
        continue;
      }
      let valid = true;
      for (let step = 1; step < size; step += 1) {
        const next = bytes[index + step];
        if ((next & 0xc0) !== 0x80) {
          valid = false;
          break;
        }
        code = (code << 6) | (next & 0x3f);
      }
      if (!valid) {
        output += '\ufffd';
        index += 1;
        continue;
      }
      index += size;
      if (code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) {
        output += '\ufffd';
      } else if (code < 0x10000) {
        output += String.fromCharCode(code);
      } else {
        const shifted = code - 0x10000;
        output += String.fromCharCode(0xd800 + (shifted >> 10), 0xdc00 + (shifted & 0x3ff));
      }
    }
    return output;
  }

  class TextEncoderPolyfill {
    encode(text) {
      return utf8Encode(text);
    }
  }

  class TextDecoderPolyfill {
    decode(input) {
      return utf8Decode(input);
    }
  }

  class URLSearchParamsPolyfill {
    constructor(search) {
      this.pairs = [];
      const source = String(search || '').replace(/^\?/, '');
      if (!source) return;
      for (const part of source.split('&')) {
        if (!part) continue;
        const separator = part.indexOf('=');
        this.pairs.push(
          separator < 0
            ? [decodeURIComponent(part), '']
            : [decodeURIComponent(part.slice(0, separator)), decodeURIComponent(part.slice(separator + 1))],
        );
      }
    }
    keys() {
      return this.pairs.map((pair) => pair[0])[Symbol.iterator]();
    }
  }

  class URLPolyfill {
    constructor(input, base) {
      const raw = String(input || '');
      this.href = /^https?:\/\//i.test(raw)
        ? raw
        : `${String(base || 'https://auth.openai.com/').replace(/\/$/, '')}/${raw.replace(/^\//, '')}`;
      const match = this.href.match(/^(https?:)\/\/([^/]+)(\/[^?#]*)?(\?[^#]*)?(#.*)?$/i);
      this.protocol = match ? match[1] : 'https:';
      this.host = match ? match[2] : 'auth.openai.com';
      this.hostname = this.host;
      this.pathname = match && match[3] ? match[3] : '/';
      this.search = match && match[4] ? match[4] : '';
      this.hash = match && match[5] ? match[5] : '';
      this.origin = `${this.protocol}//${this.host}`;
    }
    toString() {
      return this.href;
    }
  }

  globalThis.window = globalThis;
  globalThis.self = globalThis;
  globalThis.top = globalThis;
  globalThis.parent = globalThis;
  globalThis.document = document;
  const navigatorValue = {
    userAgent: String(payload.user_agent || 'Mozilla/5.0'),
    appCodeName: 'Mozilla',
    appName: 'Netscape',
    product: 'Gecko',
    productSub: '20030107',
    language: String(payload.language || 'ja-JP'),
    languages: Array.isArray(payload.languages) ? payload.languages : ['ja-JP', 'ja'],
    hardwareConcurrency: Number(payload.hardware_concurrency || 12),
    // The browser path injects both of these from the same region table;
    // leaving them out made the VM announce a different device than the
    // browser the very same account was registered with.
    deviceMemory: Number(payload.device_memory || 8),
    maxTouchPoints: Number(payload.max_touch_points || 0),
    platform: /Macintosh|Mac OS X/i.test(String(payload.user_agent || '')) ? 'MacIntel' : 'Win32',
    vendor: 'Google Inc.',
    webdriver: false,
  };
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    enumerable: true,
    value: navigatorValue,
  });
  globalThis.location = {
    href: String(payload.frame_url || 'https://chatgpt.com/backend-api/sentinel/frame.html'),
    origin: 'https://chatgpt.com',
    pathname: '/backend-api/sentinel/frame.html',
    search: String(payload.frame_url || '').includes('?')
      ? `?${String(payload.frame_url).split('?').slice(1).join('?')}`
      : '',
  };
  globalThis.screen = screen;
  globalThis.performance = performance;
  globalThis.localStorage = createStorage();
  globalThis.sessionStorage = createStorage();
  globalThis.__sentinel_init_pending = [];
  globalThis.__sentinel_token_pending = [];
  globalThis.setTimeout = (callback) => {
    if (typeof callback === 'function') callback();
    return 1;
  };
  globalThis.clearTimeout = () => {};
  globalThis.setInterval = () => 1;
  globalThis.clearInterval = () => {};
  globalThis.requestIdleCallback = (callback) => {
    if (typeof callback === 'function') callback({ didTimeout: false, timeRemaining: () => 50 });
    return 1;
  };
  globalThis.cancelIdleCallback = () => {};
  globalThis.addEventListener = () => {};
  globalThis.removeEventListener = () => {};
  globalThis.dispatchEvent = () => true;
  globalThis.postMessage = () => {};
  // ``Date.prototype.toString()`` localises its parenthesised zone name with
  // the *host* default locale, which V8 takes from the Windows display
  // language and which LC_ALL cannot override.  On this machine that is zh-CN,
  // so a token built for a Vietnamese or Japanese exit announced 中南半岛时间 /
  // 日本标准时间 -- a Chinese name behind a Vietnamese proxy.  The region's own
  // ICU name is supplied by Python, and the offset still comes from the TZ the
  // child process was started with, so only the name is replaced.
  const ZONE_NAME = String(payload.zone_name || '');
  const ZONE_OFFSET = Number(payload.zone_offset_east);
  if (ZONE_NAME && Number.isFinite(ZONE_OFFSET)) {
    const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const pad2 = (value) => (value < 10 ? `0${value}` : String(value));
    const absolute = Math.abs(ZONE_OFFSET);
    const ZONE_TEXT = `GMT${ZONE_OFFSET < 0 ? '-' : '+'}${pad2(Math.floor(absolute / 60))}${pad2(absolute % 60)} (${ZONE_NAME})`;
    const shifted = (value) => new Date(Number(value) + ZONE_OFFSET * 60000);
    Date.prototype.toDateString = function toDateString() {
      if (!Number.isFinite(Number(this))) return 'Invalid Date';
      const local = shifted(this);
      return `${WEEKDAYS[local.getUTCDay()]} ${MONTHS[local.getUTCMonth()]} ${pad2(local.getUTCDate())} ${local.getUTCFullYear()}`;
    };
    Date.prototype.toTimeString = function toTimeString() {
      if (!Number.isFinite(Number(this))) return 'Invalid Date';
      const local = shifted(this);
      return `${pad2(local.getUTCHours())}:${pad2(local.getUTCMinutes())}:${pad2(local.getUTCSeconds())} ${ZONE_TEXT}`;
    };
    Date.prototype.toString = function toString() {
      if (!Number.isFinite(Number(this))) return 'Invalid Date';
      return `${this.toDateString()} ${this.toTimeString()}`;
    };
  };

  globalThis.atob = (input) => String.fromCharCode(...base64ToBytes(input));
  // Kept deliberately lossy: a real btoa throws InvalidCharacterError above
  // U+00FF, but this shim has always masked instead, and no measured path calls
  // it with non-Latin-1 input (a strict version changes the token byte for
  // byte).  The encoder the SDK does use is TextEncoderPolyfill below.
  globalThis.btoa = (input) => {
    const source = String(input || '');
    return bytesToBase64(Array.from(source, (character) => character.charCodeAt(0) & 255));
  };
  globalThis.TextEncoder = globalThis.TextEncoder || TextEncoderPolyfill;
  globalThis.TextDecoder = globalThis.TextDecoder || TextDecoderPolyfill;
  globalThis.URL = globalThis.URL || URLPolyfill;
  globalThis.URLSearchParams = globalThis.URLSearchParams || URLSearchParamsPolyfill;
  globalThis.Event = globalThis.Event || class Event { constructor(type) { this.type = type; } };
  globalThis.CustomEvent = globalThis.CustomEvent || class CustomEvent extends globalThis.Event {
    constructor(type, init) {
      super(type);
      this.detail = init && Object.prototype.hasOwnProperty.call(init, 'detail') ? init.detail : null;
    }
  };
  globalThis.MessageChannel = globalThis.MessageChannel || class MessageChannel {
    constructor() {
      this.port1 = { postMessage() {}, addEventListener() {}, removeEventListener() {}, start() {}, close() {} };
      this.port2 = { postMessage() {}, addEventListener() {}, removeEventListener() {}, start() {}, close() {} };
    }
  };
  globalThis.matchMedia = globalThis.matchMedia || ((query) => ({
    media: String(query || ''), matches: false, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, dispatchEvent() { return false; },
  }));
  globalThis.getComputedStyle = globalThis.getComputedStyle || (() => ({ getPropertyValue() { return ''; } }));
  globalThis.history = globalThis.history || { length: 1, state: null, back() {}, forward() {}, go() {}, pushState() {}, replaceState() {} };
  globalThis.chrome = globalThis.chrome || { runtime: {}, app: {} };
  globalThis.CSS = globalThis.CSS || { supports() { return true; } };
  globalThis.indexedDB = globalThis.indexedDB || { open() { return { onerror: null, onsuccess: null, onupgradeneeded: null, result: {}, error: null }; }, deleteDatabase() { return {}; } };
  globalThis.fetch = async () => { throw new Error('fetch should not be called'); };
  const cryptoValue = {
    randomUUID: globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function'
      ? globalThis.crypto.randomUUID.bind(globalThis.crypto)
      : undefined,
    getRandomValues(array) {
      for (let index = 0; index < array.length; index += 1) array[index] = Math.floor(Math.random() * 256);
      return array;
    },
  };
  Object.defineProperty(globalThis, 'crypto', {
    configurable: true,
    enumerable: true,
    value: cryptoValue,
  });
}

function loadPatchedSdk(source) {
  let sdk = String(source || '');
  const turnstileMatch = sdk.match(/\.dx\?await ([A-Za-z_$][\w$]*)\(/);
  const bindMatch = sdk.match(/([A-Za-z_$][\w$]*)\(o\[[^\]]+\],o\.cachedProof\)/);
  sdk = sdk.replace(SDK_GLOBAL_PATCH, SDK_GLOBAL_REPLACEMENT);
  sdk = sdk.replace(INSTANCE_PATCH, INSTANCE_REPLACEMENT);
  sdk = sdk.replace(
    /var ([A-Za-z_$][\w$]*)=new ([A-Za-z_$][\w$]*);/g,
    (match, name) =>
      `${match}if(${name}&&typeof ${name}.getRequirementsToken==='function')globalThis.__debugP=${name};`,
  );
  sdk = sdk.replace(EXPOSE_PATCH, EXPOSE_REPLACEMENT);
  sdk = sdk.replace(CURRENT_EXPOSE_PATCH, CURRENT_EXPOSE_REPLACEMENT);
  if (turnstileMatch) {
    sdk = sdk.replace(
      /t\.token=([A-Za-z_$][\w$]*),t}\(\{\}\);/,
      (match, tokenName) => {
        const bindExport = bindMatch ? `,t.__debug_bindProof=${bindMatch[1]}` : '';
        return `t.token=${tokenName},t.__debug_n=${turnstileMatch[1]}${bindExport},t}({});`;
      },
    );
  }
  eval(sdk);
}

async function run(payload, sdkSource) {
  installRuntime(payload);
  loadPatchedSdk(sdkSource);
  if (payload.action === 'requirements') {
    return { request_p: await globalThis.__debugP.getRequirementsToken() };
  }
  if (payload.action === 'solve') {
    const challenge = payload.challenge || {};
    const requestProof = String(payload.request_p || '').trim();
    if (!requestProof) throw new Error('missing request_p');
    const finalProof = await globalThis.__debugP.getEnforcementToken(challenge);
    const dx = challenge.turnstile ? challenge.turnstile.dx : null;
    let turnstile = null;
    if (dx) {
      if (typeof globalThis.SentinelSDK.__debug_bindProof === 'function') {
        globalThis.SentinelSDK.__debug_bindProof(challenge, requestProof);
      }
      turnstile = await globalThis.SentinelSDK.__debug_n(challenge, dx);
    }
    return { final_p: finalProof, t: turnstile };
  }
  throw new Error(`unsupported action: ${payload.action}`);
}

(async () => {
  try {
    const payload = JSON.parse(String(globalThis.__payload_json || '{}'));
    const sdkSource = String(globalThis.__sdk_source || '');
    globalThis.__vm_output_json = JSON.stringify(await run(payload, sdkSource));
  } catch (error) {
    const message = error && error.stack ? String(error.stack) : String(error);
    globalThis.__vm_error = message;
  } finally {
    globalThis.__vm_done = true;
  }
})();

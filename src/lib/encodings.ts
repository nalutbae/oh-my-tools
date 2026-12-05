export type Direction = "encode" | "decode";

export interface EncodingMethod {
  id: string;
  label: string;
  icon: string;
  /** 인코딩 입력 placeholder */
  encodePlaceholder: string;
  /** 디코딩 입력 placeholder */
  decodePlaceholder: string;
  /** 인코딩 결과 예시 (짧은 텍스트) */
  encodeExample: string;
  /** 디코딩 결과 예시 (짧은 텍스트) */
  decodeExample: string;
  /** 안내 문구 */
  description: string;
  encode: (text: string) => string;
  decode: (text: string) => string;
}

export const ERROR_PREFIX = "❌";

function tryCatch(fn: (s: string) => string): (s: string) => string {
  return (s: string) => {
    try {
      return fn(s);
    } catch {
      return `${ERROR_PREFIX} 변환 실패 — 입력이 유효하지 않습니다`;
    }
  };
}

// ── UTF-8 바이트 헬퍼 ──
const utf8 = (s: string) => new TextEncoder().encode(s);
/** 잘못된 UTF-8 바이트열이면 예외를 던집니다. */
const fromUtf8 = (bytes: Uint8Array) => new TextDecoder("utf-8", { fatal: true }).decode(bytes);

function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64.replace(/\s+/g, ""));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

/** 공백으로 구분된 n진수 바이트 문자열을 UTF-8로 해석합니다. */
function parseByteList(s: string, radix: 2 | 16): string {
  const parts = s.trim().split(/[\s,]+/).filter(Boolean);
  const valid = radix === 16 ? /^(0x)?[0-9a-f]{1,2}$/i : /^[01]{1,8}$/;
  const bytes = parts.map((p) => {
    if (!valid.test(p)) throw new Error(`잘못된 값: ${p}`);
    return parseInt(p.replace(/^0x/i, ""), radix);
  });
  return fromUtf8(Uint8Array.from(bytes));
}

function rot13(s: string): string {
  return s.replace(/[a-z]/gi, (c) => {
    const base = c <= "Z" ? 65 : 97;
    return String.fromCharCode(((c.charCodeAt(0) - base + 13) % 26) + base);
  });
}

export const encodingMethods: EncodingMethod[] = [
  {
    id: "url",
    label: "URL 인코딩",
    icon: "🔗",
    encodePlaceholder: "안녕하세요?test=1&q=한글",
    decodePlaceholder: "%EC%95%88%EB%85%95%ED%95%98%EC%84%B8%EC%9A%94%3Ftest%3D1%26q%3D%ED%95%9C%EA%B8%80",
    encodeExample: "안녕하세요 → %EC%95%88%EB%85%95%ED%95%98%EC%84%B8%EC%9A%94",
    decodeExample: "%EC%95%88%EB%85%95 → 안녕",
    description: "URL 인코딩: 특수문자와 한글을 %XX 형태로 변환합니다.",
    encode: tryCatch((s) => encodeURIComponent(s)),
    decode: tryCatch((s) => decodeURIComponent(s.replace(/\+/g, "%20"))),
  },
  {
    id: "url-all",
    label: "URL 인코딩 (전체)",
    icon: "🔗",
    encodePlaceholder: "Hello, 한글!",
    decodePlaceholder: "%48%65%6C%6C%6F%2C%20%ED%95%9C%EA%B8%80%21",
    encodeExample: "Hello → %48%65%6C%6C%6F",
    decodeExample: "%48%65%6C%6C%6F → Hello",
    description: "URL 인코딩 (전체): 모든 문자를 UTF-8 바이트 단위로 %XX 형태로 변환합니다.",
    encode: tryCatch((s) =>
      Array.from(utf8(s), (b) => `%${b.toString(16).padStart(2, "0").toUpperCase()}`).join(""),
    ),
    decode: tryCatch((s) => decodeURIComponent(s)),
  },
  {
    id: "base64",
    label: "Base64",
    icon: "🗜️",
    encodePlaceholder: "안녕하세요, 세상!",
    decodePlaceholder: "7JWI64WK7ZmU7IucLCDshJjsmpDshLg=",
    encodeExample: "안녕 → 7JWI64WK",
    decodeExample: "7JWI64WK → 안녕",
    description: "Base64: 바이너리 데이터를 ASCII 문자열로 인코딩합니다. (UTF-8 기준)",
    encode: tryCatch((s) => bytesToBase64(utf8(s))),
    decode: tryCatch((s) => fromUtf8(base64ToBytes(s))),
  },
  {
    id: "base64url",
    label: "Base64URL",
    icon: "🗜️",
    encodePlaceholder: "안녕하세요, 세상!",
    decodePlaceholder: "7JWI64WK7ZmU7IucLCDshJjsmpDshLg",
    encodeExample: "안녕 → 7JWI64WK",
    decodeExample: "7JWI64WK → 안녕",
    description: "Base64URL: URL에 안전한 Base64 변형입니다. (+ → -, / → _, 패딩 제거)",
    encode: tryCatch((s) => bytesToBase64(utf8(s)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")),
    decode: tryCatch((s) => {
      let t = s.trim().replace(/-/g, "+").replace(/_/g, "/");
      while (t.length % 4) t += "=";
      return fromUtf8(base64ToBytes(t));
    }),
  },
  {
    id: "html",
    label: "HTML Entity",
    icon: "🏷️",
    encodePlaceholder: "<div>안녕 & \"세상\"!</div>",
    decodePlaceholder: "&lt;div&gt;안녕 &amp; &quot;세상&quot;!&lt;/div&gt;",
    encodeExample: "& → &amp;",
    decodeExample: "&amp; → &",
    description: "HTML Entity: 특수문자를 HTML 엔티티로 변환합니다.",
    encode: (s) =>
      s
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#x27;")
        .replace(/\n/g, "&#10;")
        .replace(/\r/g, "&#13;"),
    decode: tryCatch((s) => {
      const el = document.createElement("textarea");
      el.innerHTML = s;
      return el.value;
    }),
  },
  {
    id: "unicode-escape",
    label: "Unicode Escape (JS)",
    icon: "🌐",
    encodePlaceholder: "안녕, 세상! 𠜎",
    decodePlaceholder: "\\uC548\\uB155, \\uC138\\uC0C1! \\u{2070E}",
    encodeExample: "안 → \\uC548",
    decodeExample: "\\uC548 → 안",
    description: "Unicode Escape: 비ASCII 문자를 \\uXXXX 형태로 표현합니다. (BMP 밖 문자는 \\u{XXXXX})",
    encode: (s) =>
      Array.from(s, (c) => {
        const cp = c.codePointAt(0) ?? 0;
        if (cp < 128 && cp >= 32) return c;
        return cp <= 0xffff
          ? `\\u${cp.toString(16).toUpperCase().padStart(4, "0")}`
          : `\\u{${cp.toString(16).toUpperCase()}}`;
      }).join(""),
    decode: tryCatch((s) =>
      s
        .replace(/\\u\{([0-9a-fA-F]+)\}/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
        .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    ),
  },
  {
    id: "hex",
    label: "HEX (16진수)",
    icon: "🔢",
    encodePlaceholder: "안녕",
    decodePlaceholder: "EC 95 88 EB 85 95",
    encodeExample: "안 → EC 95 88",
    decodeExample: "EC 95 88 → 안",
    description: "HEX: 각 문자를 UTF-8 바이트 단위 16진수로 표현합니다.",
    encode: (s) => Array.from(utf8(s), (b) => b.toString(16).padStart(2, "0").toUpperCase()).join(" "),
    decode: tryCatch((s) => parseByteList(s, 16)),
  },
  {
    id: "binary",
    label: "Binary (2진수)",
    icon: "0️⃣",
    encodePlaceholder: "안녕",
    decodePlaceholder: "11101100 10010101 10001000 11101011 10000101 10010101",
    encodeExample: "안 → 11101100 10010101 10001000",
    decodeExample: "11101100... → 안",
    description: "Binary: 각 문자를 UTF-8 바이트 단위 2진수로 표현합니다.",
    encode: (s) => Array.from(utf8(s), (b) => b.toString(2).padStart(8, "0")).join(" "),
    decode: tryCatch((s) => parseByteList(s, 2)),
  },
  {
    id: "rot13",
    label: "ROT13",
    icon: "🔁",
    encodePlaceholder: "Hello World! 안녕",
    decodePlaceholder: "Uryyb Jbeyq! 안녕",
    encodeExample: "Hello → Uryyb",
    decodeExample: "Uryyb → Hello",
    description: "ROT13: 알파벳을 13글자씩 회전합니다. 두 번 적용하면 원래대로 돌아옵니다.",
    encode: rot13,
    decode: rot13,
  },
  {
    id: "md5",
    label: "MD5 해시",
    icon: "🔒",
    encodePlaceholder: "안녕하세요",
    decodePlaceholder: "(MD5는 단방향 해시입니다)",
    encodeExample: "hello → 5d41402abc4b2a76b9719d911017c592",
    decodeExample: "❌ 복호화 불가",
    description: "MD5: 128비트 단방향 해시입니다. (UTF-8 기준, 보안 용도로는 권장하지 않습니다)",
    encode: (text) => {
      // MD5 (RFC 1321) — 입력을 UTF-8 바이트로 바꾼 뒤 계산합니다
      const bytes = utf8(text);
      function md5cycle(x: number[], k: number[]) {
        let a = x[0], b = x[1], c = x[2], d = x[3];
        a = ff(a, b, c, d, k[0], 7, -680876936);
        d = ff(d, a, b, c, k[1], 12, -389564586);
        c = ff(c, d, a, b, k[2], 17, 606105819);
        b = ff(b, c, d, a, k[3], 22, -1044525330);
        a = ff(a, b, c, d, k[4], 7, -176418897);
        d = ff(d, a, b, c, k[5], 12, 1200080426);
        c = ff(c, d, a, b, k[6], 17, -1473231341);
        b = ff(b, c, d, a, k[7], 22, -45705983);
        a = ff(a, b, c, d, k[8], 7, 1770035416);
        d = ff(d, a, b, c, k[9], 12, -1958414417);
        c = ff(c, d, a, b, k[10], 17, -42063);
        b = ff(b, c, d, a, k[11], 22, -1990404162);
        a = ff(a, b, c, d, k[12], 7, 1804603682);
        d = ff(d, a, b, c, k[13], 12, -40341101);
        c = ff(c, d, a, b, k[14], 17, -1502002290);
        b = ff(b, c, d, a, k[15], 22, 1236535329);
        a = gg(a, b, c, d, k[1], 5, -165796510);
        d = gg(d, a, b, c, k[6], 9, -1069501632);
        c = gg(c, d, a, b, k[11], 14, 643717713);
        b = gg(b, c, d, a, k[0], 20, -373897302);
        a = gg(a, b, c, d, k[5], 5, -701558691);
        d = gg(d, a, b, c, k[10], 9, 38016083);
        c = gg(c, d, a, b, k[15], 14, -660478335);
        b = gg(b, c, d, a, k[4], 20, -405537848);
        a = gg(a, b, c, d, k[9], 5, 568446438);
        d = gg(d, a, b, c, k[14], 9, -1019803690);
        c = gg(c, d, a, b, k[3], 14, -187363961);
        b = gg(b, c, d, a, k[8], 20, 1163531501);
        a = gg(a, b, c, d, k[13], 5, -1444681467);
        d = gg(d, a, b, c, k[2], 9, -51403784);
        c = gg(c, d, a, b, k[7], 14, 1735328473);
        b = gg(b, c, d, a, k[12], 20, -1926607734);
        a = hh(a, b, c, d, k[5], 4, -378558);
        d = hh(d, a, b, c, k[8], 11, -2022574463);
        c = hh(c, d, a, b, k[11], 16, 1839030562);
        b = hh(b, c, d, a, k[14], 23, -35309556);
        a = hh(a, b, c, d, k[1], 4, -1530992060);
        d = hh(d, a, b, c, k[4], 11, 1272893353);
        c = hh(c, d, a, b, k[7], 16, -155497632);
        b = hh(b, c, d, a, k[10], 23, -1094730640);
        a = hh(a, b, c, d, k[13], 4, 681279174);
        d = hh(d, a, b, c, k[0], 11, -358537222);
        c = hh(c, d, a, b, k[3], 16, -722521979);
        b = hh(b, c, d, a, k[6], 23, 76029189);
        a = hh(a, b, c, d, k[9], 4, -640364487);
        d = hh(d, a, b, c, k[12], 11, -421815835);
        c = hh(c, d, a, b, k[15], 16, 530742520);
        b = hh(b, c, d, a, k[2], 23, -995338651);
        a = ii(a, b, c, d, k[0], 6, -198630844);
        d = ii(d, a, b, c, k[7], 10, 1126891415);
        c = ii(c, d, a, b, k[14], 15, -1416354905);
        b = ii(b, c, d, a, k[5], 21, -57434055);
        a = ii(a, b, c, d, k[12], 6, 1700485571);
        d = ii(d, a, b, c, k[3], 10, -1894986606);
        c = ii(c, d, a, b, k[10], 15, -1051523);
        b = ii(b, c, d, a, k[1], 21, -2054922799);
        a = ii(a, b, c, d, k[8], 6, 1873313359);
        d = ii(d, a, b, c, k[15], 10, -30611744);
        c = ii(c, d, a, b, k[6], 15, -1560198380);
        b = ii(b, c, d, a, k[13], 21, 1309151649);
        a = ii(a, b, c, d, k[4], 6, -145523070);
        d = ii(d, a, b, c, k[11], 10, -1120210379);
        c = ii(c, d, a, b, k[2], 15, 718787259);
        b = ii(b, c, d, a, k[9], 21, -343485551);
        x[0] = add32(a, x[0]);
        x[1] = add32(b, x[1]);
        x[2] = add32(c, x[2]);
        x[3] = add32(d, x[3]);
      }

      function ff(a: number, b: number, c: number, d: number, x: number, s: number, t: number) {
        return cmn((b & c) | (~b & d), a, b, x, s, t);
      }
      function gg(a: number, b: number, c: number, d: number, x: number, s: number, t: number) {
        return cmn((b & d) | (c & ~d), a, b, x, s, t);
      }
      function hh(a: number, b: number, c: number, d: number, x: number, s: number, t: number) {
        return cmn(b ^ c ^ d, a, b, x, s, t);
      }
      function ii(a: number, b: number, c: number, d: number, x: number, s: number, t: number) {
        return cmn(c ^ (b | ~d), a, b, x, s, t);
      }
      function cmn(q: number, a: number, b: number, x: number, s: number, t: number) {
        a = add32(add32(a, q), add32(x, t));
        return add32((a << s) | (a >>> (32 - s)), b);
      }
      function add32(a: number, b: number) {
        return (a + b) & 0xffffffff;
      }

      const n = bytes.length;
      const state = [1732584193, -271733879, -1732584194, 271733878];
      let i = 0;
      while (i + 64 <= n) {
        const w = [];
        for (let j = 0; j < 64; j += 4) {
          w.push(
            bytes[i + j] |
            (bytes[i + j + 1] << 8) |
            (bytes[i + j + 2] << 16) |
            (bytes[i + j + 3] << 24)
          );
        }
        md5cycle(state, w);
        i += 64;
      }
      const w = [];
      for (let j = 0; j < 16; j++) w.push(0);
      let j = 0;
      while (j < n - i) {
        w[j >> 2] |= bytes[i + j] << ((j & 3) << 3);
        j++;
      }
      w[j >> 2] |= 0x80 << ((j & 3) << 3);
      if (j > 55) {
        md5cycle(state, w);
        for (let k = 0; k < 16; k++) w[k] = 0;
      }
      w[14] = (n * 8) >>> 0;
      w[15] = Math.floor(n / 0x20000000);
      md5cycle(state, w);

      let h = "";
      for (let i = 0; i < 4; i++) {
        for (let j = 0; j < 4; j++) {
          h += ((state[i] >> (j * 8)) & 0xff).toString(16).padStart(2, "0");
        }
      }
      return h;
    },
    decode: () => `${ERROR_PREFIX} MD5는 단방향 해시 — 복호화할 수 없습니다`,
  },
];

export function transform(methodId: string, direction: Direction, text: string): string {
  const method = encodingMethods.find((m) => m.id === methodId);
  if (!method) return `${ERROR_PREFIX} 지원하지 않는 인코딩입니다`;
  return direction === "encode" ? method.encode(text) : method.decode(text);
}

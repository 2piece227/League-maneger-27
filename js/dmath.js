// 결정적 수학 (DMath): 어떤 브라우저 · 서버에서도 같은 값 (2026-12-21)
//   Math.exp · sin · pow 같은 함수는 자바스크립트 엔진마다 마지막 자릿수가 다르다 (크롬 158과 Node 22에서 3~10%가 1비트씩 차이).
//   경기는 이런 계산을 수천 번 쌓아서, 같은 시드라도 브라우저마다 결과가 갈렸다 (온라인 대련 어긋남 · 서버 검증 불가).
//   여기 함수들은 + − × ÷ · 제곱근(IEEE 754가 결과를 정확히 정한다)만으로 계산해 어디서나 같은 값을 낸다. 공식은 fdlibm(정확도 1비트 안팎)
//   경기 엔진(js/matchsim.js · engine2.js · combat3.js · kits3/* …)은 Math 대신 이것을 쓴다. 3.0.0 엔진(next/src/core/dmath.ts)과 같은 코드
var DMath = (() => {
  const dv = new DataView(new ArrayBuffer(8));
  const hiOf = x => { dv.setFloat64(0, x); return dv.getInt32(0); };
  const loOf = x => { dv.setFloat64(0, x); return dv.getUint32(4); };
  const make = (hi, lo) => { dv.setInt32(0, hi); dv.setUint32(4, lo); return dv.getFloat64(0); };
  const pow2 = k => make((k + 1023) << 20, 0);   // 2^k, -1022 ≤ k ≤ 1023
  const scal = (x, k) => { while (k > 1023) { x *= pow2(1023); k -= 1023; } while (k < -1022) { x *= pow2(-1022); k += 1022; } return x * pow2(k); };

  // ---------- exp ----------
  const ln2HI = 6.93147180369123816490e-01, ln2LO = 1.90821492927058770002e-10, invln2 = 1.44269504088896338700e+00;
  const P1 = 1.66666666666666019037e-01, P2 = -2.77777777770155933842e-03, P3 = 6.61375632143793436117e-05, P4 = -1.65339022054652515390e-06, P5 = 4.13813679705723846039e-08;
  function exp(x) {
    if (x !== x) return NaN;
    if (x > 709.782712893384) return Infinity;
    if (x < -745.1332191019411) return 0;
    if (x === 0) return 1;
    const k = x < 0 ? Math.trunc(invln2 * x - 0.5) : Math.trunc(invln2 * x + 0.5);
    const hi = x - k * ln2HI, lo = k * ln2LO, r = hi - lo, t = r * r;
    const c = r - t * (P1 + t * (P2 + t * (P3 + t * (P4 + t * P5))));
    const y = 1 - ((lo - (r * c) / (2 - c)) - hi);
    return k === 0 ? y : scal(y, k);
  }

  // ---------- log ----------
  const Lg1 = 6.666666666666735130e-01, Lg2 = 3.999999999940941908e-01, Lg3 = 2.857142874366239149e-01, Lg4 = 2.222219843214978396e-01,
    Lg5 = 1.818357216161805012e-01, Lg6 = 1.531383769920937332e-01, Lg7 = 1.479819860511658591e-01;
  function log(x) {
    if (x !== x || x < 0) return NaN;
    if (x === 0) return -Infinity;
    if (x === Infinity) return Infinity;
    let k = 0;
    if (x < 2.2250738585072014e-308) { x *= 18014398509481984; k = -54; }   // 비정규수: 2^54 곱해 올린다
    let hx = hiOf(x);
    k += (hx >> 20) - 1023; hx &= 0x000fffff;
    const i = (hx + 0x95f64) & 0x100000;   // 가수가 √2보다 크면 지수를 하나 올려 [√2/2, √2)에 둔다
    const m = make(hx | (i ^ 0x3ff00000), loOf(x));
    k += i >> 20;
    const f = m - 1, s = f / (2 + f), z = s * s, w = z * z;
    const t1 = w * (Lg2 + w * (Lg4 + w * Lg6)), t2 = z * (Lg1 + w * (Lg3 + w * (Lg5 + w * Lg7))), R = t2 + t1, hfsq = 0.5 * f * f;
    return k * ln2HI - ((hfsq - (s * (hfsq + R) + k * ln2LO)) - f);
  }

  // ---------- pow ----------
  function pow(a, b) {
    if (b === 0) return 1;
    if (a !== a || b !== b) return NaN;
    if (a === 1) return 1;
    if (b === 1) return a;
    if (b === 0.5 && a >= 0) return Math.sqrt(a);
    if (Number.isInteger(b) && Math.abs(b) <= 64) {   // 정수 제곱: 거듭 곱하기 (곱하기는 어디서나 같다)
      let n = Math.abs(b), base = a, r = 1;
      while (n) { if (n & 1) r *= base; base *= base; n >>= 1; }
      return b < 0 ? 1 / r : r;
    }
    if (a === 0) return b > 0 ? 0 : Infinity;
    if (a < 0) { if (!Number.isInteger(b)) return NaN; const v = exp(b * log(-a)); return b % 2 ? -v : v; }
    return exp(b * log(a));
  }

  // ---------- sin · cos · tan ----------
  const S1 = -1.66666666666666324348e-01, S2 = 8.33333333332248946124e-03, S3 = -1.98412698298579493134e-04, S4 = 2.75573137070700676789e-06, S5 = -2.50507602534068634195e-08, S6 = 1.58969099521155010221e-10;
  const C1 = 4.16666666666666019037e-02, C2 = -1.38888888888741095749e-03, C3 = 2.48015872894767294178e-05, C4 = -2.75573143513906633035e-07, C5 = 2.08757232129817482790e-09, C6 = -1.13596475577881948265e-11;
  const invpio2 = 6.36619772367581382433e-01, pio2_1 = 1.57079632673412561417e+00, pio2_1t = 6.07710050650619224932e-11;
  const ksin = (x, y) => { const z = x * x, v = z * x, r = S2 + z * (S3 + z * (S4 + z * (S5 + z * S6))); return x - ((z * (0.5 * y - v * r) - y) - v * S1); };
  const kcos = (x, y) => { const z = x * x, r = z * (C1 + z * (C2 + z * (C3 + z * (C4 + z * (C5 + z * C6))))), hz = 0.5 * z, w = 1 - hz; return w + (((1 - w) - hz) + (z * r - x * y)); };
  // x = n·(π/2) + (y0 + y1), |y0| ≤ π/4 (게임에서 쓰는 크기의 각도면 충분히 정확하다)
  const red = x => { const n = Math.floor(x * invpio2 + 0.5), r = x - n * pio2_1, w = n * pio2_1t, y0 = r - w; return [n, y0, (r - y0) - w]; };
  function sin(x) {
    if (x !== x || x === Infinity || x === -Infinity) return NaN;
    if (Math.abs(x) <= 0.7853981633974483) return x === 0 ? x : ksin(x, 0);
    const [n, y0, y1] = red(x);
    switch (n & 3) { case 0: return ksin(y0, y1); case 1: return kcos(y0, y1); case 2: return -ksin(y0, y1); default: return -kcos(y0, y1); }
  }
  function cos(x) {
    if (x !== x || x === Infinity || x === -Infinity) return NaN;
    if (Math.abs(x) <= 0.7853981633974483) return kcos(x, 0);
    const [n, y0, y1] = red(x);
    switch (n & 3) { case 0: return kcos(y0, y1); case 1: return -ksin(y0, y1); case 2: return -kcos(y0, y1); default: return ksin(y0, y1); }
  }
  const tan = x => sin(x) / cos(x);

  // ---------- atan · atan2 ----------
  const atanhi = [4.63647609000806093515e-01, 7.85398163397448278999e-01, 9.82793723247329054082e-01, 1.57079632679489655800e+00];
  const atanlo = [2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17, 6.12323399573676603587e-17];
  const aT = [3.33333333333329318027e-01, -1.99999999998764832476e-01, 1.42857142725034663711e-01, -1.11111104054623557880e-01, 9.09088713343650656196e-02, -7.69187620504482999495e-02,
    6.66107313738753120669e-02, -5.83357013379057348645e-02, 4.97687799461593236017e-02, -3.65315727442169155270e-02, 1.62858201153657823623e-02];
  function atan(x) {
    if (x !== x) return NaN;
    const neg = x < 0; let ax = Math.abs(x), id;
    if (ax >= 7.378697629483821e19) return neg ? -atanhi[3] - atanlo[3] : atanhi[3] + atanlo[3];
    if (ax < 0.4375) { if (ax < 1.862645149230957e-9) return x; id = -1; }
    else if (ax < 1.1875) { if (ax < 0.6875) { id = 0; ax = (2 * ax - 1) / (2 + ax); } else { id = 1; ax = (ax - 1) / (ax + 1); } }
    else if (ax < 2.4375) { id = 2; ax = (ax - 1.5) / (1 + 1.5 * ax); }
    else { id = 3; ax = -1 / ax; }
    const xx = id < 0 ? x : ax, z = xx * xx, w = z * z;
    const s1 = z * (aT[0] + w * (aT[2] + w * (aT[4] + w * (aT[6] + w * (aT[8] + w * aT[10]))))), s2 = w * (aT[1] + w * (aT[3] + w * (aT[5] + w * (aT[7] + w * aT[9]))));
    if (id < 0) return xx - xx * (s1 + s2);
    const r = atanhi[id] - ((xx * (s1 + s2) - atanlo[id]) - xx);
    return neg ? -r : r;
  }
  const PI = 3.1415926535897931160e+00, PI_LO = 1.2246467991473531772e-16, PIO2 = 1.5707963267948965580e+00;
  function atan2(y, x) {
    if (x !== x || y !== y) return NaN;
    if (x === 1) return atan(y);
    if (y === 0) return x > 0 || (x === 0 && 1 / x > 0) ? y : (1 / y < 0 ? -PI : PI);
    if (x === 0) return y > 0 ? PIO2 : -PIO2;
    const z = atan(Math.abs(y / x));
    if (x > 0) return y > 0 ? z : -z;
    return y > 0 ? PI - (z - PI_LO) : (z - PI_LO) - PI;
  }

  // ---------- hypot ---------- (Math.hypot도 엔진마다 계산 방식이 다를 수 있다)
  function hypot(a, b, c) { return c === undefined ? Math.sqrt(a * a + b * b) : Math.sqrt(a * a + b * b + c * c); }

  return { exp, log, pow, sin, cos, tan, atan, atan2, hypot, PI };
})();
if (typeof module !== 'undefined') module.exports = DMath;

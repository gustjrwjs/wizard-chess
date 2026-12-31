// 석상을 거리함수(SDF)로 조각하고, 같은 거리장을 보로노이로 쪼개 속이 찬 파편을 만듭니다.
import * as THREE from 'three';
const { abs, max, min, sqrt, sin, cos, atan2, hypot, PI, floor, round } = Math;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const sm = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * .25; };       // 부드러운 합
const sub = (a, b, k = .012) => { const h = max(k - abs(a + b), 0) / k; return max(a, -b) + h * h * k * .25; }; // 부드러운 깎기
const cap = (x, y, z, ax, ay, az, bx, by, bz, r, q = r) => { const dx = bx - ax, dy = by - ay, dz = bz - az, px = x - ax, py = y - ay, pz = z - az, h = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz), 0, 1); return hypot(px - dx * h, py - dy * h, pz - dz * h) - lerp(r, q, h); };
const ell = (x, y, z, cx, cy, cz, a, b, c) => { x -= cx; y -= cy; z -= cz; const k = hypot(x / a, y / b, z / c), g = hypot(x / a / a, y / b / b, z / c / c); return g < 1e-6 ? -min(a, b, c) : k * (k - 1) / g; };
const box = (x, y, z, cx, cy, cz, a, b, c, r = .008) => { x = abs(x - cx) - a + r; y = abs(y - cy) - b + r; z = abs(z - cz) - c + r; return hypot(max(x, 0), max(y, 0), max(z, 0)) + min(max(x, y, z), 0) - r; };
const cyl = (x, y, z, r, y0, y1, e = .012) => { const a = hypot(x, z) - r + e, b = abs(y - (y0 + y1) / 2) - (y1 - y0) / 2 + e; return hypot(max(a, 0), max(b, 0)) + min(max(a, b), 0) - e; };
const tor = (x, y, z, cy, R, r) => hypot(hypot(x, z) - R, y - cy) - r;
// 옷자락: 아래로 갈수록 퍼지고 주름이 깊어짐
const robe = (x, y, z, y0, y1, r0, r1, n, dep, pw = 1.6) => { const t = clamp((y - y0) / (y1 - y0), 0, 1), a = atan2(x, z), R = r1 + (r0 - r1) * (1 - t) ** pw + dep * (1 - t) * (sin(a * n + sin(y * 5) * .7) * .7 + sin(a * n * 2.3 + 1.3) * .3); return max((hypot(x, z * 1.08) - R) * .72, y0 - y, y - y1); };
const plinth = (x, y, z, r) => { const oct = max(abs(x), abs(z), (abs(x) + abs(z)) * .7071); return min(max(oct - r, abs(y - .045) - .045), sub(cyl(x, y, z, r * .93, .08, .155), tor(x, y, z, .118, r * .95, .016))); };
const blade = (x, y, z, cx, cz, y0, y1, w) => { const t = clamp((y1 - y) / .14, 0, 1), ww = w * (t < 1 ? t : 1); x = abs(x - cx); z = abs(z - cz); return max((x + z * 1.6 - ww - .008) * .53, x - ww, y0 - y, y - y1); };
const crown = (x, y, z, cy, R, h, n) => { const a = atan2(x, z), top = cy + h * (.35 + .65 * abs(cos(a * n / 2)) ** 1.5), r = R + (y - cy) * .28; return max(abs(hypot(x, z) - r) - .017, cy - .02 - y, (y - top) * .6); };

const P = {};
P.pawn = { h: 1.2, eye: [.036, 1.055, .108], arm: [-.2, .87, 0],
  body(x, y, z) {
    let d = plinth(x, y, z, .32); const ax = abs(x), lz = x > 0 ? .06 : -.05;
    let b = cap(ax, y, z, .1, .2, lz, .085, .5, 0, .062, .085); b = sm(b, ell(ax, y, z, .108, .175, lz + .04, .062, .045, .11), .04); b = sm(b, ell(ax, y, z, .098, .36, lz + .035, .062, .06, .055), .02);
    const a = atan2(x, z); b = sm(b, max(abs(hypot(x, z * 1.15) - (.17 + (.66 - y) * .28 + .006 * sin(a * 14))) - .022, .43 - y + .02 * cos(a * 7), y - .66), .03);
    b = sm(b, cap(x, y, z * 1.1, 0, .62, 0, 0, .84, 0, .15, .175), .04); b = min(b, tor(x, y, z * 1.12, .645, .155, .024));
    b = sm(b, ell(x, y, z, 0, .77, .1, .13, .12, .09), .03);
    b = min(b, ell(ax, y, z, .205, .885, 0, .105, .075, .105)); b = min(b, ell(ax, y, z, .235, .835, 0, .085, .06, .09));
    b = sm(b, cap(x, y, z, 0, .9, 0, 0, .97, 0, .07), .03);
    let h = ell(x, y, z, 0, 1.045, .005, .112, .135, .125); h = min(h, tor(x, y, z, .955, .1, .022)); h = sub(h, box(x, y, z, 0, 1.055, .13, .085, .013, .05, .004)); h = sub(h, box(x, y, z, 0, 1.0, .14, .008, .04, .04, .003));
    h = min(h, max(ell(x, y, z, 0, 1.09, -.03, .02, .135, .15), -(y - 1.02))); b = min(b, h);
    b = min(b, cap(x, y, z, .23, .85, 0, .28, .68, .07, .055, .05), cap(x, y, z, .28, .68, .07, .2, .66, .2, .05, .042));
    const sx = x - .2, sy = y - .63, r = hypot(sx, sy), sz = z - .27 + r * r * .7; let s = max(abs(sz) - .017, r - .205); s = min(s, max(abs(r - .195) - .018, abs(sz) - .028)); s = min(s, ell(sx, sy, sz, 0, 0, .01, .05, .05, .045)); s = min(s, max(min(abs(sx), abs(sy)) - .013, abs(sz) - .026, r - .19)); return min(d, b, s);
  },
  armf(x, y, z) {
    let d = cap(x, y, z, -.21, .86, 0, -.27, .68, .06, .056, .05); d = sm(d, cap(x, y, z, -.27, .68, .06, -.25, .7, .22, .05, .042), .02); d = min(d, ell(x, y, z, -.25, .7, .25, .046, .05, .05));
    d = min(d, cap(x, y, z, -.25, .6, .25, -.25, .8, .25, .02), ell(x, y, z, -.25, .585, .25, .032, .032, .032), box(x, y, z, -.25, .795, .25, .085, .018, .024)); return min(d, blade(x, y, z, -.25, .25, .79, 1.3, .036));
  } };
P.rook = { h: 1.45, eye: [.1, 1.13, .295], arm: [-.31, .86, 0],
  body(x, y, z) {
    let d = plinth(x, y, z, .38); const r = hypot(x, z), a = atan2(x, z), ax = abs(x), R = .285 - .035 * ss(.15, .9, y) + .06 * ss(.9, 1.02, y);
    let b = max((r - R) * .9, .14 - y, y - 1.26); const row = floor(y / .105), fy = abs(y - (row + .5) * .105), n = 12, u = (a / (2 * PI) * n + (row & 1) * .5); const joint = min(.0525 - fy, abs(u - round(u)) * r * 2 * PI / n);
    b = max(b, -(max(joint - .007, R - .02 - r)));
    b = min(b, tor(x, y, z, .19, .29, .03), tor(x, y, z, .955, .29, .026), tor(x, y, z, 1.245, .325, .026));
    const m = a / (2 * PI) * 8, mm = abs(m - round(m)) * 2 * PI * r / 8; b = min(b, max(abs(r - .3) - .045, 1.24 - y, y - 1.41, mm - .078)); b = sub(b, cyl(x, y, z, .245, 1.2, 1.5));
    b = sub(b, max(abs((ax - .1) * 1 + (y - 1.13) * .0) - .038, abs(y - 1.13 - (ax - .1) * .45) - .022, .2 - z)); // 눈
    b = sub(b, max(abs(x) - .014, abs(y - 1.05) - .035, .2 - z)); b = sub(b, max(ax - .11 + ss(1.0, .9, y) * .0, abs(y - 1.0 + .0) - .012, .2 - z));
    b = sub(b, max(hypot(ax, max(y - .36, 0)) - .095, .2 - z, .15 - y, .24 - z)); // 성문
    if (z > .1) b = min(b, max(min(abs(ax - .032), abs(ax - .09), abs(y - .28), abs(y - .38)) - .009, hypot(ax, max(y - .36, 0)) - .1, abs(z - .258) - .012, .15 - y));
    b = min(b, ell(ax, y, z, .325, .88, 0, .1, .1, .11)); b = min(b, cap(x, y, z, .35, .85, 0, .43, .62, .05, .062, .07), cap(x, y, z, .43, .62, .05, .37, .44, .18, .07, .075), box(x, y, z, .365, .4, .2, .075, .075, .08, .025)); return min(d, b);
  },
  armf(x, y, z) {
    let d = min(cap(x, y, z, -.33, .85, 0, -.42, .65, .05, .062, .068), cap(x, y, z, -.42, .65, .05, -.37, .7, .24, .068, .06), box(x, y, z, -.37, .7, .28, .06, .06, .06, .025));
    d = min(d, cap(x, y, z, -.37, .5, .28, -.37, 1.24, .28, .025)); let h = box(x, y, z, -.37, 1.3, .28, .095, .09, .15, .018); h = sub(h, max(abs(abs(z - .28) - .09) - .009, abs(y - 1.3) - .2, -min(.095 - abs(x + .37), .09 - abs(y - 1.3)) - .0 > 0 ? 1 : min(.095 - abs(x + .37), .09 - abs(y - 1.3)) - .012)); return min(d, h);
  } };
P.knight = { h: 1.55, eye: [.062, 1.2, .45], arm: [-.15, 1.18, -.08],
  body(x, y, z) {
    const oct = max(abs(x), abs(z)*.86, (abs(x) + abs(z)) * .68); let d = min(max(oct - .36, abs(y - .045) - .045), max(oct - .335, abs(y - .12) - .035)); const ax = abs(x);
    let b = ell(x, y, z, 0, .73, -.04, .155, .17, .32); b = sm(b, ell(x, y, z, 0, .77, .17, .145, .18, .15), .06); b = sm(b, ell(ax, y, z, .06, .77, -.24, .12, .16, .15), .05);
    b = sm(b, cap(x, y, z, 0, .84, .2, 0, 1.16, .34, .135, .085), .07); b = sm(b, cap(x, y, z, 0, 1.2, .36, 0, 1.03, .575, .09, .052), .04); b = sm(b, ell(ax, y, z, .045, 1.15, .41, .045, .06, .07), .02); b = sm(b, ell(x, y, z, 0, 1.0, .59, .045, .04, .05), .02);
    b = sub(b, ell(ax, y, z, .042, 1.02, .625, .015, .012, .02), .01); b = sub(b, cap(ax, y, z, .06, .985, .57, .03, .965, .63, .006), .008);
    b = min(b, cap(ax, y, z, .045, 1.27, .33, .06, 1.37, .33, .026, .006));
    const mz = .18 + (y - .85) * .42; b = sm(b, max(ell(x, y, z, 0, 1.1, mz - .06, .032, .3, .13), .0 - 1) + .009 * sin(y * 55 + z * 20), .02); // 갈기
    b = min(b, max(abs(ell(x, y, z, 0, 1.13, .43, .085, .11, .16)) - .018, 1.13 - y - (z - .43) * -.8)); // 마면갑
    b = sm(b, cap(ax, y, z, .095, .68, -.27, .11, .43, -.35, .085, .045), .04); b = sm(b, cap(ax, y, z, .11, .43, -.35, .105, .2, -.28, .043, .034), .02); b = min(b, cap(ax, y, z, .105, .2, -.275, .105, .16, -.265, .045, .052));
    let f = sm(cap(x, y, z, .095, .7, .2, .1, .42, .23, .075, .043), cap(x, y, z, .1, .42, .23, .1, .18, .21, .042, .034), .02); f = min(f, cap(x, y, z, .1, .2, .215, .1, .16, .225, .042, .05));
    f = min(f, sm(cap(x, y, z, -.095, .7, .2, -.1, .56, .42, .075, .045), cap(x, y, z, -.1, .56, .42, -.1, .35, .36, .043, .034), .02), cap(x, y, z, -.1, .35, .36, -.1, .3, .335, .042, .05)); b = sm(b, f, .03);
    b = sm(b, cap(x, y, z, 0, .84, -.36, 0, .66, -.46, .045, .06), .03); b = sm(b, cap(x, y, z, 0, .66, -.46, 0, .36, -.44, .06, .02) + .006 * sin(x * 160), .03);
    b = min(b, max(abs(ell(x, y, z, 0, .74, -.06, .178, .19, .3)) - .02, .62 - y + .02 * cos(z * 30), abs(z + .06) - .2)); // 마갑
    let r = cap(x, y, z * 1.1, 0, .93, -.08, 0, 1.13, -.08, .1, .125); r = min(r, tor(x, y, z + .08, .98, .108, .018)); r = min(r, ell(ax, y, z, .15, 1.19, -.08, .075, .06, .08)); r = min(r, cap(ax, y, z, .1, .93, -.03, .2, .76, .1, .065, .055), cap(ax, y, z, .2, .76, .1, .205, .55, .04, .05, .04), ell(ax, y, z, .205, .52, .075, .04, .035, .08));
    r = min(r, cap(x, y, z, .16, 1.16, -.08, .22, 1.0, .0, .045, .042), cap(x, y, z, .22, 1.0, 0, .08, 1.0, .14, .042, .036)); r = sm(r, cap(x, y, z, 0, 1.2, -.08, 0, 1.26, -.08, .055), .02);
    let h = ell(x, y, z, 0, 1.36, -.07, .088, .115, .1); h = sub(h, box(x, y, z, 0, 1.37, .03, .066, .011, .05, .003)); h = min(h, ell(x, y, z, 0, 1.45, -.13, .02, .1, .13)); return min(d, b, r, h);
  },
  armf(x, y, z) { let d = min(cap(x, y, z, -.16, 1.17, -.08, -.25, 1.05, -.03, .046, .042), cap(x, y, z, -.25, 1.05, -.03, -.24, 1.12, .1, .042, .038), ell(x, y, z, -.24, 1.13, .13, .042, .045, .045)); d = min(d, cap(x, y, z, -.24, 1.04, .13, -.24, 1.24, .13, .019), ell(x, y, z, -.24, 1.025, .13, .03, .03, .03), box(x, y, z, -.24, 1.225, .13, .08, .017, .022)); return min(d, blade(x, y, z, -.24, .13, 1.22, 1.72, .035)); } };
P.bishop = { h: 1.78, eye: [.036, 1.335, .098], arm: [-.17, 1.13, 0],
  body(x, y, z) {
    let d = plinth(x, y, z, .34); const ax = abs(x); let b = robe(x, y, z, .15, 1.12, .29, .135, 11, .022);
    b = min(b, max(ax - .1, abs(ax - .06) - .034, abs(hypot(x, z * 1.08) - (.135 + .155 * (1 - clamp((y - .15) / .97, 0, 1)) ** 1.6 + .012)) - .014, .3 - y, y - 1.1, -z)); // 영대
    b = sm(b, ell(x, y, z, 0, 1.08, 0, .19, .13, .145), .04); b = min(b, max(abs(hypot(x, z * 1.2) - (.14 + (1.18 - y) * .42)) - .026, .95 - y + .025 * cos(atan2(x, z) * 8), y - 1.2)); b = min(b, tor(x, y, z, 1.195, .1, .026));
    b = min(b, sm(cap(x, y, z, .18, 1.1, 0, .25, .92, .06, .062, .066), cap(x, y, z, .25, .92, .06, .1, .93, .2, .06, .075), .03)); b = min(b, box(x, y, z, .06, .985, .225, .085, .105, .03)); b = sub(b, max(abs(z - .225) - .02, abs(x) - .145, abs(y - .985) - .12, -(max(abs(x - .06) - .08, abs(y - .985) - .1))));
    b = min(b, ell(x, y, z, .06, .985, .255, .022, .05, .01), ell(x, y, z, .06, 1.0, .255, .042, .016, .01));
    let h = ell(x, y, z, 0, 1.325, .01, .092, .125, .1); h = sm(h, ell(x, y, z, 0, 1.31, .108, .018, .034, .024), .015); h = sub(h, ell(ax, y, z, .036, 1.337, .11, .024, .016, .022), .015); h = sm(h, ell(x, y, z, 0, 1.2, .1, .065, .12, .045) + .006 * sin(x * 130 + y * 18), .025);
    const mz = z * 1.25, f = clamp((y - 1.41) / .36, 0, 1), w = .108 + .055 * sin(f * 2.6) * (1 - f * .4) - .13 * f * f * f; let m = max((hypot(ax * 1.0, mz * (1 + f * .5)) - w) * .75, 1.4 - y, y - 1.77); m = sub(m, max(abs(z) - .012 - f * .035, 1.55 - y)); m = min(m, max(abs(hypot(x, mz) - .118) - .014, abs(y - 1.42) - .026)); m = min(m, max(min(ax - .013, max(abs(y - 1.6) - .013, ax - .05)), abs(z - .108 + f * .035) - .022, 1.45 - y, y - 1.7)); return min(d, b, h, m);
  },
  armf(x, y, z) { let d = sm(cap(x, y, z, -.18, 1.1, 0, -.27, .93, .07, .06, .064), cap(x, y, z, -.27, .93, .07, -.25, .97, .22, .06, .072), .03); d = min(d, ell(x, y, z, -.25, .985, .27, .042, .048, .045), cap(x, y, z, -.25, .3, .27, -.25, 1.52, .27, .02)); const sy = y - 1.63, sz = z - .27 - .0, r = hypot(sy, sz), a = atan2(sz, -sy) + PI, R = .115 - a * .0125; d = min(d, max(hypot(r - R, x + .25) - .021, -1)); d = min(d, tor(x + .25, y, z - .27, 1.49, .024, .018), tor(x + .25, y, z - .27, 1.1, .02, .014)); return min(d, ell(x, y, z, -.25, 1.63, .27, .038, .038, .038)); } };
P.queen = { h: 1.95, eye: [.034, 1.49, .087], arm: [-.15, 1.29, 0],
  body(x, y, z) {
    let d = plinth(x, y, z, .37); const ax = abs(x); let b = robe(x, y, z, .15, 1.02, .345, .095, 13, .026, 1.9); b = min(b, max(robe(x, y, z - .0, .3, 1.03, .3, .12, 9, .02, 1.35), z * .9 - .02 + ax * -.35));
    b = sm(b, cap(x, y, z * 1.15, 0, 1.0, 0, 0, 1.26, 0, .092, .118), .05); b = sm(b, ell(ax, y, z, .052, 1.21, .075, .058, .058, .055), .03); b = min(b, max(tor(x, y + z * .25 - ax * .0, z, 1.0, .108, .02), -1)); b = sm(b, ell(ax, y, z, .135, 1.295, 0, .065, .055, .065), .03);
    b = sm(b, cap(x, y, z, 0, 1.3, 0, 0, 1.42, 0, .046, .043), .035);
    b = min(b, sm(cap(x, y, z, .15, 1.28, 0, .22, 1.08, .02, .048, .04), cap(x, y, z, .22, 1.08, .02, .13, .98, .15, .038, .032), .02), ell(x, y, z, .11, .97, .17, .034, .03, .04)); b = min(b, max(abs(cap(x, y, z, .15, 1.28, 0, .18, 1.2, .0, .062, .075)) - .018, 1.18 - y));
    const r = hypot(x, y - 1.32), a = atan2(x, y - 1.3); b = min(b, max(abs(z + .085 - r * r * .55) - .02 - .004 * cos(a * 22), r - .235 - .018 * cos(a * 11), 1.28 - y - ax * .2)); // 옷깃
    let h = ell(x, y, z, 0, 1.485, .005, .076, .108, .088); h = sm(h, ell(x, y, z, 0, 1.48, .092, .013, .028, .018), .014); h = sub(h, ell(ax, y, z, .033, 1.49, .098, .02, .012, .02), .012); h = sub(h, ell(x, y, z, 0, 1.432, .087, .022, .004, .02), .006);
    h = min(h, sm(ell(x, y, z, 0, 1.52, -.035, .094, .1, .092), cap(x, y, z, 0, 1.46, -.075, 0, 1.12, -.12, .078, .05), .04) + .006 * sin(x * 120)); h = min(h, crown(x, y, z, 1.585, .094, .21, 9)); h = min(h, tor(x, y, z, 1.58, .096, .018)); return min(d, b, h);
  },
  armf(x, y, z) { let d = sm(cap(x, y, z, -.15, 1.28, 0, -.24, 1.1, .03, .048, .04), cap(x, y, z, -.24, 1.1, .03, -.22, 1.14, .19, .038, .032), .02); d = min(d, max(abs(cap(x, y, z, -.15, 1.28, 0, -.18, 1.2, .0, .062, .075)) - .018, 1.18 - y)); d = min(d, ell(x, y, z, -.22, 1.15, .22, .036, .042, .04), cap(x, y, z, -.22, 1.05, .22, -.22, 1.27, .22, .017), ell(x, y, z, -.22, 1.035, .22, .028, .028, .028)); d = min(d, cap(abs(x + .22), y, z, 0, 1.255, .22, .1, 1.29, .22, .02, .013)); return min(d, blade(x, y, z, -.22, .22, 1.25, 1.86, .034)); } };
P.king = { h: 2.12, eye: [.04, 1.535, .1], arm: [-.21, 1.33, 0],
  body(x, y, z) {
    let d = plinth(x, y, z, .39); const ax = abs(x); let b = robe(x, y, z, .15, 1.04, .3, .165, 10, .02, 1.3); b = min(b, max(abs(robe(x, y, z + .035, .15, 1.36, .375, .2, 8, .028, 1.2)) - .02, z - .05 + ax * .1, .16 - y, y - 1.36)); // 망토
    b = sm(b, cap(x, y, z * 1.15, 0, 1.0, 0, 0, 1.24, 0, .155, .185), .04); b = sm(b, ell(ax, y, z, .075, 1.23, .1, .09, .085, .07), .025); b = min(b, tor(x, y, z * 1.12, 1.0, .165, .026), ell(x, y, z, 0, 1.0, .165, .04, .04, .025));
    b = min(b, max(ax - .06, abs(z - .235 + (y - .2) * .1) - .02, .3 - y, y - .97)); b = min(b, ell(ax, y, z, .215, 1.35, 0, .11, .08, .115), ell(ax, y, z, .25, 1.29, 0, .09, .06, .095)); b = min(b, max(abs(hypot(x, z) - .15 - (1.42 - y) * .5) - .024 + .006 * sin(atan2(x, z) * 16), 1.33 - y, y - 1.43));
    b = min(b, sm(cap(x, y, z, .24, 1.31, 0, .32, 1.1, .03, .06, .055), cap(x, y, z, .32, 1.1, .03, .2, .98, .17, .055, .046), .02), ell(x, y, z, .18, .97, .2, .048, .045, .05)); b = min(b, ell(x, y, z, .165, 1.05, .22, .055, .055, .055), box(x, y, z, .165, 1.13, .22, .01, .035, .012, .003), box(x, y, z, .165, 1.135, .22, .027, .01, .012, .003));
    b = sm(b, cap(x, y, z, 0, 1.38, 0, 0, 1.46, 0, .065), .03); let h = ell(x, y, z, 0, 1.525, .01, .092, .125, .1); h = sm(h, ell(x, y, z, 0, 1.515, .112, .018, .036, .024), .014); h = sub(h, ell(ax, y, z, .039, 1.537, .112, .024, .014, .024), .012); h = min(h, cap(ax, y, z, .015, 1.565, .108, .066, 1.572, .088, .013));
    h = sm(h, ell(x, y, z, 0, 1.4, .1, .082, .15, .055) + .008 * sin(x * 105 + sin(y * 22)), .025); h = sm(h, cap(ax, y, z, .01, 1.474, .118, .055, 1.45, .105, .016, .008), .01); h = min(h, ell(x, y, z, 0, 1.5, -.045, .1, .14, .08) + .005 * sin(x * 110));
    h = min(h, crown(x, y, z, 1.64, .11, .19, 8), tor(x, y, z, 1.635, .113, .022), ell(x, y, z, 0, 1.68, 0, .105, .13, .105)); h = min(h, box(x, y, z, 0, 1.88, 0, .02, .1, .02), box(x, y, z, 0, 1.9, 0, .065, .02, .02)); return min(d, b, h);
  },
  armf(x, y, z) { let d = sm(cap(x, y, z, -.23, 1.31, 0, -.33, 1.1, .03, .062, .056), cap(x, y, z, -.33, 1.1, .03, -.3, 1.14, .21, .056, .046), .02); d = min(d, ell(x, y, z, -.3, 1.15, .25, .05, .056, .052), cap(x, y, z, -.3, 1.0, .25, -.3, 1.31, .25, .022), ell(x, y, z, -.3, .985, .25, .038, .038, .038), box(x, y, z, -.3, 1.3, .25, .125, .021, .027)); return min(d, blade(x, y, z, -.3, .25, 1.29, 2.05, .05)); } };
export const TYPES = [null, 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
export const DEF = P;

const noise3 = (x, y, z) => (sin(x * 9.1 + 1.7 * sin(y * 7.3)) + sin(y * 8.3 + 1.9 * sin(z * 6.7)) + sin(z * 9.7 + 1.6 * sin(x * 8.1))) / 3;
function sample(f, lo, hi, c) {
  const n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / c) + 1), [nx, ny, nz] = n, d = new Float32Array(nx * ny * nz), B = 4;
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) { // 큰 블록 먼저: 표면에서 먼 곳은 건너뜀
    const v = f(lo[0] + (i + 1.5) * c, lo[1] + (j + 1.5) * c, lo[2] + (k + 1.5) * c), skip = abs(v) > c * 7, ke = min(k + B, nz), je = min(j + B, ny), ie = min(i + B, nx);
    for (let z = k; z < ke; z++) for (let y = j; y < je; y++) for (let x = i; x < ie; x++) d[x + nx * (y + ny * z)] = skip ? v : f(lo[0] + x * c, lo[1] + y * c, lo[2] + z * c);
  }
  return { d, n, lo, c };
}
function nets(g, a, b, val) { // 표면망(surface nets): a~b 셀 범위
  const { n: [nx, ny], lo, c } = g, sx = b[0] - a[0] + 1, sy = b[1] - a[1] + 1, sz = b[2] - a[2] + 1, id = new Int32Array(sx * sy * sz).fill(-1), V = new Float32Array(sx * sy * sz), pos = [], idx = [];
  for (let k = 0; k < sz; k++) for (let j = 0; j < sy; j++) for (let i = 0; i < sx; i++) { const x = i + a[0], y = j + a[1], z = k + a[2]; V[i + sx * (j + sy * k)] = val(g.d[x + nx * (y + ny * z)], lo[0] + x * c, lo[1] + y * c, lo[2] + z * c); }
  const X = 1, Y = sx, Z = sx * sy, off = [0, X, Y, X + Y, Z, X + Z, Y + Z, X + Y + Z], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < sz - 1; k++) for (let j = 0; j < sy - 1; j++) for (let i = 0; i < sx - 1; i++) {
    const o = i + sx * (j + sy * k); let m = 0; for (let q = 0; q < 8; q++) if (V[o + off[q]] < 0) m |= 1 << q; if (!m || m === 255) continue;
    let x = 0, y = 0, z = 0, w = 0; for (const [p, q] of E) { if ((m >> p & 1) === (m >> q & 1)) continue; const u = V[o + off[p]], v = V[o + off[q]], t = u / (u - v); x += lerp(p & 1, q & 1, t); y += lerp(p >> 1 & 1, q >> 1 & 1, t); z += lerp(p >> 2, q >> 2, t); w++; }
    id[o] = pos.length / 3; pos.push(lo[0] + (a[0] + i + x / w) * c, lo[1] + (a[1] + j + y / w) * c, lo[2] + (a[2] + k + z / w) * c);
  }
  const quad = (o, e, u, v) => { const s = V[o] < 0; if (s === (V[o + e] < 0)) return; const A = id[o], B = id[o - u], C = id[o - u - v], D = id[o - v]; if (A < 0 || B < 0 || C < 0 || D < 0) return; s ? idx.push(A, B, C, A, C, D) : idx.push(A, C, B, A, D, C); };
  for (let k = 1; k < sz - 1; k++) for (let j = 1; j < sy - 1; j++) for (let i = 1; i < sx - 1; i++) { const o = i + sx * (j + sy * k); quad(o, X, Y, Z); quad(o, Y, Z, X); quad(o, Z, X, Y); }
  return { pos: new Float32Array(pos), idx };
}
function geo(m, f, smooth) {
  const g = new THREE.BufferGeometry(), n = m.pos.length / 3, N = new Float32Array(n * 3), A = new Float32Array(n * 3), e = .008; g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3)); g.setIndex(m.idx); if (!smooth) g.computeVertexNormals();
  const mn = smooth ? null : g.attributes.normal.array;
  for (let i = 0; i < n; i++) {
    const x = m.pos[i * 3], y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2], d = f(x, y, z), inner = smooth ? 0 : ss(-.008, -.03, d); let a, b, c;
    if (inner > .3) { a = mn[i * 3]; b = mn[i * 3 + 1]; c = mn[i * 3 + 2]; }
    else { a = f(x + e, y, z) - f(x - e, y, z); b = f(x, y + e, z) - f(x, y - e, z); c = f(x, y, z + e) - f(x, y, z - e); const l = hypot(a, b, c) || 1; a /= l; b /= l; c /= l; }
    N[i * 3] = a; N[i * 3 + 1] = b; N[i * 3 + 2] = c; let ao = 1, cv = .5;
    if (inner < .5) { let o = 0, w = 1; for (const h of [.03, .08, .16]) { o += max(0, h - f(x + a * h, y + b * h, z + c * h)) / h * w; w *= .7; } ao = clamp(1 - o * .5, .12, 1); cv = clamp(.5 + (f(x - a * .02, y - b * .02, z - c * .02) + .02) * -18 + (.02 - 0) * 0, 0, 1); cv = clamp((d - f(x - a * .035, y - b * .035, z - c * .035)) / .035, 0, 1); cv = ss(.98, .55, cv); }
    A[i * 3] = ao; A[i * 3 + 1] = cv; A[i * 3 + 2] = inner;
  }
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('aux', new THREE.BufferAttribute(A, 3)); return g;
}
let sd = 7; const rand = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
function fracture(g, f, count, part) {
  const { d, n: [nx, ny, nz], lo, c } = g, seeds = []; let guard = 0;
  while (seeds.length < count && guard++ < 60000) { const i = floor(rand() * d.length); if (d[i] > -.012) continue; const p = [lo[0] + i % nx * c, lo[1] + floor(i / nx) % ny * c, lo[2] + floor(i / nx / ny) * c]; if (seeds.every(s => hypot(s[0] - p[0], s[1] - p[1], s[2] - p[2]) > .17 - guard * .000006)) seeds.push(p); }
  const near = (x, y, z) => { let b = 0, bd = 1e9; for (let i = 0; i < seeds.length; i++) { const s = seeds[i], q = (x - s[0]) ** 2 + (y - s[1]) ** 2 + (z - s[2]) ** 2; if (q < bd) { bd = q; b = i; } } return b; };
  const W = .035, wx = (x, y, z) => x + W * noise3(x, y, z), wy = (x, y, z) => y + W * noise3(y + 4, z, x), wz = (x, y, z) => z + W * noise3(z, x + 9, y);
  const bb = seeds.map(() => [[1e9, 1e9, 1e9], [-1, -1, -1], 0, 0, 0, 0]);
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { if (d[i + nx * (j + ny * k)] > 0) continue; const x = lo[0] + i * c, y = lo[1] + j * c, z = lo[2] + k * c, b = bb[near(wx(x, y, z), wy(x, y, z), wz(x, y, z))]; for (const [q, v] of [[0, i], [1, j], [2, k]]) { if (v < b[0][q]) b[0][q] = v; if (v > b[1][q]) b[1][q] = v; } b[2] += x; b[3] += y; b[4] += z; b[5]++; }
  return seeds.map((s, i) => {
    const b = bb[i]; if (b[5] < 6) return null; const pl = seeds.filter(q => q !== s && hypot(q[0] - s[0], q[1] - s[1], q[2] - s[2]) < .9).map(q => { const l = hypot(q[0] - s[0], q[1] - s[1], q[2] - s[2]); return [(q[0] - s[0]) / l, (q[1] - s[1]) / l, (q[2] - s[2]) / l, ((q[0] ** 2 + q[1] ** 2 + q[2] ** 2) - (s[0] ** 2 + s[1] ** 2 + s[2] ** 2)) / 2 / l]; });
    const A = b[0].map(v => max(0, v - 2)), B = b[1].map((v, q) => min(g.n[q] - 1, v + 2));
    const m = nets(g, A, B, (v, x, y, z) => { if (v > .05) return v; const X = wx(x, y, z), Y = wy(x, y, z), Z = wz(x, y, z); for (const p of pl) { const q = p[0] * X + p[1] * Y + p[2] * Z - p[3]; if (q > v) v = q; } return v; });
    if (m.idx.length < 24) return null; const cen = new THREE.Vector3(b[2] / b[5], b[3] / b[5], b[4] / b[5]), pts = [];
    for (const D of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [1, 1, 1], [-1, 1, 1], [1, -1, 1], [1, 1, -1], [-1, -1, 1], [-1, 1, -1], [1, -1, -1], [-1, -1, -1]]) { let bi = 0, bv = -1e9; for (let q = 0; q < m.pos.length; q += 3) { const v = m.pos[q] * D[0] + m.pos[q + 1] * D[1] + m.pos[q + 2] * D[2]; if (v > bv) { bv = v; bi = q; } } pts.push(new THREE.Vector3(m.pos[bi], m.pos[bi + 1], m.pos[bi + 2]).sub(cen)); }
    return { geo: geo(m, f, false), cen, pts, vol: b[5] * c ** 3, part };
  }).filter(Boolean);
}
export function sculpt(type, cell) {
  const p = P[type], whole = g => nets(g, [0, 0, 0], g.n.map(v => v - 1), v => v), m = .05;
  const gb = sample(p.body, [-.56, -m, -.6], [.56, p.h + .08, .72], cell), ga = sample(p.armf, [-.6, .2, -.16], [-.04, p.h + .3, .62], cell);
  const body = geo(whole(gb), p.body, true), arm = geo(whole(ga), p.armf, true), pv = new THREE.Vector3(...p.arm);
  const chunks = [...fracture(gb, p.body, type === 'pawn' ? 13 : 19, 0), ...fracture(ga, p.armf, 4, 1)];
  return { body, arm, chunks, pivot: pv, eye: new THREE.Vector3(...p.eye), h: p.h };
}

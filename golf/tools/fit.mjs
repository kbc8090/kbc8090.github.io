// Works out the arms, wrists and club for the good swing and for every fault, and writes golf/src/2-swings.js.
// The body moves as good-swing.js and faults.mjs say. The clubhead always comes back to the ball, at the right angle,
// and the wrists, forearms and elbows never go further than real ones can.
// From the top folder: node golf/tools/fit.mjs (everything), or with "good" or a fault's name (only that one).
import { execFile } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { promisify } from 'node:util';
import { runInNewContext } from 'node:vm';
import { gunzipSync } from 'node:zlib';
import { FAULTS } from './faults.mjs';

export function load(files) {
	const code = files.map((f) => readFileSync(f, 'utf8')).join('\n');
	const tools = runInNewContext(`${code}\n;({ V, Q, curve, smooth, body, TOP, HIT, END, GUESS: typeof GUESS === 'undefined' ? null : GUESS, BASE: typeof BASE === 'undefined' ? null : BASE, SWINGS: typeof SWINGS === 'undefined' ? null : SWINGS })`, { Math, Float32Array });
	const data = gunzipSync(readFileSync('golf/golfer.bin')), meta = JSON.parse(data.subarray(4, 4 + data.readUInt32LE(0)));
	return { ...tools, meta, man: tools.body(meta) };
}
const deg = (x) => x * 180 / Math.PI;
// How a wrist bends: back (+) or bowed (-), and up toward the thumb (+) or down (-)
export function wrist({ V, Q, meta }, pose, s) {
	const h = meta.hands[s], f = Q.rot(Q.inv(pose.R[`hand${s}`]), V.norm(V.sub(pose.P[`hand${s}`], pose.P[`la1${s}`]))), o = V.dot(f, h.out);
	return { back: deg(Math.atan2(V.dot(f, h.palm), o)), up: -deg(Math.atan2(V.dot(f, h.across), o)) };
}
export const knee = ({ V }, { P }, s) => deg(Math.acos(V.dot(V.norm(V.sub(P[`ll1${s}`], P[`ul2${s}`])), V.norm(V.sub(P[`foot${s}`], P[`ll1${s}`])))));

/* The words in faults.mjs */
export const MOMENTS = { setup: 0, 'club level going back': 0.3, 'halfway back': 0.48, top: 0.8, 'start down': 0.87, 'halfway down': 0.94, 'club level coming down': 1.018, 'just before the ball': 1.04, ball: 1.06, 'just after': 1.105, 'halfway through': 1.2, finish: 1.65 };
const BODY = { 'hips open': ['hipTurn', 1], 'hips toward the target': ['hipX', 0.01], 'hips toward the ball': ['hipZ', 0.01], 'hips up': ['hipY', 0.01], 'shoulders open': ['chestTurn', 1], 'bent over': ['chestLean', 1], 'leaning away from the target': ['chestSide', 1], 'right elbow away from the side': ['tuck', -0.01], 'right heel up': ['heel', 1], 'right knee toward the ball': ['kneeIn', -0.01], 'clubface open': ['face', 1], 'left arm bent': ['armLLong', -0.01] };
const AIMS = ['hands toward the target', 'hands toward the ball', 'hands up', 'clubhead toward the ball', 'club let go early', 'left wrist cupped', 'wrists cocked'];
const LIGHTS = { 'right shoulder': { clavR: 1, ua1R: 1, ua2R: 0.7, sp1: 0.35 }, 'left shoulder': { clavL: 1, ua1L: 1, ua2L: 0.7, sp1: 0.35 }, hips: { pelvis: 0.8, ul1L: 1, ul1R: 0.5, sp5: 0.3 }, 'right elbow': { ua2R: 0.8, la1R: 1, la2R: 0.35 }, 'left elbow': { ua2L: 0.8, la1L: 1, la2L: 0.35 }, wrists: { handL: 0.7, handR: 0.7, la2L: 0.8, la2R: 0.8 }, back: { sp1: 0.8, sp2: 1, sp3: 1, sp4: 0.7 }, 'left knee': { ul2L: 0.7, ll1L: 1, ll2L: 0.3 }, 'right knee': { ul2R: 0.7, ll1R: 1, ll2R: 0.3 } };

if (process.argv[1]?.endsWith('fit.mjs')) {
	const T = load(['golf/src/1-body.js', 'golf/tools/good-swing.js']), { V, curve, smooth, man, HIT } = T, only = process.argv[2];
	const over = (x, most, s) => Math.max(0, x - most) / s, copy = (S) => Object.fromEntries(Object.entries(S).map(([k, v]) => [k, v.map((q) => [...q])]));
	const at = (S) => { const C = {}; for (const k in S) C[k] = curve(S[k]); const seen = new Map(), dial = (k, u) => C[k](u); return (t) => { let q = seen.get(t); if (!q) seen.set(t, q = man(t, dial)); return q; }; };
	const when = (name) => { if (!(name in MOMENTS)) throw Error(`There is no moment called "${name}"`); return MOMENTS[name]; };

	// Changes some of the numbers step by step, until the list of misses that goal gives is as small as it gets
	function search(S, vars, goal, rounds = 40) {
		const first = vars.map(([k, i]) => S[k][i][1]), set = (x) => vars.forEach(([k, i], n) => { S[k][i][1] = x[n]; });
		const miss = (x) => { set(x); const r = goal(at(S)); vars.forEach(([, , s], n) => r.push((x[n] - first[n]) / s)); return r; };
		const cost = (r) => r.reduce((a, b) => a + b * b, 0), n = first.length; let x = first.slice(), r = miss(x), lam = 0.01;
		for (let round = 0; round < rounds; round++) {
			const J = x.map((_, i) => { const y = x.slice(), h = vars[i][2] / 200; y[i] += h; return miss(y).map((q, k) => (q - r[k]) / h); }), before = cost(r); let better = false;
			for (let go = 0; go < 7 && !better; go++) {
				const A = J.map((a) => J.map((b) => a.reduce((sum, q, k) => sum + q * b[k], 0))), g = J.map((a) => -a.reduce((sum, q, k) => sum + q * r[k], 0)); for (let i = 0; i < n; i++) A[i][i] = A[i][i] * (1 + lam) + 1e-9;
				for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const f = A[j][i] / A[i][i]; if (f) { for (let k = i; k < n; k++) A[j][k] -= f * A[i][k]; g[j] -= f * g[i]; } }
				const d = Array(n); for (let i = n - 1; i >= 0; i--) { let sum = g[i]; for (let k = i + 1; k < n; k++) sum -= A[i][k] * d[k]; d[i] = sum / A[i][i]; }
				const y = x.map((q, i) => q + Math.max(-8, Math.min(8, d[i]))), s = miss(y); if (cost(s) < cost(r)) { x = y; r = s; lam = Math.max(1e-4, lam / 3); better = true; } else lam *= 4;
			}
			if (!better || before - cost(r) < before * 1e-4) break;
		}
		set(x); if (process.env.WHY) console.error(r.length - n, r.map((q, i) => [i, +q.toFixed(1)]).filter(([, q]) => Math.abs(q) > 2.5).join(' ')); return cost(r);
	}
	const all = (S, k, s, from = 0, to = 9) => S[k].flatMap(([t], i) => (t >= from && t <= to ? [[k, i, s]] : []));
	const arms = (S, end) => [...['armL', 'armLUp'].flatMap((k) => all(S, k, 12, 0.1, 1.2)), ...all(S, 'club', 9, 0.1, end), ...all(S, 'plane', 7, 0.1, end), ...all(S, 'path', 6, 0.1, end), ...all(S, 'face', 14, 0.1, 1.05), ...all(S, 'face', 12, 1.08, end), ...all(S, 'armR', 10, 1, end), ...all(S, 'armRUp', 10, 1, end)];

	// What every swing has to do: hit the ball, stay within what a body can do, and move smoothly
	let home;
	function always(p, { path, down, speed }) {
		const r = [], d = 0.0015, v = V.mul(V.sub(p(HIT + d).club.head, p(HIT - d).club.head), 1 / (2 * d));
		r.push(...V.sub(p(HIT).club.head, home).map((x) => x / 0.0007), (deg(Math.atan2(v[2], v[0])) - path) / 0.4, (deg(Math.atan2(v[1], Math.hypot(v[0], v[2]))) + down) / 0.4, (V.len(v) - speed) / 1.5);
		for (const t of [1.06, 1.08, 1.105, 1.13]) { const q = p(t).club; r.push(...V.sub(q.lead, q.trail).map((x) => x / 0.02)); } // both arms agree while the hands change from one to the other
		for (let t = 0.05; t < 1.6; t += t > 0.78 && t < 1.2 ? 0.02 : 0.06) {
			const q = p(t); for (const s of 'LR') { const w = wrist(T, q, s); r.push(over(q.need[s], 0.996, 0.005), over(w.back, 58, 2), over(-w.back, 22, 2), over(w.up, 32, 2), over(-w.up, 40, 2), over(Math.abs(q.twist[s]), 80, 6)); }
		}
		let a, b; for (let t = 0.8; t < 1.17; t += 0.016) { const c = p(t).club; if (a) { const m = V.sub(c.head, a.head), h = V.sub(c.hands, a.hands); if (b) { if (t < 1.05) { r.push(over(V.len(b.m) * 0.95, V.len(m), 0.04)); const turn = (b.m[0] * m[1] - b.m[1] * m[0]) / (V.len(b.m) * V.len(m) + 1e-3); r.push(over(0.05, turn, 0.03)); } r.push(...V.sub(h, b.h).map((x) => x / 0.02)); } b = { m, h }; } a = c; }
		// The forearms roll evenly too, instead of snapping over at the ball
		let e, f; for (let t = 0.93; t < 1.16; t += 0.015) { const n = p(t).twist, m = [n.L, n.R]; if (e && f) r.push(...m.map((x, i) => (x - 2 * e[i] + f[i]) / 7)); f = e; e = m; }
		// The line the clubhead draws bends evenly, without wiggles: it may bend a lot, but not suddenly more or less
		const n = []; for (let t = 0.84; t < 1.19; t += 0.012) n.push(V.norm(V.sub(p(t + 0.003).club.head, p(t - 0.003).club.head)));
		for (let i = 3; i < n.length; i++) for (let c = 0; c < 3; c++) r.push((n[i][c] - 3 * n[i - 1][c] + 3 * n[i - 2][c] - n[i - 3][c]) / 0.03);
		// And it keeps flowing on the way to the finish
		const m = []; for (let t = 1.15; t < 1.66; t += 0.03) m.push(p(t).club.head);
		for (let i = 3; i < m.length; i++) for (let c = 0; c < 3; c++) r.push((m[i][c] - 3 * m[i - 1][c] + 3 * m[i - 2][c] - m[i - 3][c]) / 0.02);
		return r;
	}

	/* The good swing */
	function good() {
		const S = copy(T.GUESS);
		// Setup: the sole on the ground, the hands under the chin, the shaft at a 7 iron's angle
		const ready = (p) => { const w = [wrist(T, p, 'L'), wrist(T, p, 'R')]; return [(p.club.head[1] - 0.036) / 0.001, (p.club.hands[0] - 0.045) / 0.01, (p.club.hands[2] - (p.P.ua1L[2] + p.P.ua1R[2]) / 2 - 0.11) / 0.015, over(p.need.R, 0.99, 0.004), (w[0].back - 18) / 8, (w[0].up + 24) / 8, (w[1].back - 18) / 10, (w[1].up + 24) / 10]; };
		search(S, [['armL', 0, 20], ['armLUp', 0, 20], ['plane', 0, 0.8], ['hipY', 0, 0.002], ['chestLean', 0, 1.5]], (p) => ready(p(0)));
		home = at(S)(0).club.head;
		// The body: the head stays behind the ball, the hips stay back, and the left leg straightens. Metres from the middle
		// of the feet: toward the target, up, toward the ball. From here on the arms have to work with this body.
		const joints = [[0.94, 'head', [-0.035, 1.47, 0.237]], [1.018, 'head', [-0.045, 1.47, 0.247]], [1.04, 'head', [-0.05, 1.475, 0.247]], [1.06, 'head', [-0.05, 1.48, 0.247]], [1.08, 'head', [-0.055, 1.492, 0.235]], [1.105, 'head', [-0.055, 1.51, 0.21]], [1.15, 'head', [-0.04, 1.549, 0.148]], [1.2, 'head', [-0.005, 1.593, 0.087]], [1.3, 'head', [0.07, 1.646, -0.026]],
			[1.04, 'ua1L', [0.2, 1.325, 0.127]], [1.06, 'ua1L', [0.2, 1.345, 0.087]], [1.04, 'ua1R', [-0.15, 1.215, 0.127]], [1.06, 'ua1R', [-0.11, 1.21, 0.157]]];
		const knees = [[0.8, 'L', 30], [0.94, 'L', 32], [1.018, 'L', 20], [1.04, 'L', 13], [1.06, 'L', 8], [1.105, 'L', 5], [1.2, 'L', 5]], reach = (P, s) => V.len(V.sub(P[`foot${s}`], P[`ul1${s}`])), leg = V.len(V.sub(T.meta.joints.ll1L, T.meta.joints.ul1L)) + V.len(V.sub(T.meta.joints.footL, T.meta.joints.ll1L));
		console.log('the body', search(S, ['chestLean', 'chestSide', 'hipLean', 'hipSide', 'hipY', 'hipZ'].flatMap((k) => all(S, k, { hipY: 0.03, hipZ: 0.005, hipLean: 2, hipSide: 2 }[k] || 4, 0.9, 1.36)), (p) => {
			const r = []; for (const [t, joint, where] of joints) r.push(...V.sub(p(t).P[joint], where).map((x) => x / 0.006)); for (const [t, s, bend] of knees) r.push((knee(T, p(t), s) - bend) / 3);
			for (let t = 0.8; t < 1.7; t += 0.03) r.push(over(reach(p(t).P, 'L') / leg, 0.996, 0.002)); return r;
		}).toFixed(0));
		// The arms and the club. From 1.018 to 1.06 the numbers come from the photos.
		const hands = [[0.3, [-0.28, 0.75, 0.2], 0.03], [0.48, [-0.55, 1.24, -0.06], 0.04], [0.8, [-0.28, 1.66, -0.2], 0.04], [0.87, [-0.42, 1.52, -0.14], 0.05], [0.94, [-0.47, 1.14, 0.08], 0.03], [1.018, [-0.14, 0.775, 0.285], 0.015], [1.04, [0, 0.725, 0.29], 0.015], [1.06, [0.1, 0.71, 0.28], 0.015], [1.45, [0.16, 1.72, -0.42], 0.04], [1.65, [0.06, 1.58, -0.33], 0.02]];
		const elbow = [[0.94, [-0.24, 1.02, 0.1]], [1.018, [-0.14, 0.99, 0.12]], [1.04, [-0.07, 0.98, 0.14]]], shafts = [[1.45, [-0.85, 0, 0.5], 0.15], [1.65, [-0.33, -0.25, 0.9], 0.05]]; // the finish: the club goes around the neck
		const lead = [[0.3, 8, 0], [0.48, 4, 16], [0.8, 0, 20], [0.94, -6, 24], [1.018, -8, 14], [1.04, -6, -12], [1.06, -4, -32], [1.105, 4, -24]], trail = [[0.3, 26, 0], [0.48, 44, 6], [0.8, 54, 8], [0.94, 56, 8], [1.018, 54, 4], [1.04, 46, -12], [1.06, 36, -30], [1.105, 16, -24]]; // how far each wrist is back, and up
		const goal = (p) => {
			const r = always(p, { path: 2, down: 4, speed: 38 });
			for (const [s, list] of [['L', lead], ['R', trail]]) for (const [t, back, up] of list) { const w = wrist(T, p(t), s); r.push((w.back - back) / 6, (w.up - up) / 6); }
			for (const [t, where, s] of hands) r.push(...V.sub(p(t).club.hands, where).map((x) => x / s));
			for (const [t, where, s] of shafts) r.push(...V.sub(p(t).club.shaft, V.norm(where)).map((x) => x / s));
			for (const [t, where] of elbow) r.push(...V.sub(p(t).P.la1R, where).map((x) => x / 0.04));
			for (const [t, dz] of [[0.3, 0.02], [1.018, 0]]) { const q = p(t).club; r.push((q.head[2] - q.hands[2] - dz) / 0.05); }
			return r;
		};
		const vars = [...arms(S, 1.51), ...['armR', 'armRUp', 'club', 'plane', 'path', 'face'].flatMap((k) => all(S, k, 20, 1.6)), ...all(S, 'armRLong', 0.06, 1)];
		console.log('the good swing', search(S, vars, goal).toFixed(0)); return S;
	}

	/* A fault, or a fix of its own: the good swing, with changes */
	function changed(name, base, spec) {
		const { path, down, lights, fix, 'line from': line, 'also show': show, 'club points': points = {}, ...changes } = spec, S = copy(base), g = at(base), aim = {};
		home = g(0).club.head;
		for (const [what, list] of Object.entries(changes)) {
			for (const m in list) when(m);
			const more = curve(Object.entries(MOMENTS).map(([m, t]) => [t, list[m] ?? 0]));
			if (AIMS.includes(what)) { aim[what] = more; continue; }
			if (!BODY[what]) throw Error(`${name}: there is no change called "${what}"`);
			const [k, unit] = BODY[what], was = curve(S[k]), times = S[k].map(([t]) => t);
			for (const t of Object.values(MOMENTS)) if (more(t) && !times.some((u) => Math.abs(u - t) < 0.015)) times.push(t);
			S[k] = times.sort((a, b) => a - b).map((t) => { const x = was(t) + more(t) * unit; return [t, k === 'tuck' ? Math.max(0, x) : x]; });
		}
		// Which way the club points: as told at those moments, on the way from one to the next, and otherwise as the good swing does
		const names = Object.keys(MOMENTS), way = [0, 1, 2].map((i) => curve(names.map((m) => [MOMENTS[m], V.norm(points[m] ?? g(MOMENTS[m]).club.shaft)[i]]))); for (const m in points) when(m);
		const told = (t) => names.some((m, i) => (points[m] || points[names[i + 1]]) && t >= MOMENTS[m] && t <= MOMENTS[names[i + 1]]);
		for (const m in points) { const t = when(m), [x, y, z] = V.norm(points[m]); if (t > 0.4 && t < 1) { S.club.find((q) => q[0] === t)[1] = -180 - deg(Math.asin(x)); S.plane.find((q) => q[0] === t)[1] = deg(Math.atan2(y, -z)); } } // a start for the search
		const by = (what, t) => (aim[what] ? aim[what](t) : 0), C = {}; for (const k in base) C[k] = curve(base[k]);
		// Where the hands and the club should be at each moment: where the good swing has them, plus the changes
		const plan = [0.15, 0.3, 0.48, 0.65, 0.8, 0.87, 0.91, 0.94, 0.98, 1.018, 1.04, 1.06, 1.08, 1.105, 1.17, 1.3].map((t) => {
			const q = g(t), club = man(t, (k, u) => C[k](u) + (k === 'club' ? by('club let go early', t) : 0)).club;
			const hands = V.add(q.club.hands, [by('hands toward the target', t) / 100, by('hands up', t) / 100, by('hands toward the ball', t) / 100]);
			return { t, hands, told: told(t), shaft: told(t) ? V.norm(way.map((c) => c(t))) : V.norm(V.add(V.mul(club.shaft, V.len(V.sub(club.head, club.hands))), [0, 0, by('clubhead toward the ball', t) / 100])), L: wrist(T, q, 'L'), R: wrist(T, q, 'R'), cup: by('left wrist cupped', t), cock: by('wrists cocked', t) };
		});
		const first = Math.min(...[...Object.values(changes), points].flatMap((list) => Object.keys(list).map(when))); // up to there it is the good swing
		const goal = (p) => {
			const r = always(p, { path, down, speed: 35 });
			// Where the club is told to go, it gets there in one flowing line
			const m = []; for (let t = 0.3; t < 0.92; t += 0.04) if (told(t)) m.push(p(t).club.head); for (let i = 3; i < m.length; i++) r.push(...m[i].map((x, c) => (x - 3 * m[i - 1][c] + 3 * m[i - 2][c] - m[i - 3][c]) / 0.02));
			for (const { t, hands, told, shaft, L, R, cup, cock } of plan) {
				const q = p(t), l = wrist(T, q, 'L'), m = wrist(T, q, 'R'), s = !told && (t < 0.8 || t > 1.07) ? 2 : 1;
				r.push(...V.sub(q.club.hands, hands).map((x) => x / 0.02 / s), ...V.sub(q.club.shaft, shaft).map((x) => x / 0.06 / s)); if (told) continue; // the wrists follow from where the club has to point
				r.push((l.back - L.back - cup) / 10, (l.up - L.up - cock) / 10, (m.back - R.back + cup) / 14, (m.up - R.up) / 14);
			}
			return r;
		};
		console.error(name, search(S, arms(S, 1.25).filter(([k, i]) => S[k][i][0] > first - 0.01), goal).toFixed(0)); return S;
	}

	const round = (S) => Object.fromEntries(Object.entries(S).map(([k, v]) => [k, v.map(([t, x]) => [t, +x.toFixed(/^hip[XYZ]$|Long$/.test(k) ? 4 : k === 'tuck' ? 2 : 1)])]));
	if (process.env.BASE) { const spec = FAULTS[only]; console.log(JSON.stringify(round(changed(`${only}${process.env.FIX ? ', the fix' : ''}`, JSON.parse(process.env.BASE), process.env.FIX ? spec.fix : spec)))); process.exit(); } // one swing, for the lines below that work them out side by side
	if (only && only !== 'good' && !FAULTS[only]) throw Error(`There is no fault called "${only}" in faults.mjs`);
	const old = only && load(['golf/src/1-body.js', 'golf/src/2-swings.js']), base = old && only !== 'good' ? old.BASE : round(good()), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
	const work = async (name, FIX) => {
		if (only && only !== name && old.SWINGS[name]) return old.SWINGS[name][FIX ? 'fix' : 'fault'];
		const { stdout, stderr } = await promisify(execFile)(process.execPath, [process.argv[1], name], { env: { ...process.env, BASE: JSON.stringify(base), FIX } }); console.log(stderr.trim()); return JSON.parse(stdout);
	};
	const faults = await Promise.all(Object.keys(FAULTS).map((name) => Promise.all([work(name, ''), FAULTS[name].fix && work(name, 'yes')])));
	const write = (o, tabs) => Object.entries(o).map(([k, v]) => `${tabs}${k}: ${JSON.stringify(v).replace(/,/g, ', ')},`).join('\n');
	const swings = Object.keys(FAULTS).map((name, n) => {
		const { lights: { fault, fix }, 'line from': line, 'also show': show } = FAULTS[name], [bad, own] = faults[n];
		const glow = [fault, fix].map(([part, from, to], i) => `{ parts: ${JSON.stringify(LIGHTS[part])}, from: ${when(from)}, to: ${when(to)}, fix: ${!!i} }`);
		const swing = (S) => (S ? `{\n\t\t\t...BASE,\n${write(Object.fromEntries(Object.entries(S).filter(([k, v]) => !same(v, base[k]))), '\t\t\t')}\n\t\t}` : 'BASE');
		const high = Math.max(0, ...[own ?? base, bad].flatMap((S) => { const p = at(S); return Array.from({ length: 30 }, (_, i) => p(0.4 + i * 0.02).club.head[1] - 2.25); })); // how much higher than usual the club gets
		return `\t'${name}': {\n\t\tfix: ${swing(own)},\n\t\tfault: ${swing(bad)},\n\t\tglow: [${glow.join(', ')}],\n${line ? `\t\tline: [${['fault', 'fix'].map((side) => (line[side] ? when(line[side]) : 'null'))}],\n` : ''}${show ? `\t\tshow: '${show}',\n` : ''}${high > 0.05 ? `\t\ttall: ${high.toFixed(2)}, // the camera steps back this much\n` : ''}\t},`;
	});
	writeFileSync('golf/src/2-swings.js', `/* Made by golf/tools/fit.mjs: change golf/tools/good-swing.js or golf/tools/faults.mjs instead.\n   Swings as dials: [time, value] points with a smooth line through them. Degrees, metres and seconds. */\nconst BASE = {\n${write(base, '\t')}\n};\n// Each fault, what it glows with and when, and where the lines of the clubhead start. The fix is the good swing, or a feel of its own.\nconst SWINGS = {\n${swings.join('\n')}\n};\n`);
}

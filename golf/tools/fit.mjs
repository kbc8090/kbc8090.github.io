// Fits arms, wrists and club to the body's movement, for each swing, staying as near the first guess as it can.
// The clubhead has to come back to the ball at the right angle, both wrists have to bend the way they do in tour
// players, and the elbows have to stay within reach.
// From the top folder: node golf/tools/fit.mjs. It rewrites the numbers in golf/src/2-swings.js and keeps the rest.
import { readFileSync, writeFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { gunzipSync } from 'node:zlib';

export function load(files) {
	const code = files.map((f) => readFileSync(f, 'utf8')).join('\n');
	const tools = runInNewContext(`${code}\n;({ V, Q, curve, smooth, body, TOP, HIT, END, GUESS: typeof GUESS === 'undefined' ? null : GUESS, SWINGS: typeof SWINGS === 'undefined' ? null : SWINGS })`, { Math, Float32Array });
	const data = gunzipSync(readFileSync('golf/golfer.bin')), meta = JSON.parse(data.subarray(4, 4 + data.readUInt32LE(0)));
	return { ...tools, meta, man: tools.body(meta) };
}
const deg = (x) => x * 180 / Math.PI;
// How a wrist bends: back (+) or bowed (-), and up toward the thumb (+) or down (-)
export function wrist({ V, Q, meta }, pose, s) {
	const h = meta.hands[s], f = Q.rot(Q.inv(pose.R[`hand${s}`]), V.norm(V.sub(pose.P[`hand${s}`], pose.P[`la1${s}`]))), o = V.dot(f, h.out);
	return { back: deg(Math.atan2(V.dot(f, h.palm), o)), up: -deg(Math.atan2(V.dot(f, h.across), o)) };
}

if (process.argv[1].endsWith('fit.mjs')) {
	const T = load(['golf/src/1-body.js', 'golf/tools/first-guess.js']), { V, curve, smooth, man, meta, GUESS, HIT, TOP } = T;
	const long = {}; for (const s of 'LR') long[s] = V.len(V.sub(meta.joints[`la1${s}`], meta.joints[`ua1${s}`])) + V.len(V.sub(meta.joints[`hand${s}`], meta.joints[`la1${s}`]));
	const need = (p, s) => p.need[s], over = (x, most, s) => Math.max(0, x - most) / s;
	const at = (S) => { const C = {}; for (const k in S) C[k] = curve(S[k]); return (t) => man(t, (k, u) => C[k](u)); };
	function search(S, vars, goal, rounds) {
		const first = vars.map(([k, i]) => S[k][i][1]), set = (x) => vars.forEach(([k, i], n) => { S[k][i][1] = x[n]; });
		const miss = (x) => { set(x); const r = goal(at(S)); vars.forEach(([, , s], n) => r.push((x[n] - first[n]) / s)); return r; };
		const cost = (r) => r.reduce((a, b) => a + b * b, 0), n = first.length; let x = first.slice(), r = miss(x), lam = 0.01;
		for (let round = 0; round < rounds; round++) {
			const J = x.map((_, i) => { const y = x.slice(); y[i] += vars[i][2] / 200; return miss(y).map((q, k) => (q - r[k]) / (vars[i][2] / 200)); }), before = cost(r); let better = false;
			for (let go = 0; go < 7 && !better; go++) {
				const A = J.map((a) => J.map((b) => a.reduce((sum, q, k) => sum + q * b[k], 0))), g = J.map((a) => -a.reduce((sum, q, k) => sum + q * r[k], 0)); for (let i = 0; i < n; i++) A[i][i] = A[i][i] * (1 + lam) + 1e-9;
				for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const f = A[j][i] / A[i][i]; if (f) { for (let k = i; k < n; k++) A[j][k] -= f * A[i][k]; g[j] -= f * g[i]; } }
				const d = Array(n); for (let i = n - 1; i >= 0; i--) { let sum = g[i]; for (let k = i + 1; k < n; k++) sum -= A[i][k] * d[k]; d[i] = sum / A[i][i]; }
				const y = x.map((q, i) => q + Math.max(-8, Math.min(8, d[i]))), s = miss(y); if (cost(s) < cost(r)) { x = y; r = s; lam = Math.max(1e-4, lam / 3); better = true; } else lam *= 4;
			}
			if (!better || before - cost(r) < before * 1e-4) break;
		}
		set(x); return cost(r);
	}
	const all = (S, k, s, from = 0, to = 9) => S[k].flatMap(([t], i) => (t >= from && t <= to ? [[k, i, s]] : []));
	const { fix, fault } = GUESS;

	/* 1. Address: the sole on the ground, the hands under the chin, the shaft at a 7 iron's angle */
	const ready = (p) => { const w = [wrist(T, p, 'L'), wrist(T, p, 'R')]; return [(p.club.head[1] - 0.036) / 0.001, (p.club.hands[0] - 0.045) / 0.01, (p.club.hands[2] - (p.P.ua1L[2] + p.P.ua1R[2]) / 2 - 0.11) / 0.02, over(need(p, 'R'), 0.99, 0.004), (w[0].back - 18) / 8, (w[0].up + 24) / 8, (w[1].back - 18) / 10, (w[1].up + 24) / 10]; };
	fix.armLUp[0][1] = -45;
	console.log('address', search(fix, [['armL', 0, 20], ['armLUp', 0, 20], ['plane', 0, 0.8], ['hipY', 0, 0.004], ['chestLean', 0, 1]], (p) => ready(p(0)), 40).toFixed(1));
	for (const k in fault) fault[k] = fault[k].map((q) => [...q]); // its own numbers: the two searches must not change each other's
	for (const k of ['armL', 'armLUp', 'plane', 'hipY', 'chestLean']) fault[k] = [[0, fix[k][0][1]], ...fault[k].slice(1).map((q) => [...q])];
	const ready_ = at(fix)(0).club, home = ready_.head;
	console.log('hands', ready_.hands.map((x) => x.toFixed(3)), 'ball', home.map((x) => x.toFixed(3)), 'lean', fix.chestLean[0][1].toFixed(1), 'plane', fix.plane[0][1].toFixed(1));

	// One more point early in the downswing, so the clubhead can leave the top in one smooth curve
	for (const S of [fix, fault]) for (const k of ['armL', 'armLUp', 'club', 'plane', 'path', 'face']) { const c = curve(S[k]), i = S[k].findIndex(([t]) => t > 0.87); S[k].splice(i, 0, [0.87, c(0.87)]); }

	/* 2. The rest. Each line: when, then for the lead and the trail wrist how far back and up. */
	const goals = {
		fix: { path: 2, down: 4, speed: 37, lead: [[0.3, 8, 0], [0.48, 4, 16], [0.8, 0, 20], [0.94, -6, 22], [1.015, -8, 8], [1.06, -4, -24], [1.105, 2, -20]], trail: [[0.3, 26, 0], [0.48, 44, 6], [0.8, 52, 8], [0.94, 52, 6], [1.015, 48, 0], [1.06, 32, -14], [1.105, 14, -14]], hands: [[0.8, [-0.26, 1.53, -0.16]], [0.94, [-0.44, 1.1, 0.02]], [1.015, [-0.22, 0.76, 0.26]], [1.06, [0.1, ready_.hands[1] + 0.02, ready_.hands[2] + 0.01]]], club: [[0.3, 0.02], [1.015, -0.03]] },
		fault: { path: -7, down: 6, speed: 34, lead: [[0.3, 8, 0], [0.48, 4, 16], [0.8, 0, 20], [0.94, 4, 20], [1.015, 4, 4], [1.06, 2, -24], [1.105, 6, -20]], trail: [[0.3, 26, 0], [0.48, 44, 6], [0.8, 52, 8], [0.94, 46, 6], [1.015, 38, -2], [1.06, 26, -16], [1.105, 12, -14]], hands: [[0.8, [-0.26, 1.53, -0.16]], [0.94, [-0.4, 1.09, 0.18]], [1.015, [-0.2, 0.77, 0.38]], [1.06, [0.06, ready_.hands[1] + 0.02, ready_.hands[2] + 0.01]]], club: [[0.3, 0.02], [1.015, 0.12]] },
	};
	const goal = (o) => (p) => {
		const r = [], d = 0.0015, hit = p(HIT), v = V.mul(V.sub(p(HIT + d).club.head, p(HIT - d).club.head), 1 / (2 * d));
		r.push(...V.sub(hit.club.head, home).map((x) => x / 0.0015), (deg(Math.atan2(v[2], v[0])) - o.path) / 0.4, (deg(Math.atan2(v[1], Math.hypot(v[0], v[2]))) + o.down) / 0.4, (V.len(v) - o.speed) / 1.5);
		for (const [s, list] of [['L', o.lead], ['R', o.trail]]) for (const [t, back, up] of list) { const w = wrist(T, p(t), s); r.push((w.back - back) / 6, (w.up - up) / 6); }
		for (const [t, where] of o.hands) r.push(...V.sub(p(t).club.hands, where).map((x) => x / (t === HIT ? 0.015 : 0.05)));
		for (const [t, dz] of o.club) { const q = p(t).club; r.push((q.head[2] - q.hands[2] - dz) / 0.05); }
		for (const t of [1.06, 1.08, 1.105, 1.13]) { const q = p(t).club; r.push(...V.sub(q.lead, q.trail).map((x) => x / 0.02)); } // both arms agree while the hands change from one to the other
		// Within reach, wrists never past what they can do, and no jerks, all the way through
		let a, b; for (let t = 0.05; t < 1.6; t += t > 0.78 && t < 1.2 ? 0.02 : 0.06) {
			const q = p(t); for (const s of 'LR') { const w = wrist(T, q, s); r.push(over(need(q, s), 0.992, 0.006), over(w.back, 60, 4), over(-w.back, 22, 4), over(w.up, 30, 4), over(-w.up, 28, 4)); }
		}
		for (let t = 0.8; t < 1.17; t += 0.016) { const c = p(t).club; if (a) { const m = V.sub(c.head, a.head), h = V.sub(c.hands, a.hands); if (b) { if (t < 1.05) { r.push(over(V.len(b.m) * 0.95, V.len(m), 0.04)); const turn = (b.m[0] * m[1] - b.m[1] * m[0]) / (V.len(b.m) * V.len(m) + 1e-3); r.push(over(0.05, turn, 0.03)); } r.push(...V.sub(h, b.h).map((x) => x / 0.02)); } b = { m, h }; } a = c; }
		// The clubhead turns evenly: no wiggles in the line it draws
		let u, w; for (let t = 0.835; t < 1.18; t += 0.015) { const m = V.sub(p(t + 0.004).club.head, p(t - 0.004).club.head), n = V.norm(m); if (u && w) r.push(...n.map((x, i) => (x - 2 * u[i] + w[i]) / (t < 1.02 ? 0.045 : 0.09))); w = u; u = n; }
		return r;
	};
	for (const [name, S] of [['fix', fix], ['fault', fault]]) {
		const vars = [...all(S, 'chestLean', 2.5, 0.9, 1.2), ...all(S, 'hipLean', 2.5, 0.9, 1.2), ...all(S, 'hipY', 0.012, 0.9, 1.2), ...all(S, 'hipZ', 0.012, 0.9, 1.2), ...all(S, 'chestSide', 2, 0.9, 1.2), ...all(S, 'armL', 12, 0.1, 1.2), ...all(S, 'armLUp', 12, 0.1, 1.2), ...all(S, 'club', 9, 0.1, 1.5), ...all(S, 'plane', 7, 0.1, 1.5), ...all(S, 'path', 6, 0.1, 1.2), ...all(S, 'face', 14, 0.1, 1.05), ...all(S, 'face', 12, 1.08, 1.65), ...all(S, 'armR', 10, 1, 1.5), ...all(S, 'armRUp', 10, 1, 1.5)];
		console.log(name, search(S, vars, goal(goals[name]), 40).toFixed(1));
	}
	const round = (S) => Object.fromEntries(Object.entries(S).map(([k, v]) => [k, v.map(([t, x]) => [t, +x.toFixed(/^hip[XYZ]$|Long$/.test(k) ? 4 : 1)])]));
	const good = round(fix), bad = round(fault), write = (o) => Object.entries(o).map(([k, v]) => `${k}: ${JSON.stringify(v).replace(/,/g, ', ')},`);
	const old = readFileSync('golf/src/2-swings.js', 'utf8'), from = old.indexOf('const OVER_THE_TOP'), to = old.indexOf('// What glows');
	writeFileSync('golf/src/2-swings.js', `${old.slice(0, from)}const OVER_THE_TOP = {\n\tfix: {\n\t\t${write(good).join('\n\t\t')}\n\t},\n};\nOVER_THE_TOP.fault = {\n\t...OVER_THE_TOP.fix,\n\t${write(Object.fromEntries(Object.entries(bad).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(good[k])))).join('\n\t')}\n};\n\n${old.slice(to)}`);
}

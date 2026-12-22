/* Made by build.mjs from golf/src */
const GOLFER = '/golf/golfer.bin?v=cba81a57';
/* The golfer's body. Everything is worked out from a few "dials" that change over the swing, such as how
   far the hips have turned. World: x points at the target, y up, z from the golfer to the ball. Metres. */
const V = {
	add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
	mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
	cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
	len: (a) => Math.hypot(...a), norm: (a) => V.mul(a, 1 / (V.len(a) || 1)), mix: (a, b, k) => V.add(V.mul(a, 1 - k), V.mul(b, k)),
	flat: (a, n) => V.norm(V.sub(a, V.mul(n, V.dot(a, n)))), // the part of a that is square to n
};
const RAD = Math.PI / 180;
// Rotations are quaternions [x, y, z, w]
const Q = {
	id: [0, 0, 0, 1],
	axis: (n, a) => { const s = Math.sin(a / 2); return [n[0] * s, n[1] * s, n[2] * s, Math.cos(a / 2)]; },
	mul: (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]],
	inv: (a) => [-a[0], -a[1], -a[2], a[3]],
	rot: (q, v) => { const t = V.mul(V.cross(q, v), 2); return V.add(V.add(v, V.mul(t, q[3])), V.cross(q, t)); },
	slerp: (a, b, k) => {
		let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; if (d < 0) { b = b.map((x) => -x); d = -d; }
		const o = Math.acos(Math.min(1, d)); const [p, q] = o < 1e-4 ? [1 - k, k] : [Math.sin((1 - k) * o) / Math.sin(o), Math.sin(k * o) / Math.sin(o)];
		const r = a.map((x, i) => x * p + b[i] * q), l = Math.hypot(...r); return r.map((x) => x / l);
	},
	// From three square directions (columns) to a quaternion
	frame: (x, y, z) => {
		const t = x[0] + y[1] + z[2]; let q;
		if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; }
		else if (x[0] > y[1] && x[0] > z[2]) { const s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2; q = [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
		else if (y[1] > z[2]) { const s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2; q = [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
		else { const s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2; q = [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s]; }
		return q;
	},
	aim: (along, side) => { const s = V.flat(side, along); return Q.frame(along, s, V.cross(along, s)); }, // one direction exactly, the other as near as it goes
	turn: (a1, s1, a2, s2) => Q.mul(Q.aim(a2, s2), Q.inv(Q.aim(a1, s1))), // takes the first pair of directions to the second
	twist: (q, n) => { const d = q[0] * n[0] + q[1] * n[1] + q[2] * n[2], l = Math.hypot(d, q[3]) || 1; let r = [n[0] * d / l, n[1] * d / l, n[2] * d / l, q[3] / l]; if (r[3] < 0) r = r.map((x) => -x); return r; }, // only the part of q about n
};
// A smooth line through [time, value] points that never goes past them
function curve(keys) {
	const n = keys.length, d = [], m = [];
	for (let i = 0; i < n - 1; i++) d.push((keys[i + 1][1] - keys[i][1]) / (keys[i + 1][0] - keys[i][0]));
	for (let i = 0; i < n; i++) {
		if (!i || i === n - 1) { m.push(0); continue; }
		const h0 = keys[i][0] - keys[i - 1][0], h1 = keys[i + 1][0] - keys[i][0];
		m.push(d[i - 1] * d[i] <= 0 ? 0 : (3 * (h0 + h1)) / ((2 * h1 + h0) / d[i - 1] + (h1 + 2 * h0) / d[i]));
	}
	return (t) => {
		if (t <= keys[0][0]) return keys[0][1]; if (t >= keys[n - 1][0]) return keys[n - 1][1];
		let i = 0; while (t > keys[i + 1][0]) i++;
		const h = keys[i + 1][0] - keys[i][0], u = (t - keys[i][0]) / h, v = 1 - u;
		return keys[i][1] * (1 + 2 * u) * v * v + m[i] * h * u * v * v + keys[i + 1][1] * u * u * (3 - 2 * u) - m[i + 1] * h * u * u * v;
	};
}
const smooth = (a, b, t) => { const u = Math.min(1, Math.max(0, (t - a) / (b - a))); return u * u * (3 - 2 * u); };

const TOP = 0.8, HIT = 1.06, END = 1.65; // seconds, at the tempo of a tour player
const CLUB = 0.94, HOLD = 0.115;         // its length, and where the middle of the hands is
function body(meta) {
	const J = {}; for (const [k, p] of Object.entries(meta.joints)) J[k] = [p[0], p[1] - meta.floor, p[2]];
	// Where the club lies in each hand, and how far from its end
	const grip = {}; for (const s of 'LR') { const { at, along, palm, place } = meta.hands[s]; grip[s] = { at: [at[0], at[1] - meta.floor, at[2]], along, palm, from: place - HOLD }; }
	const D = (a, b) => V.sub(J[b], J[a]);
	const arm = {}; for (const s of 'LR') arm[s] = { up: V.len(D('ua1' + s, 'la1' + s)), low: V.len(D('la1' + s, 'hand' + s)) };
	const leg = {}; for (const s of 'LR') leg[s] = { up: V.len(D('ul1' + s, 'll1' + s)), low: V.len(D('ll1' + s, 'foot' + s)) };
	// Leaning: towards the ball and away from the target, then turned about the spine
	const lean = (fwd, away, turn) => { const up = V.norm([-Math.tan(away * RAD), 1, Math.tan(fwd * RAD)]); const n = V.cross([0, 1, 0], up), l = V.len(n); return Q.mul(l < 1e-6 ? Q.id : Q.axis(V.mul(n, 1 / l), Math.asin(Math.min(1, l))), Q.axis([0, 1, 0], turn * RAD)); };
	// Two bones from a to c, bending towards the pole
	function bend(a, c, l1, l2, pole) {
		let v = V.sub(c, a), d = V.len(v); const far = (l1 + l2) * 0.9985; if (d > far) { c = V.add(a, V.mul(v, far / d)); d = far; }
		const n = V.norm(V.sub(c, a)), k = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)), side = V.flat(pole, n);
		return { mid: V.add(V.add(a, V.mul(n, k)), V.mul(side, h)), end: c, side };
	}

	return function pose(t, dial, shift = [0, 0, 0]) {
		const R = {}, P = {}, need = {}, twist = {}; const g = (k) => dial(k, t);
		R.pelvis = lean(g('hipLean'), g('hipSide'), g('hipTurn')); R.sp1 = lean(g('chestLean'), g('chestSide'), g('chestTurn'));
		P.pelvis = [g('hipX'), J.pelvis[1] + g('hipY'), -0.17 + g('hipZ')];
		// Between hips and chest the spine turns bit by bit. The short way round, whatever the angles.
		const steps = { sp5: 0.12, sp4: 0.32, sp3: 0.55, sp2: 0.8 }; for (const [b, k] of Object.entries(steps)) R[b] = Q.slerp(R.pelvis, R.sp1, k);
		const put = (b, from) => { P[b] = V.add(P[from], Q.rot(R[from], D(from, b))); };
		put('sp5', 'pelvis'); put('sp4', 'sp5'); put('sp3', 'sp4'); put('sp2', 'sp3'); put('sp1', 'sp2'); put('neck', 'sp1');
		const chest = (v) => Q.rot(R.sp1, v);

		/* The club: an angle in the swing plane, how steep that plane is, where it points, and the face */
		const a = g('club') * RAD, b = g('plane') * RAD, roll = g('face') * RAD, yaw0 = Q.axis([0, 1, 0], -g('path') * RAD);
		const down = Q.rot(yaw0, [0, -Math.sin(b), Math.cos(b)]), out = Q.rot(yaw0, [0, Math.cos(b), Math.sin(b)]), line = Q.rot(yaw0, [1, 0, 0]);
		const shaft = V.add(V.mul(down, Math.cos(a)), V.mul(line, Math.sin(a)));
		const flat = V.add(V.mul(down, -Math.sin(a)), V.mul(line, Math.cos(a))), face = V.add(V.mul(flat, Math.cos(roll)), V.mul(out, Math.sin(roll)));

		/* The shoulder follows the arm part of the way. Into the ball the left one reaches and the right one holds back. */
		const give = { L: 0.24 + 0.2 * (smooth(0.94, 1.05, t) - smooth(1.07, 1.2, t)), R: 0.42 - 0.34 * (smooth(0.88, 1.03, t) - smooth(1.06, 1.17, t)) }, base = {}, blade = (s, to) => {
			const rest = chest(V.norm(V.add(D('clav' + s, 'ua1' + s), [0, 0, 0.02]))), want = V.norm(V.sub(to, base[s])), ang = Math.acos(Math.max(-1, Math.min(1, V.dot(rest, want))));
			const q = Q.mul(Q.axis(V.norm(V.cross(rest, want)), Math.min(ang * give[s], 30 * RAD)), R.sp1); return [q, V.add(base[s], Q.rot(q, D('clav' + s, 'ua1' + s)))];
		};
		/* The hands: on a straight left arm until after impact, then on a straight right arm */
		const point = (h, e) => { h *= RAD; e *= RAD; return chest([Math.sin(h) * Math.cos(e), Math.sin(e), Math.cos(h) * Math.cos(e)]); };
		const from = (s, h, e, long) => { // where the grip is when this arm points this way
			const dir = V.mul(point(h, e), long * (arm[s].up + arm[s].low)); let w = V.add(base[s], dir); for (let i = 0; i < 4; i++) w = V.add(blade(s, w)[1], dir);
			return V.sub(V.sub(w, Q.rot(R['hand' + s], V.sub(J['hand' + s], grip[s].at))), V.mul(shaft, grip[s].from));
		};
		for (const s of 'LR') { // The hand holds the grip with the palm facing along the clubface
			base[s] = V.add(P.sp1, chest(D('sp1', 'clav' + s)));
			R['hand' + s] = Q.turn(grip[s].along, grip[s].palm, shaft, Q.rot(Q.axis(shaft, (s === 'L' ? -14 : 22) * RAD), V.mul(face, s === 'L' ? -1 : 1)));
		}
		const lead = from('L', g('armL'), g('armLUp'), g('armLLong')), trail = from('R', g('armR'), g('armRUp'), g('armRLong'));
		const hands = V.add(V.mix(lead, trail, smooth(HIT + 0.01, HIT + 0.1, t)), shift);
		const club = { hands, shaft, face, lead, trail, butt: V.add(hands, V.mul(shaft, -HOLD)), head: V.add(hands, V.mul(shaft, CLUB - HOLD)) };
		club.toe = V.add(V.mul(shaft, 0.5), V.mul(V.norm(V.cross(shaft, face)), 0.866)); club.sweet = V.add(club.head, V.mul(club.toe, 0.026));

		for (const s of 'LR') {
			const sg = s === 'L' ? 1 : -1;
			const on = V.add(hands, V.mul(shaft, grip[s].from));
			const wrist = V.add(on, Q.rot(R['hand' + s], V.sub(J['hand' + s], grip[s].at)));
			const [cq, joint] = blade(s, wrist), gap = V.sub(wrist, joint); need[s] = V.len(gap) / (arm[s].up + arm[s].low); R['clav' + s] = cq; P['clav' + s] = base[s];
			// Just out of reach: the shoulder gives a little, so the hand never leaves the grip
			const sh = V.add(joint, V.mul(V.norm(gap), Math.min(0.03, Math.max(0, V.len(gap) - (arm[s].up + arm[s].low) * 0.998))));
			const pole = s === 'L' ? V.mix(V.add([0.25, -1, 0], chest([0.2, 0, -0.25])), [-0.1, -1, 0.1], smooth(HIT + 0.05, HIT + 0.3, t)) : V.mix(V.mix(V.add([-0.15, -1, 0], chest([-0.35, 0, -0.35])), V.add([0.1, -1, -0.3], chest([0.2, 0, -0.6])), g('tuck')), [-0.1, -1, -0.2], smooth(HIT, HIT + 0.2, t)); // the right elbow: loose, or tucked in front of the hip
			const k = bend(sh, wrist, arm[s].up, arm[s].low, pole);
			const u0 = V.norm(D('ua1' + s, 'la1' + s)), f0 = V.norm(D('la1' + s, 'hand' + s)), h0 = V.norm(V.cross(u0, f0));
			const u1 = V.norm(V.sub(k.mid, sh)), f1 = V.norm(V.sub(k.end, k.mid)), h1 = V.norm(V.cross(k.side, u1).map((x) => -x));
			const hinge = V.mul(h1, V.dot(V.cross(u1, f1), h1) < 0 ? -1 : 1);
			R['ua2' + s] = Q.turn(u0, h0, u1, hinge); const low = Q.turn(f0, h0, f1, hinge);
			const free = Q.mul(Q.inv(R['clav' + s]), R['ua2' + s]), tw = Q.twist(free, u0);
			R['ua1' + s] = Q.mul(R['ua2' + s], Q.inv(Q.slerp(Q.id, tw, 0.5)));
			const wr = Q.twist(Q.mul(Q.inv(low), R['hand' + s]), f0); twist[s] = 2 * Math.atan2(V.dot(wr, f0), wr[3]) / RAD; R['la1' + s] = Q.mul(low, Q.slerp(Q.id, wr, 0.3)); R['la2' + s] = Q.mul(low, Q.slerp(Q.id, wr, 0.72));
			P['ua1' + s] = sh; P['ua2' + s] = V.add(sh, Q.rot(R['ua2' + s], D('ua1' + s, 'ua2' + s))); P['la1' + s] = k.mid; P['la2' + s] = V.add(k.mid, Q.rot(low, D('la1' + s, 'la2' + s))); P['hand' + s] = k.end;

			/* Legs: the feet stay where they are, the knees point the way of the toes */
			const flare = (s === 'L' ? 22 : -6) * RAD, spin = g('heelTurn') * RAD * (s === 'R'), lift = s === 'R' ? g('heel') * RAD : 0;
			const yaw = Q.axis([0, 1, 0], flare + spin), foot = Q.mul(yaw, Q.axis([1, 0, 0], lift));
			const toe0 = V.add([sg * 0.225, J['foot' + s][1], 0], Q.rot(Q.axis([0, 1, 0], flare), D('foot' + s, 'toe' + s)));
			R['foot' + s] = foot; R['toe' + s] = yaw; P['toe' + s] = toe0;
			const ankle = V.sub(toe0, Q.rot(foot, D('foot' + s, 'toe' + s))); P['foot' + s] = ankle;
			const hip = V.add(P.pelvis, Q.rot(R.pelvis, D('pelvis', 'ul1' + s)));
			const kp = V.add(Q.rot(yaw, [s === 'R' ? 1.1 * g('kneeIn') : 0, 0, 1]), Q.rot(R.pelvis, [0, 0, 0.8])), kn = bend(hip, ankle, leg[s].up, leg[s].low, kp);
			const x0 = [1, 0, 0], t0 = V.norm(D('ul1' + s, 'll1' + s)), c0 = V.norm(D('ll1' + s, 'foot' + s)), t1 = V.norm(V.sub(kn.mid, hip)), c1 = V.norm(V.sub(kn.end, kn.mid)), kx = V.norm(V.cross(kn.side, t1).map((x) => -x));
			const kxs = V.mul(kx, V.dot(kx, Q.rot(yaw, x0)) < 0 ? -1 : 1);
			R['ul2' + s] = Q.turn(t0, x0, t1, kxs); R['ul1' + s] = Q.slerp(R.pelvis, R['ul2' + s], 0.6); R['ll1' + s] = Q.turn(c0, x0, c1, kxs);
			const st = Q.twist(Q.mul(Q.inv(R['ll1' + s]), foot), c0); R['ll2' + s] = Q.mul(R['ll1' + s], Q.slerp(Q.id, st, 0.5));
			P['ul1' + s] = hip; P['ul2' + s] = V.add(hip, Q.rot(R['ul2' + s], D('ul1' + s, 'ul2' + s))); P['ll1' + s] = kn.mid; P['ll2' + s] = V.add(kn.mid, Q.rot(R['ll1' + s], D('ll1' + s, 'll2' + s)));
		}
		/* The head looks at the ball, and follows it once it is gone */
		const eyes = V.add(P.neck, [0, 0.12, 0.05]), look = (p, u) => { const f = V.norm(V.sub(p, eyes)); return Q.turn([0, -0.2588, 0.9659], [0, 1, 0], f, u); };
		const at = look([0.05, 0, 0.75], V.add(chest([0, 1, 0]), [0, 0.6, 0])), away = look([6, 1.1, 0.4], [0, 1, 0]);
		R.head = Q.slerp(at, away, smooth(HIT + 0.06, HIT + 0.42, t)); R.neck = Q.slerp(R.sp1, R.head, 0.5); put('head', 'neck');
		return { R, P, club, need, twist, turn: g('chestTurn') };
	};
}

/* Made by golf/tools/fit.mjs: change golf/tools/good-swing.js or golf/tools/faults.mjs instead.
   Swings as dials: [time, value] points with a smooth line through them. Degrees, metres and seconds. */
const BASE = {
	hipTurn: [[0, 0], [0.3, -18], [0.48, -34], [0.73, -44], [0.8, -42], [0.94, -5], [1.018, 23], [1.06, 40], [1.105, 54], [1.2, 74], [1.4, 92], [1.65, 98]],
	hipLean: [[0, 25], [0.48, 25], [0.8, 24], [0.94, 28.7], [1.018, 32.6], [1.06, 29.4], [1.105, 19.1], [1.2, 7.5], [1.4, 2], [1.65, -2]],
	hipSide: [[0, 1], [0.8, 1], [0.94, 2.2], [1.018, -0.2], [1.06, -2.3], [1.105, 4], [1.2, 7.3], [1.65, 1]],
	hipX: [[0, 0], [0.3, -0.01], [0.5, -0.008], [0.68, 0.003], [0.8, 0.022], [0.94, 0.07], [1.018, 0.095], [1.06, 0.105], [1.2, 0.145], [1.65, 0.2]],
	hipY: [[0, -0.0347], [0.5, -0.046], [0.8, -0.055], [0.93, -0.0581], [1.018, -0.0646], [1.06, -0.0651], [1.105, -0.0691], [1.2, -0.0536], [1.4, -0.03], [1.65, -0.022]],
	hipZ: [[0, -0.015], [0.8, -0.02], [0.94, -0.0186], [1.018, -0.0084], [1.06, 0.009], [1.105, 0.0034], [1.2, 0.017], [1.4, 0.05], [1.65, 0.08]],
	chestTurn: [[0, 2], [0.3, -44], [0.48, -74], [0.8, -96], [0.87, -84], [0.94, -50], [1.018, -10], [1.06, 24], [1.105, 48], [1.17, 76], [1.3, 108], [1.65, 132]],
	chestLean: [[0, 33.5], [0.8, 40], [0.94, 39.5], [1.018, 35.5], [1.06, 35.1], [1.105, 32.8], [1.2, 21.8], [1.35, 7.2], [1.65, -3]],
	chestSide: [[0, 7], [0.3, 5], [0.8, 2], [0.94, 9.2], [1.018, 17.6], [1.06, 23.4], [1.105, 25.1], [1.2, 21.2], [1.35, 11.6], [1.65, 3]],
	armL: [[0, -18.8], [0.3, -12.8], [0.48, -34.5], [0.8, -65.7], [0.87, -52.6], [0.94, -43.2], [1.018, -36.4], [1.04, -42.1], [1.06, -46.6], [1.105, -36.1], [1.17, -17.2], [1.3, 0], [1.65, 0]],
	armLUp: [[0, -38.6], [0.3, -37.8], [0.48, -11.9], [0.8, 13.8], [0.87, 10.2], [0.94, -1], [1.018, -21.8], [1.04, -25.7], [1.06, -32.2], [1.105, -48.8], [1.17, -47.2], [1.3, -30], [1.65, -20]],
	armLLong: [[0, 0.98], [0.3, 0.984], [0.8, 0.986], [1.018, 0.992], [1.06, 0.994], [1.65, 0.99]],
	armR: [[0, 20], [1.06, -10.3], [1.105, 14.4], [1.17, 30.4], [1.3, 50.6], [1.45, 77.3], [1.65, 93.7]],
	armRUp: [[0, -45], [1.06, -46.7], [1.105, -45.6], [1.17, -31.1], [1.3, 2.2], [1.45, 15.2], [1.65, 8.6]],
	armRLong: [[0, 0.95], [1.02, 0.8505], [1.06, 0.876], [1.105, 0.9677], [1.17, 0.995], [1.3, 0.9591], [1.45, 0.7946], [1.65, 0.6606]],
	club: [[0, -2], [0.3, -80], [0.48, -161.9], [0.8, -231.4], [0.87, -212.5], [0.94, -162.9], [1.018, -81.5], [1.04, -46], [1.06, -6.9], [1.105, 73.8], [1.17, 153.9], [1.3, 220.1], [1.45, 259.4], [1.65, 277.4]],
	plane: [[0, 50.2], [0.3, 59.2], [0.48, 73.1], [0.8, 61.4], [0.87, 61.7], [0.94, 63.1], [1.018, 57.2], [1.04, 52.5], [1.06, 51.8], [1.105, 51.4], [1.17, 47.1], [1.3, 46.9], [1.45, 38.6], [1.65, 33.6]],
	path: [[0, 0], [0.3, -4.1], [0.48, -0.5], [0.8, 6.5], [0.87, -1.2], [0.94, -4.4], [1.018, -8.4], [1.04, -3.4], [1.06, 1.4], [1.105, 8.7], [1.17, 8.4], [1.3, 1.7], [1.45, -9.5], [1.65, -48.9]],
	face: [[0, 0], [0.3, 38.8], [0.48, 56.6], [0.8, 86.5], [0.87, 81.9], [0.94, 70.7], [1.018, 49], [1.04, 26.1], [1.06, 0], [1.105, -55.4], [1.17, -84.9], [1.3, -91.4], [1.45, -104.1], [1.65, -119.9]],
	heel: [[0, 0], [0.98, 0], [1.06, 13], [1.2, 36], [1.4, 62], [1.65, 74]],
	heelTurn: [[0, 0], [1, 0], [1.06, 10], [1.3, 30], [1.65, 52]],
	tuck: [[0, 0.6], [0.48, 0.5], [0.8, 0.5], [0.94, 0.9], [1.018, 1], [1.65, 1]],
	kneeIn: [[0, 0], [0.8, 0], [0.94, 0.3], [1.018, 0.7], [1.06, 1], [1.65, 1]],
};
// Each fault, what it glows with and when, and where the lines of the clubhead start. The fix is the good swing, or a feel of its own.
const SWINGS = {
	'over-the-top': {
		fix: BASE,
		fault: {
			...BASE,
			hipTurn: [[0, 0], [0.3, -18], [0.48, -34], [0.73, -44], [0.8, -42], [0.87, -35.1], [0.94, -23], [1.018, 3], [1.06, 21], [1.105, 37], [1.2, 62], [1.4, 87.4], [1.65, 98]],
			hipX: [[0, 0], [0.3, -0.01], [0.5, -0.0081], [0.68, -0.0038], [0.8, 0.012], [0.94, 0.03], [1.018, 0.045], [1.06, 0.055], [1.105, 0.0782], [1.2, 0.115], [1.65, 0.2]],
			chestTurn: [[0, 2], [0.3, -44], [0.48, -74], [0.8, -96], [0.87, -75], [0.94, -31], [1.018, 9], [1.04, 22.9], [1.06, 35], [1.105, 53], [1.17, 76.7], [1.3, 108], [1.65, 132]],
			chestLean: [[0, 33.5], [0.8, 40], [0.94, 41.5], [1.018, 38.5], [1.06, 38.1], [1.105, 32.8], [1.2, 21.8], [1.35, 7.2], [1.65, -3]],
			chestSide: [[0, 7], [0.3, 5], [0.8, 2], [0.94, 3.2], [1.018, 10.6], [1.06, 16.4], [1.105, 19.1], [1.2, 21.2], [1.35, 11.6], [1.65, 3]],
			armL: [[0, -18.8], [0.3, -12.8], [0.48, -34.5], [0.8, -64.5], [0.87, -56.3], [0.94, -51.6], [1.018, -47.8], [1.04, -51.8], [1.06, -52.6], [1.105, -38.2], [1.17, -13.8], [1.3, 0], [1.65, 0]],
			armLUp: [[0, -38.6], [0.3, -37.8], [0.48, -11.9], [0.8, 13.9], [0.87, 11.3], [0.94, -0.5], [1.018, -13.8], [1.04, -16.9], [1.06, -24.7], [1.105, -49.7], [1.17, -55.4], [1.3, -30], [1.65, -20]],
			armR: [[0, 20], [1.06, -21.8], [1.105, 11.6], [1.17, 33.1], [1.3, 50.6], [1.45, 77.3], [1.65, 93.7]],
			armRUp: [[0, -45], [1.06, -42.3], [1.105, -49.7], [1.17, -32.4], [1.3, 2.2], [1.45, 15.2], [1.65, 8.6]],
			club: [[0, -2], [0.3, -80], [0.48, -161.9], [0.8, -234], [0.87, -212.4], [0.94, -158.2], [1.018, -79], [1.04, -43.8], [1.06, -6], [1.105, 72.1], [1.17, 155], [1.3, 220.1], [1.45, 259.4], [1.65, 277.4]],
			plane: [[0, 50.2], [0.3, 59.2], [0.48, 73.1], [0.8, 63.8], [0.87, 72.2], [0.94, 83], [1.018, 63.4], [1.04, 53.3], [1.06, 54.4], [1.105, 53], [1.17, 46.7], [1.3, 46.9], [1.45, 38.6], [1.65, 33.6]],
			path: [[0, 0], [0.3, -4.1], [0.48, -0.5], [0.8, 7], [0.87, -0.7], [0.94, -11.2], [1.018, -21.2], [1.04, -10.8], [1.06, -2.4], [1.105, 10.6], [1.17, 11.7], [1.3, 1.7], [1.45, -9.5], [1.65, -48.9]],
			face: [[0, 0], [0.3, 38.8], [0.48, 56.6], [0.8, 85.7], [0.87, 81.6], [0.94, 83.2], [1.018, 58.8], [1.04, 30.8], [1.06, 0], [1.105, -45.3], [1.17, -80.3], [1.3, -91.4], [1.45, -104.1], [1.65, -119.9]],
			tuck: [[0, 0.6], [0.48, 0.5], [0.8, 0.5], [0.94, 0.55], [1.018, 0.7], [1.04, 0.85], [1.65, 1]],
		},
		glow: [{ parts: {"clavR":1,"ua1R":1,"ua2R":0.7,"sp1":0.35}, from: 0.87, to: 1.018, fix: false }, { parts: {"pelvis":0.8,"ul1L":1,"ul1R":0.5,"sp5":0.3}, from: 0.8, to: 0.94, fix: true }],
		tall: 0.07, // the camera steps back this much
	},
	'elbow-out': {
		fix: BASE,
		fault: {
			...BASE,
			hipTurn: [[0, 0], [0.3, -18], [0.48, -34], [0.73, -44], [0.8, -42], [0.94, -13], [1.018, 13], [1.06, 30], [1.105, 46], [1.2, 74], [1.4, 92], [1.65, 98]],
			hipX: [[0, 0], [0.3, -0.01], [0.5, -0.008], [0.68, 0.003], [0.8, 0.022], [0.94, 0.04], [1.018, 0.055], [1.06, 0.065], [1.105, 0.0882], [1.2, 0.145], [1.65, 0.2]],
			chestLean: [[0, 33.5], [0.8, 40], [0.94, 43.5], [1.018, 42.5], [1.06, 42.1], [1.105, 36.8], [1.2, 21.8], [1.35, 7.2], [1.65, -3]],
			armL: [[0, -18.8], [0.3, -12.8], [0.48, -34.5], [0.8, -65.7], [0.87, -54.7], [0.94, -45.8], [1.018, -40.8], [1.04, -44.5], [1.06, -46.6], [1.105, -37.3], [1.17, -19.3], [1.3, 0], [1.65, 0]],
			armLUp: [[0, -38.6], [0.3, -37.8], [0.48, -11.9], [0.8, 13.8], [0.87, 9.4], [0.94, 0], [1.018, -16.6], [1.04, -24.6], [1.06, -34.1], [1.105, -45.6], [1.17, -47.9], [1.3, -30], [1.65, -20]],
			armR: [[0, 20], [1.06, -11], [1.105, 11.3], [1.17, 30.4], [1.3, 50.6], [1.45, 77.3], [1.65, 93.7]],
			armRUp: [[0, -45], [1.06, -47], [1.105, -44], [1.17, -31.1], [1.3, 2.2], [1.45, 15.2], [1.65, 8.6]],
			club: [[0, -2], [0.3, -80], [0.48, -161.9], [0.8, -231.4], [0.87, -209.2], [0.94, -154.6], [1.018, -75.3], [1.04, -45.6], [1.06, -9.7], [1.105, 71.6], [1.17, 153.6], [1.3, 220.1], [1.45, 259.4], [1.65, 277.4]],
			plane: [[0, 50.2], [0.3, 59.2], [0.48, 73.1], [0.8, 61.4], [0.87, 62.6], [0.94, 60.6], [1.018, 55.1], [1.04, 51.3], [1.06, 48.1], [1.105, 49.1], [1.17, 46.8], [1.3, 46.9], [1.45, 38.6], [1.65, 33.6]],
			path: [[0, 0], [0.3, -4.1], [0.48, -0.5], [0.8, 6.5], [0.87, -0.9], [0.94, -7.6], [1.018, -14.9], [1.04, -12.5], [1.06, -5.9], [1.105, 3.2], [1.17, 7.8], [1.3, 1.7], [1.45, -9.5], [1.65, -48.9]],
			face: [[0, 0], [0.3, 38.8], [0.48, 56.6], [0.8, 86.5], [0.87, 81.7], [0.94, 68.5], [1.018, 28.6], [1.04, 11.5], [1.06, 0], [1.105, -48.1], [1.17, -84.6], [1.3, -91.4], [1.45, -104.1], [1.65, -119.9]],
			tuck: [[0, 0.6], [0.48, 0.5], [0.8, 0.5], [0.87, 0.27], [0.94, 0.1], [1.018, 0], [1.04, 0], [1.06, 0.1], [1.105, 0.7], [1.65, 1]],
		},
		glow: [{ parts: {"ua2R":0.8,"la1R":1,"la2R":0.35}, from: 0.87, to: 1.06, fix: false }, { parts: {"ua2R":0.8,"la1R":1,"la2R":0.35}, from: 0.87, to: 1.06, fix: true }],
		tall: 0.07, // the camera steps back this much
	},
	'club-to-the-sky': {
		fix: {
			...BASE,
			armL: [[0, -18.8], [0.3, -12.8], [0.48, -32.8], [0.8, -71.7], [0.87, -60.7], [0.94, -55.8], [1.018, -41.4], [1.04, -43.7], [1.06, -45.9], [1.105, -37.2], [1.17, -17.7], [1.3, 0], [1.65, 0]],
			armLUp: [[0, -38.6], [0.3, -37.8], [0.48, -14.8], [0.8, 16], [0.87, 11.1], [0.94, -1.3], [1.018, -20.8], [1.04, -25.7], [1.06, -32.1], [1.105, -49.2], [1.17, -53.3], [1.3, -30], [1.65, -20]],
			armR: [[0, 20], [1.06, -11.4], [1.105, 13.6], [1.17, 31.9], [1.3, 50.6], [1.45, 77.3], [1.65, 93.7]],
			armRUp: [[0, -45], [1.06, -46.1], [1.105, -46.9], [1.17, -32.8], [1.3, 2.2], [1.45, 15.2], [1.65, 8.6]],
			club: [[0, -2], [0.3, -80], [0.48, -142.2], [0.8, -183], [0.87, -173.5], [0.94, -141.1], [1.018, -80], [1.04, -45.5], [1.06, -5.3], [1.105, 73.6], [1.17, 153.4], [1.3, 220.1], [1.45, 259.4], [1.65, 277.4]],
			plane: [[0, 50.2], [0.3, 59.2], [0.48, 90.4], [0.8, 73.3], [0.87, 60.5], [0.94, 41.4], [1.018, 50.6], [1.04, 51], [1.06, 51.6], [1.105, 51], [1.17, 46.9], [1.3, 46.9], [1.45, 38.6], [1.65, 33.6]],
			path: [[0, 0], [0.3, -4.1], [0.48, -7.9], [0.8, -9.5], [0.87, 5], [0.94, 1.2], [1.018, 1.2], [1.04, 2.9], [1.06, 4.8], [1.105, 8.5], [1.17, 8.7], [1.3, 1.7], [1.45, -9.5], [1.65, -48.9]],
			face: [[0, 0], [0.3, 38.8], [0.48, 43.6], [0.8, 62.3], [0.87, 90.9], [0.94, 75.6], [1.018, 51.1], [1.04, 26.8], [1.06, 0], [1.105, -54.9], [1.17, -83], [1.3, -91.4], [1.45, -104.1], [1.65, -119.9]],
		},
		fault: {
			...BASE,
			hipTurn: [[0, 0], [0.3, -18], [0.48, -34], [0.73, -44], [0.8, -42], [0.87, -32.1], [0.94, -14], [1.018, 12], [1.06, 30], [1.105, 46], [1.2, 69], [1.4, 90.2], [1.65, 98]],
			chestTurn: [[0, 2], [0.3, -44], [0.48, -74], [0.8, -96], [0.87, -79], [0.94, -39], [1.018, 1], [1.04, 15.9], [1.06, 30], [1.105, 51], [1.17, 76.4], [1.3, 108], [1.65, 132]],
			armL: [[0, -18.8], [0.3, -12.8], [0.48, -34.5], [0.8, -65.7], [0.87, -55.1], [0.94, -49.2], [1.018, -46.4], [1.04, -52.4], [1.06, -53.5], [1.105, -41.4], [1.17, -11], [1.3, 0], [1.65, 0]],
			armLUp: [[0, -38.6], [0.3, -37.8], [0.48, -11.9], [0.8, 13.8], [0.87, 10.3], [0.94, -1.1], [1.018, -15.2], [1.04, -17.9], [1.06, -24.6], [1.105, -49.6], [1.17, -58.8], [1.3, -30], [1.65, -20]],
			armR: [[0, 20], [1.06, -23.6], [1.105, 10.2], [1.17, 34.3], [1.3, 50.6], [1.45, 77.3], [1.65, 93.7]],
			armRUp: [[0, -45], [1.06, -42.2], [1.105, -53], [1.17, -33.8], [1.3, 2.2], [1.45, 15.2], [1.65, 8.6]],
			club: [[0, -2], [0.3, -80], [0.48, -161.9], [0.8, -231.4], [0.87, -209.5], [0.94, -153.4], [1.018, -77.6], [1.04, -42.5], [1.06, -2.4], [1.105, 75.7], [1.17, 157], [1.3, 220.1], [1.45, 259.4], [1.65, 277.4]],
			plane: [[0, 50.2], [0.3, 59.2], [0.48, 73.1], [0.8, 61.4], [0.87, 72.8], [0.94, 83.7], [1.018, 61.5], [1.04, 49.7], [1.06, 55], [1.105, 62.4], [1.17, 52.3], [1.3, 46.9], [1.45, 38.6], [1.65, 33.6]],
			path: [[0, 0], [0.3, -4.1], [0.48, -0.5], [0.8, 6.5], [0.87, -1.1], [0.94, -8.1], [1.018, -18.5], [1.04, -5.6], [1.06, 6.1], [1.105, 18.6], [1.17, 16.9], [1.3, 1.7], [1.45, -9.5], [1.65, -48.9]],
			face: [[0, 0], [0.3, 38.8], [0.48, 56.6], [0.8, 86.5], [0.87, 77.5], [0.94, 78.3], [1.018, 57], [1.04, 32.5], [1.06, 0], [1.105, -44.1], [1.17, -76.9], [1.3, -91.4], [1.45, -104.1], [1.65, -119.9]],
		},
		glow: [{ parts: {"handL":0.7,"handR":0.7,"la2L":0.8,"la2R":0.8}, from: 0.87, to: 1.018, fix: false }, { parts: {"handL":0.7,"handR":0.7,"la2L":0.8,"la2R":0.8}, from: 0.8, to: 0.94, fix: true }],
		line: [null,0.3],
		tall: 0.38, // the camera steps back this much
	},
	'shoulder-tilt': {
		fix: BASE,
		fault: {
			...BASE,
			hipTurn: [[0, 0], [0.3, -13], [0.48, -23], [0.73, -28.3], [0.8, -26], [0.87, -19.1], [0.94, -9], [1.018, 15], [1.06, 32], [1.105, 48], [1.2, 74], [1.4, 92], [1.65, 98]],
			hipY: [[0, -0.0347], [0.5, -0.046], [0.8, -0.055], [0.93, -0.0496], [1.018, -0.0446], [1.06, -0.0351], [1.105, -0.0391], [1.2, -0.0386], [1.4, -0.0252], [1.65, -0.022]],
			hipZ: [[0, -0.015], [0.8, -0.02], [0.94, 0.0114], [1.018, 0.0516], [1.06, 0.089], [1.105, 0.0734], [1.2, 0.047], [1.4, 0.0591], [1.65, 0.08]],
			chestTurn: [[0, 2], [0.3, -28], [0.48, -40], [0.8, -52], [0.87, -44], [0.94, -28], [1.018, 0], [1.06, 30], [1.105, 51], [1.17, 76.4], [1.3, 108], [1.65, 132]],
			chestLean: [[0, 33.5], [0.3, 38.6], [0.48, 43.7], [0.8, 48], [0.87, 44.9], [0.94, 37.5], [1.018, 28.5], [1.06, 26.1], [1.105, 25.8], [1.2, 18.8], [1.35, 5.9], [1.65, -3]],
			chestSide: [[0, 7], [0.3, -2], [0.48, -11.4], [0.8, -18], [0.87, -13.7], [0.94, -2.8], [1.018, 9.6], [1.06, 17.4], [1.105, 21.1], [1.2, 21.2], [1.35, 11.6], [1.65, 3]],
			armL: [[0, -18.8], [0.3, -22.5], [0.48, -56.2], [0.8, -83.5], [0.87, -74.1], [0.94, -56.4], [1.018, -46], [1.04, -52.5], [1.06, -54.8], [1.105, -42.3], [1.17, -13.4], [1.3, 0], [1.65, 0]],
			armLUp: [[0, -38.6], [0.3, -33.9], [0.48, -9.3], [0.8, 12.6], [0.87, 10.1], [0.94, -0.3], [1.018, -22.9], [1.04, -27.9], [1.06, -33.4], [1.105, -55], [1.17, -58], [1.3, -30], [1.65, -20]],
			armR: [[0, 20], [1.06, -21.5], [1.105, 15.1], [1.17, 34.2], [1.3, 50.6], [1.45, 77.3], [1.65, 93.7]],
			armRUp: [[0, -45], [1.06, -53.5], [1.105, -55.1], [1.17, -34.8], [1.3, 2.2], [1.45, 15.2], [1.65, 8.6]],
			club: [[0, -2], [0.3, -81.3], [0.48, -161.5], [0.8, -228.8], [0.87, -206.2], [0.94, -152], [1.018, -76.6], [1.04, -43.1], [1.06, -4.7], [1.105, 72.4], [1.17, 155], [1.3, 220.1], [1.45, 259.4], [1.65, 277.4]],
			plane: [[0, 50.2], [0.3, 57.9], [0.48, 72.5], [0.8, 66.4], [0.87, 69.4], [0.94, 74.4], [1.018, 61.9], [1.04, 54.5], [1.06, 58], [1.105, 61.4], [1.17, 51.8], [1.3, 46.9], [1.45, 38.6], [1.65, 33.6]],
			path: [[0, 0], [0.3, -5.6], [0.48, -3.8], [0.8, 2.1], [0.87, -3.3], [0.94, -10], [1.018, -17.5], [1.04, -8.8], [1.06, 0.9], [1.105, 10.8], [1.17, 11.3], [1.3, 1.7], [1.45, -9.5], [1.65, -48.9]],
			face: [[0, 0], [0.3, 44.5], [0.48, 72.3], [0.8, 107.5], [0.87, 103.4], [0.94, 91], [1.018, 48.5], [1.04, 23.2], [1.06, 0], [1.105, -60], [1.17, -80.9], [1.3, -91.4], [1.45, -104.1], [1.65, -119.9]],
			tuck: [[0, 0.6], [0.48, 0.5], [0.8, 0.25], [0.87, 0.22], [0.94, 0.15], [1.018, 0.2], [1.04, 0.3], [1.06, 0.5], [1.105, 0.8], [1.65, 1]],
		},
		glow: [{ parts: {"clavL":1,"ua1L":1,"ua2L":0.7,"sp1":0.35}, from: 0.3, to: 0.8, fix: false }, { parts: {"clavR":1,"ua1R":1,"ua2R":0.7,"sp1":0.35}, from: 0.3, to: 0.8, fix: true }],
		show: 'shoulder turn',
		tall: 0.10, // the camera steps back this much
	},
	'narrow': {
		fix: {
			...BASE,
			armL: [[0, -18.8], [0.3, -13.8], [0.48, -32.6], [0.8, -53.7], [0.87, -47.5], [0.94, -44.2], [1.018, -38.5], [1.04, -43.1], [1.06, -45.9], [1.105, -36.9], [1.17, -17.8], [1.3, 0], [1.65, 0]],
			armLUp: [[0, -38.6], [0.3, -37.1], [0.48, -13], [0.8, 10.7], [0.87, 7.9], [0.94, -0.9], [1.018, -20.9], [1.04, -25.5], [1.06, -32.2], [1.105, -48.7], [1.17, -52.6], [1.3, -30], [1.65, -20]],
			armR: [[0, 20], [1.06, -11.4], [1.105, 13.3], [1.17, 31.6], [1.3, 50.6], [1.45, 77.3], [1.65, 93.7]],
			armRUp: [[0, -45], [1.06, -46], [1.105, -46.8], [1.17, -32.3], [1.3, 2.2], [1.45, 15.2], [1.65, 8.6]],
			club: [[0, -2], [0.3, -80.2], [0.48, -160.3], [0.8, -226], [0.87, -207.9], [0.94, -162], [1.018, -80.3], [1.04, -45.2], [1.06, -6.4], [1.105, 73.7], [1.17, 154.1], [1.3, 220.1], [1.45, 259.4], [1.65, 277.4]],
			plane: [[0, 50.2], [0.3, 58.9], [0.48, 72.4], [0.8, 62.6], [0.87, 64.1], [0.94, 61.6], [1.018, 56.7], [1.04, 52.6], [1.06, 51.8], [1.105, 51.5], [1.17, 46.9], [1.3, 46.9], [1.45, 38.6], [1.65, 33.6]],
			path: [[0, 0], [0.3, -4.1], [0.48, -1], [0.8, 7.6], [0.87, -1.2], [0.94, -4.5], [1.018, -6.7], [1.04, -2.2], [1.06, 2.9], [1.105, 9.4], [1.17, 10], [1.3, 1.7], [1.45, -9.5], [1.65, -48.9]],
			face: [[0, 0], [0.3, 39.8], [0.48, 57.2], [0.8, 85.2], [0.87, 81.2], [0.94, 74.6], [1.018, 49.3], [1.04, 25.2], [1.06, 0], [1.105, -53.9], [1.17, -82.6], [1.3, -91.4], [1.45, -104.1], [1.65, -119.9]],
		},
		fault: {
			...BASE,
			hipTurn: [[0, 0], [0.3, -18], [0.48, -34], [0.73, -44], [0.8, -42], [0.94, -13], [1.018, 11], [1.06, 28], [1.105, 44], [1.2, 69], [1.4, 90.4], [1.65, 98]],
			hipX: [[0, 0], [0.3, -0.01], [0.5, -0.008], [0.68, 0.0064], [0.8, 0.032], [0.87, 0.094], [0.94, 0.16], [1.018, 0.215], [1.06, 0.225], [1.105, 0.2182], [1.2, 0.195], [1.65, 0.2]],
			chestSide: [[0, 7], [0.3, 5], [0.8, 2], [0.94, 12.2], [1.018, 22.6], [1.06, 29.4], [1.105, 30.1], [1.2, 24.2], [1.35, 13.1], [1.65, 3]],
			armL: [[0, -18.8], [0.3, -8.6], [0.48, -40.8], [0.8, -73.8], [0.87, -55.7], [0.94, -43.9], [1.018, -43.2], [1.04, -52.6], [1.06, -55.2], [1.105, -46.5], [1.17, -11.6], [1.3, 0], [1.65, 0]],
			armLUp: [[0, -38.6], [0.3, -40.9], [0.48, -13.5], [0.8, 5.7], [0.87, 4.6], [0.94, -0.8], [1.018, -13.7], [1.04, -15.3], [1.06, -21.4], [1.105, -48.3], [1.17, -63.4], [1.3, -30], [1.65, -20]],
			armLLong: [[0, 0.98], [0.3, 0.934], [0.48, 0.8047], [0.8, 0.726], [0.87, 0.7471], [0.94, 0.8192], [1.018, 0.942], [1.06, 0.994], [1.65, 0.99]],
			armR: [[0, 20], [1.06, -27.2], [1.105, 6.3], [1.17, 36.6], [1.3, 50.6], [1.45, 77.3], [1.65, 93.7]],
			armRUp: [[0, -45], [1.06, -38.6], [1.105, -57.1], [1.17, -37.2], [1.3, 2.2], [1.45, 15.2], [1.65, 8.6]],
			club: [[0, -2], [0.3, -81.1], [0.48, -170.1], [0.8, -235.1], [0.87, -213.7], [0.94, -162.1], [1.018, -79.8], [1.04, -44.5], [1.06, -3.2], [1.105, 74.1], [1.17, 156.6], [1.3, 220.1], [1.45, 259.4], [1.65, 277.4]],
			plane: [[0, 50.2], [0.3, 58.5], [0.48, 78.3], [0.8, 69.5], [0.87, 67.2], [0.94, 62.4], [1.018, 56.2], [1.04, 49], [1.06, 55.1], [1.105, 63.1], [1.17, 54], [1.3, 46.9], [1.45, 38.6], [1.65, 33.6]],
			path: [[0, 0], [0.3, -4.7], [0.48, 0.4], [0.8, 7.5], [0.87, -1.8], [0.94, -4.4], [1.018, -8.3], [1.04, 0.9], [1.06, 11.3], [1.105, 24.2], [1.17, 20.1], [1.3, 1.7], [1.45, -9.5], [1.65, -48.9]],
			face: [[0, 0], [0.3, 37.2], [0.48, 61], [0.8, 105.4], [0.87, 99], [0.94, 83.8], [1.018, 60.3], [1.04, 39], [1.06, 0], [1.105, -27.1], [1.17, -73.6], [1.3, -91.4], [1.45, -104.1], [1.65, -119.9]],
		},
		glow: [{ parts: {"ua2L":0.8,"la1L":1,"la2L":0.35}, from: 0.48, to: 0.94, fix: false }, { parts: {"ua2L":0.8,"la1L":1,"la2L":0.35}, from: 0.48, to: 0.94, fix: true }],
		line: [0.3,0.3],
		show: 'width',
	},
};

/* Draws one golfer with club, ball, ground and the paths of light. A few small programs for the graphics
   chip instead of a 3D library, which would be many times the size of all this. */
const mat = {
	mul: (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[r + 4] * b[c * 4 + 1] + a[r + 8] * b[c * 4 + 2] + a[r + 12] * b[c * 4 + 3]; return o; },
	view: (z, eye) => { const x = V.norm(V.cross([0, 1, 0], z)), y = V.cross(z, x); return { x, y, m: new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V.dot(x, eye), -V.dot(y, eye), -V.dot(z, eye), 1]) }; },
	lens: (angle, shape, near, far) => { const k = 1 / Math.tan(angle / 2); return new Float32Array([k / shape, 0, 0, 0, 0, k, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]); },
	place: (x, y, z, at) => new Float32Array([...x, 0, ...y, 0, ...z, 0, ...at, 1]),
};
const HEAD = '#version 300 es\nprecision highp float;';
const BODY = `${HEAD}
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in uvec4 b; layout(location=3) in vec4 w;
uniform vec4 bones[96]; uniform vec2 glow[32]; uniform mat4 cam; out vec3 wp, wn, bp; out vec2 hot;
void main() {
	vec4 x = vec4(0), y = vec4(0), z = vec4(0); hot = vec2(0);
	for (int i = 0; i < 4; i++) { int k = int(b[i]) * 3; x += bones[k] * w[i]; y += bones[k + 1] * w[i]; z += bones[k + 2] * w[i]; hot += glow[b[i]] * w[i]; }
	bp = p; vec4 q = vec4(p, 1); wp = vec3(dot(x, q), dot(y, q), dot(z, q)); wn = vec3(dot(x.xyz, n), dot(y.xyz, n), dot(z.xyz, n)); gl_Position = cam * vec4(wp, 1);
}`;
const SKIN = `${HEAD}
in vec3 wp, wn, bp; in vec2 hot; uniform vec3 eye, right, c1, c2, wrist, out_; uniform vec4 marks; uniform float skin; out vec4 o;
void main() {
	vec3 n = normalize(wn), v = normalize(eye - wp); if (!gl_FrontFacing) n = -n;
	bool glove = skin > .5 && bp.x > .3 && dot(bp - wrist, out_) > -.018;
	vec3 base = glove ? vec3(.62, .65, .72) : skin > .5 ? vec3(.36, .375, .43) : bp.y < marks.x - .079 ? vec3(.12, .13, .16) : bp.y < marks.x || bp.y > marks.w ? vec3(.62, .65, .72) : bp.y < marks.y ? vec3(.075, .085, .115) : bp.y < marks.z ? vec3(.025) : vec3(.2, .225, .29);
	vec3 key = normalize(right * .55 + vec3(0, 1, 0) + v * .5); // the light goes round with the camera
	float d = dot(n, key) * .5 + .5, up = n.y * .5 + .5, edge = pow(1. - max(dot(n, v), 0.), 3.), side = dot(n, right);
	float shine = pow(max(dot(n, normalize(key + v)), 0.), 26.) * .11;
	vec3 c = base * (d * d * 1.2 + up * .25) + shine + mix(c1, c2, smoothstep(-.7, .7, side)) * edge * .6 * (.5 + .5 * up);
	c += (c1 * hot.x + c2 * hot.y) * (.16 + .55 * edge);
	o = vec4(pow(c, vec3(1. / 1.6)), 1);
}`;
const THING = `${HEAD}
layout(location=0) in vec3 p; layout(location=1) in vec3 n; uniform mat4 cam, at; out vec3 wp, wn; void main() { vec4 q = at * vec4(p, 1); wp = q.xyz; wn = mat3(at) * n; gl_Position = cam * q; }`;
const METAL = `${HEAD}
in vec3 wp, wn; uniform vec3 eye, right, c1, c2, base; out vec4 o;
void main() { vec3 n = normalize(wn), v = normalize(eye - wp), k = normalize(right * .55 + vec3(0, 1, 0) + v * .5); float d = dot(n, k) * .5 + .5; vec3 c = base * (.22 + .95 * d * d) + pow(max(dot(n, normalize(k + v)), 0.), 40.) * .5 + mix(c1, c2, .5) * pow(1. - abs(dot(n, v)), 2.5) * .3; o = vec4(pow(c, vec3(1. / 1.6)), 1); }`;
const WHITE = `${HEAD}\nout vec4 o; void main() { o = vec4(1); }`;
// The ground: a grid that fades out, a line through the ball to the target, and a soft shadow
const FLOOR = `${HEAD}
layout(location=0) in vec2 q; uniform mat4 cam; out vec2 g; void main() { g = q * 3.2 + vec2(0, .3); gl_Position = cam * vec4(g.x, 0, g.y, 1); }`;
const GROUND = `${HEAD}
in vec2 g; uniform sampler2D shade; uniform vec3 c1, c2; uniform float ball; out vec4 o;
void main() {
	vec2 w = fwidth(g), k = abs(fract(g / .4 - .5) - .5) / (w / .4); float fade = smoothstep(1., .1, length((g - vec2(0, .35)) / vec2(2.5, 2.)));
	float grid = (1. - min(min(k.x, k.y), 1.)) * .15, aim = (1. - smoothstep(.5, 1.5, abs(g.y - ball) / w.y)) * .55;
	float s = 0.; for (int i = 0; i < 24; i++) { float a = float(i) * 2.4, d = sqrt(float(i) / 24.) * .02; s += texture(shade, (g - vec2(0, .3)) / 3.2 * .5 + .5 + vec2(cos(a), sin(a)) * d).r; } s /= 24.;
	float l = max(grid, aim) * fade; vec3 c = mix(c1, c2, smoothstep(-1.6, 1.6, g.x)) * .5 + .25; o = vec4(c * l, l) * (1. - s * .7); o.a = max(o.a, s * .6 * fade);
}`;
// Light along a path: a faint line all the way, and a bright tail behind whatever moves along it
const PATH = `${HEAD}
layout(location=0) in vec3 p; layout(location=1) in vec3 q; layout(location=2) in vec2 e; uniform mat4 cam; uniform vec2 px; uniform float wide, now, tail, faint; out float x, bright;
void main() { vec4 a = cam * vec4(p, 1), b = cam * vec4(q, 1); vec2 d = normalize((b.xy / b.w - a.xy / a.w) * px + 1e-6); gl_Position = a; gl_Position.xy += vec2(-d.y, d.x) * e.x * wide / px * a.w; x = e.x; float s = now - e.y; bright = faint + (s >= 0. ? exp(-s / tail) : 0.); }`;
const LIGHT = `${HEAD}
in float x, bright; uniform vec3 tint; uniform float power; out vec4 o; void main() { float r = abs(x), k = (smoothstep(.26, .12, r) + pow(1. - r, 2.6) * .45 * min(bright, 1.)) * bright * power; o = vec4(tint * k, k * .5); }`;

/* The golfer arrives as differences between neighbours, which pack smaller. This adds them up again. */
async function unpack(address) {
	const response = await fetch(address); if (!response.ok) throw new Error(`golfer: ${response.status}`);
	let data = await response.arrayBuffer(); const top = new Uint8Array(data, 0, 2);
	if (top[0] === 0x1f && top[1] === 0x8b) data = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
	const size = new DataView(data).getUint32(0, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, size))), bytes = new Uint8Array(data); let at = 4 + size;
	const n = meta.verts, corners = meta.faces * 4;
	const sums = (count, each) => { let total = 0; for (let i = 0; i < count; i++) { const v = bytes[at + i] | bytes[at + count + i] << 8; total += v & 1 ? -(v + 1) / 2 : v / 2; each(i, total); } at += count * 2; };
	const p = new Float32Array(n * 3), face = new Uint16Array(corners); for (let k = 0; k < 3; k++) sums(n, (i, v) => { p[i * 3 + k] = v * meta.step; }); sums(corners, (i, v) => { face[i] = v; });
	const four = () => { const o = new Uint8Array(n * 4); for (let k = 0; k < 4; k++) for (let i = 0; i < n; i++) o[i * 4 + k] = bytes[at++]; return o; }; const bone = four(), weight = four().map((x) => Math.round(x / 63 * 255));
	const index = new Uint16Array(meta.faces * 6), normal = new Float32Array(n * 3);
	for (let f = 0; f < meta.faces; f++) {
		const [a, b, c, d] = face.subarray(f * 4, f * 4 + 4); index.set([a, b, c, a, c, d], f * 6);
		const X = [0, 1, 2].map((k) => p[c * 3 + k] - p[a * 3 + k]), Y = [0, 1, 2].map((k) => p[d * 3 + k] - p[b * 3 + k]), N = V.cross(X, Y); for (const i of [a, b, c, d]) for (let k = 0; k < 3; k++) normal[i * 3 + k] += N[k];
	}
	for (let i = 0; i < n * 3; i += 3) { const l = Math.hypot(normal[i], normal[i + 1], normal[i + 2]) || 1; normal[i] /= l; normal[i + 1] /= l; normal[i + 2] /= l; }
	let bare = 0; while (bare < corners && face[bare] < meta.skin) bare += 4; // the skin comes first, then the clothes
	return { meta, p, normal, bone, weight, index, bare: bare / 4 * 6 };
}

/* Club and ball, made of rings */
function tube(out, a, b, r0, r1, sides = 12) {
	const d = V.norm(V.sub(b, a)), x = V.flat(Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], d), y = V.cross(d, x), back = V.mul(d, -1), at = (k) => { const t = k / sides * 2 * Math.PI; return V.add(V.mul(x, Math.cos(t)), V.mul(y, Math.sin(t))); };
	for (let i = 0; i < sides; i++) { const p = at(i), q = at(i + 1), A = V.add(a, V.mul(p, r0)), B = V.add(a, V.mul(q, r0)), C = V.add(b, V.mul(p, r1)), D = V.add(b, V.mul(q, r1)); out.push(...A, ...p, ...B, ...q, ...C, ...p, ...C, ...p, ...B, ...q, ...D, ...q, ...a, ...back, ...B, ...back, ...A, ...back, ...b, ...d, ...C, ...d, ...D, ...d); }
}
function sphere(out, r) { const at = (i, j) => { const a = i / 12 * Math.PI, b = j / 18 * 2 * Math.PI; return [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)]; }; for (let i = 0; i < 12; i++) for (let j = 0; j < 18; j++) for (const [u, v] of [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]]) { const p = at(i + u, j + v); out.push(...V.mul(p, r), ...p); } }
function iron(out) { // the blade of a 7 iron, from the heel to the toe
	const shaft = [0, 1, 0], face = [1, 0, 0], toe = [0, 0.5, -0.866], up = V.mul(V.norm(V.cross(face, toe)), V.cross(face, toe)[1] > 0 ? -1 : 1), loft = V.norm(V.add(face, V.mul(up, 0.55))), back = V.mul(loft, -1);
	const at = (t, h, d) => V.add(V.add(V.add([0, CLUB, 0], V.mul(toe, t - 0.012)), V.mul(up, h)), V.mul(face, d - h * 0.55));
	const edge = [[0, 0.004], [0.03, 0], [0.066, 0.001], [0.076, 0.01], [0.079, 0.026], [0.076, 0.046], [0.068, 0.054], [0.056, 0.053], [0.004, 0.029]], F = edge.map(([t, h]) => at(t, h, 0.004)), B = edge.map(([t, h]) => at(t, h, -0.008 - (h < 0.012 ? 0.008 : 0))), n = edge.length;
	for (let i = 1; i < n - 1; i++) out.push(...F[0], ...loft, ...F[i], ...loft, ...F[i + 1], ...loft, ...B[0], ...back, ...B[i + 1], ...back, ...B[i], ...back);
	for (let i = 0; i < n; i++) { const j = (i + 1) % n, m = V.norm(V.cross(V.sub(F[j], F[i]), V.sub(B[i], F[i]))); out.push(...F[i], ...m, ...B[i], ...m, ...F[j], ...m, ...F[j], ...m, ...B[i], ...m, ...B[j], ...m); }
}

function renderer(canvas, { meta, p, normal, bone, weight, index, bare }) {
	const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'low-power' });
	const program = (v, f) => {
		const it = gl.createProgram();
		for (const [type, text] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(it, s); }
		gl.linkProgram(it); if (!gl.getProgramParameter(it, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(it) + gl.getAttachedShaders(it).map((s) => gl.getShaderInfoLog(s)).join(''));
		const at = {}; for (let i = 0; i < gl.getProgramParameter(it, gl.ACTIVE_UNIFORMS); i++) { const { name } = gl.getActiveUniform(it, i); at[name.replace('[0]', '')] = gl.getUniformLocation(it, name); }
		return { use: (values) => { gl.useProgram(it); set(at, values); }, set: (values) => set(at, values) };
	};
	const set = (at, values) => { for (const [k, v] of Object.entries(values)) { if (typeof v === 'number') gl.uniform1f(at[k], v); else if (v.length === 16) gl.uniformMatrix4fv(at[k], false, v); else if (v.length === 384) gl.uniform4fv(at[k], v); else if (v.length === 64) gl.uniform2fv(at[k], v); else if (v.length === 4) gl.uniform4fv(at[k], v); else if (v.length === 3) gl.uniform3fv(at[k], v); else gl.uniform2fv(at[k], v); } };
	const body = program(BODY, SKIN), bodyShade = program(BODY, WHITE), thing = program(THING, METAL), thingShade = program(THING, WHITE), floor = program(FLOOR, GROUND), path = program(PATH, LIGHT);
	const store = (data, kind = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(kind, b); if (data) gl.bufferData(kind, data, gl.STATIC_DRAW); return b; };
	const shape = (make) => { const a = gl.createVertexArray(); gl.bindVertexArray(a); make(); return a; };
	const slot = (i, size, type = gl.FLOAT, scaled = false, step = 0, from = 0) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, type, scaled, step, from); };
	const man = shape(() => { store(p); slot(0, 3); store(normal); slot(1, 3); store(bone); gl.enableVertexAttribArray(2); gl.vertexAttribIPointer(2, 4, gl.UNSIGNED_BYTE, 0, 0); store(weight); slot(3, 4, gl.UNSIGNED_BYTE, true); store(index, gl.ELEMENT_ARRAY_BUFFER); });
	const square = shape(() => { store(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])); slot(0, 2); });
	const solids = {}; const points = [];
	for (const [name, make] of Object.entries({
		grip: (o) => tube(o, [0, 0, 0], [0, 0.265, 0], 0.0135, 0.0105),
		steel: (o) => tube(o, [0, 0.262, 0], [0, CLUB - 0.05, 0], 0.0072, 0.0052),
		iron: (o) => { tube(o, [0, CLUB - 0.055, 0], [0, CLUB + 0.004, 0], 0.0068, 0.0078); iron(o); },
		ball: (o) => sphere(o, 0.0214),
	})) { const from = points.length / 6; make(points); solids[name] = [from, points.length / 6 - from]; }
	const solid = shape(() => { store(new Float32Array(points)); slot(0, 3, gl.FLOAT, false, 24); slot(1, 3, gl.FLOAT, false, 24, 12); });
	const show = (name) => gl.drawArrays(gl.TRIANGLES, ...solids[name]);
	/* The shadow: the golfer seen from a light high up, as a small black and white picture */
	const SHADE = 512, shade = gl.createTexture(), below = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, shade); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, SHADE, SHADE, 0, gl.RED, gl.UNSIGNED_BYTE, null);
	for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
	gl.bindFramebuffer(gl.FRAMEBUFFER, below); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, shade, 0);
	const k = 1 / 3.2, sun = new Float32Array([k, 0, 0, 0, -0.14 * k, -0.2 * k, 0, 0, 0, k, 0, 0, 0, -0.3 * k, 0, 1]);
	const bones = new Float32Array(384), warm = new Float32Array(64);
	const wrist = meta.hands.L.wrist, out_ = meta.hands.L.out;

	return {
		// A line of light through [place, time] points
		path(line) {
			const data = []; line.forEach(([a, time], i) => { const b = line[i + 1]?.[0] ?? V.add(a, V.sub(a, line[i - 1][0])); data.push(...a, ...b, -1, time, ...a, ...b, 1, time); });
			const buffer = gl.createBuffer(); const lineShape = shape(() => { gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW); slot(0, 3, gl.FLOAT, false, 32); slot(1, 3, gl.FLOAT, false, 32, 12); slot(2, 2, gl.FLOAT, false, 32, 24); });
			return { lineShape, count: line.length * 2, drop: () => { gl.deleteBuffer(buffer); gl.deleteVertexArray(lineShape); } };
		},
		draw({ pose, camera, ball, aim, lines, glow, now, c1, c2 }) {
			const d = Math.min(2, devicePixelRatio || 1), W = Math.round(canvas.clientWidth * d), H = Math.round(canvas.clientHeight * d); if (!W || !H) return;
			if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
			const { eye, back } = camera, seen = mat.view(back, eye), cam = mat.mul(mat.lens(0.44, W / H, 0.2, 60), seen.m), right = seen.x;
			meta.bones.forEach((b, i) => {
				const [x, y, z, w] = pose.R[b], j = meta.joints[b], m = [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)];
				for (let r = 0; r < 3; r++) bones.set([m[r * 3], m[r * 3 + 1], m[r * 3 + 2], pose.P[b][r] - (m[r * 3] * j[0] + m[r * 3 + 1] * j[1] + m[r * 3 + 2] * j[2])], i * 12 + r * 4);
				warm.set(glow[b] ?? [0, 0], i * 2);
			});
			const { club } = pose, held = mat.place(club.face, club.shaft, V.cross(club.face, club.shaft), club.butt), lying = ball && mat.place([1, 0, 0], [0, 1, 0], [0, 0, 1], ball), triangles = (from, to) => gl.drawElements(gl.TRIANGLES, to - from, gl.UNSIGNED_SHORT, from * 2);
			gl.bindFramebuffer(gl.FRAMEBUFFER, below); gl.viewport(0, 0, SHADE, SHADE); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
			bodyShade.use({ bones, cam: sun }); gl.bindVertexArray(man); triangles(0, index.length);
			thingShade.use({ cam: sun, at: held }); gl.bindVertexArray(solid); for (const name of ['grip', 'steel', 'iron']) show(name); if (ball) { thingShade.set({ at: lying }); show('ball'); }
			gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
			floor.use({ cam, c1, c2, ball: aim }); gl.bindTexture(gl.TEXTURE_2D, shade); gl.bindVertexArray(square); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
			gl.enable(gl.DEPTH_TEST); body.use({ bones, glow: warm, cam, eye, right, c1, c2, wrist, out_, marks: meta.marks, skin: 1 }); gl.bindVertexArray(man); triangles(0, bare); body.set({ skin: 0 }); triangles(bare, index.length);
			thing.use({ cam, at: held, eye, right, c1, c2, base: [0.05, 0.05, 0.06] }); gl.bindVertexArray(solid); show('grip'); thing.set({ base: [0.55, 0.58, 0.64] }); show('steel'); thing.set({ base: [0.66, 0.69, 0.75] }); show('iron'); if (ball) { thing.set({ at: lying, base: [0.95, 0.95, 0.95] }); show('ball'); }
			gl.depthMask(false); path.use({ cam, px: [W / 2, H / 2], now });
			for (const { line, tint, power = 1, wide = 7, tail = 0.1, faint = 0 } of lines) { path.set({ tint, power, wide: wide * d, tail, faint }); gl.bindVertexArray(line.lineShape); gl.drawArrays(gl.TRIANGLE_STRIP, 0, line.count); }
			gl.depthMask(true);
		},
	};
}

/* What you see and press: <div class="golf" data-swing="over-the-top"></div> in a post turns into this */
const quiet = matchMedia('(prefers-reduced-motion: reduce)');
const VIEWS = { // where the camera is, in degrees around the golfer and up, what it looks at, and from how far
	Behind: { yaw: -90, up: 4, at: [0, 1.13, 0.22], far: 5.9 },
	'Face on': { yaw: 0, up: 5, at: [0.03, 1.11, 0.1], far: 6 },
	Above: { yaw: -90, up: 84, at: [0.08, 0.8, 0.2], far: 6.6 },
};
// How fast time goes by at each moment: slow motion takes its time where it matters, on the way down
const slowly = (t) => 0.62 - 0.5 * smooth(TOP - 0.12, TOP + 0.02, t) + 0.42 * smooth(HIT + 0.08, HIT + 0.3, t);
// The time slider moves evenly in slow motion, so the way down gets most of it
const STEPS = 330, spent = [0]; for (let i = 1; i <= STEPS; i++) spent.push(spent[i - 1] + 1 / slowly((i - 0.5) / STEPS * END));
const toBar = (t) => { const i = Math.min(STEPS - 1, Math.floor(t / END * STEPS)); return (spent[i] + (spent[i + 1] - spent[i]) * (t / END * STEPS - i)) / spent[STEPS]; };
const fromBar = (u) => { const s = u * spent[STEPS]; let i = 0; while (i < STEPS - 1 && spent[i + 1] < s) i++; return Math.min(END, (i + (s - spent[i]) / (spent[i + 1] - spent[i])) / STEPS * END); };
// The page's two colors, as the graphics chip wants them
function pageColors() {
	const style = getComputedStyle(document.documentElement), get = (n) => parseFloat(style.getPropertyValue(n));
	return [1, 2].map((i) => {
		const L = get(`--l${i}`), C = get(`--k${i}`), h = get(`--h${i}`) * RAD, a = C * Math.cos(h), b = C * Math.sin(h);
		const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
		return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((x) => Math.min(1, Math.max(0, x)));
	});
}
let golfer; // one download, however many swings a page shows
// The numbers a swing can show next to the club path, from where the golfer is at the top and at the start
const MORE = {
	'shoulder turn': ['Shoulder turn', (top, start) => `${Math.round(start.turn - top.turn)}°`],
	width: ['Width at the top', (top) => `${Math.round(V.len(V.sub(top.club.hands, top.P.ua1R)) / 0.0254)} in`],
};
const HOLD_START = 0.55, HOLD_END = 1.1, FADE = 260;

// Fills the box. `after` is something to wait for before the heavy work, such as an animation. Gives back a function that stops it all.
export function viewer(box, after) {
	const swing = SWINGS[box.dataset.swing]; if (!swing) return;
	const more = MORE[swing.show], start = VIEWS[box.dataset.view] ? box.dataset.view : 'Behind';
	const { fault = 'Fault', fix = 'Fix', faultText = '', fixText = '' } = box.dataset;
	const icon = (d) => `<svg width="14" height="14" fill="currentColor" aria-hidden="true"><path d="${d}"/></svg>`, PLAY = icon('M3 1.6v10.8L12.4 7z'), PAUSE = icon('M2.5 1.5h3.2v11H2.5zM8.3 1.5h3.2v11H8.3z');
	const button = (i, text, more = '') => `<button type="button" class="flood" style="--i:${i}" ${more}>${text}</button>`;
	box.innerHTML = `<div class="stage"><canvas tabindex="0" role="img" aria-label="A golfer in 3D, swinging. Drag, or use the arrow keys, to turn around them."></canvas><dl><div><dt>Club path</dt><dd></dd></div><div><dt>Angle of attack</dt><dd></dd></div>${more ? `<div><dt>${more[0]}</dt><dd></dd></div>` : ''}</dl><p class="wait">Getting the golfer…</p></div>
<div class="panel"><div class="mix">${button(0, '', 'data-to="0"')}<input type="range" min="0" max="1" step="0.01" value="0" aria-label="From the fault to the fix">${button(9, '', 'data-to="1"')}</div>
<div class="says"><p></p><p></p></div>
<div class="time">${button(3, PLAY, 'data-play aria-label="Play"')}<input type="range" min="0" max="1" step="0.001" value="0" aria-label="Moment in the swing">${button(5, 'Slow motion', 'data-slow aria-pressed="true"')}</div>
<div class="views">${Object.keys(VIEWS).map((name, i) => button(2 + i * 3, name, `data-view="${name}" aria-pressed="${name === start}"`)).join('')}</div></div>`;
	const $ = (s) => box.querySelector(s), canvas = $('canvas'), mixBar = $('.mix input'), timeBar = $('.time input'), playButton = $('[data-play]'), slowButton = $('[data-slow]'), [pathText, downText, moreText] = box.querySelectorAll('dd'), ends = [...box.querySelectorAll('[data-to]')], says = [...box.querySelectorAll('.says p')];
	ends[0].textContent = fault; ends[1].textContent = fix; says[0].textContent = faultText; says[1].textContent = fixText;
	box.querySelectorAll('.flood').forEach((el) => globalThis.flood?.(el));

	let man, draw, t = 0, mix = 0, slow = true, playing = false, seen = false, asked = 0, last = 0, wait = HOLD_START, moves = [], colorsUntil = 0, [c1, c2] = pageColors(), fading = false;
	const tall = swing.tall ?? 0, stand = ({ at: [x, y, z], far, ...way }) => ({ ...way, at: [x, y + tall * 0.42, z], far: far + tall * 2.6 }), view = stand(VIEWS[start]), wake = () => { if (!asked && draw && seen) asked = requestAnimationFrame(frame); };
	const curves = {}; for (const side of ['fault', 'fix']) curves[side] = Object.fromEntries(Object.entries(swing[side]).map(([k, points]) => [k, curve(points)]));
	let now, rest, guides, ballAt; // now has what only changes with the slider: where the club goes, and what that means for the ball
	const bringTo = (m) => {
		const dial = (k, at) => curves.fault[k](at) * (1 - m) + curves.fix[k](at) * m, home = man(0, dial).club.head, hit = man(HIT, dial).club.head, a = V.sub(rest.head, home), b = V.sub(rest.head, hit);
		// The clubhead starts behind the ball and comes back to it exactly
		const pose = (at) => man(at, dial, V.add(V.mul(a, 1 - smooth(0, 0.4, at)), V.mul(b, Math.exp(-(((at - HIT) / 0.09) ** 2)))));
		return pose;
	};
	// The clubhead's way from the top (or earlier, if the swing says so) to just after the ball, leaving out points where it hardly moves
	const along = (pose, m) => { const line = [], [a, b] = [0, 1].map((i) => swing.line?.[i] ?? TOP + 0.004); for (let at = a + (b - a) * m; at < HIT + 0.05; at += 0.0022) { const p = pose(at).club.sweet; if (!line.length || V.len(V.sub(p, line.at(-1)[0])) > 0.012) line.push([p, at]); } return line; };
	function setMix(m) {
		mix = m; const pose = bringTo(m), d = 0.002, v = V.sub(pose(HIT + d).club.sweet, pose(HIT - d).club.sweet);
		const path = Math.atan2(v[2], v[0]) / RAD, down = -Math.atan2(v[1], Math.hypot(v[0], v[2])) / RAD, deg = (x) => `${Math.round(Math.abs(x))}°`;
		now?.club.drop(); now?.flight.drop();
		const start = path * 0.45, fly = [Math.cos(start * RAD) * 0.956, 0.292, Math.sin(start * RAD) * 0.956].map((x) => x * 44); // where the ball starts off
		now = { pose, fly, club: draw.path(along(pose, m)), flight: draw.path(Array.from({ length: 25 }, (_, i) => [V.add(ballAt, V.mul(fly, i / 60)), HIT + i / 60])) };
		pathText.textContent = Math.abs(path) < 0.5 ? 'straight' : `${deg(path)} from the ${path > 0 ? 'inside' : 'outside'}`; downText.textContent = `${deg(down)} down`;
		if (more) moreText.textContent = more[1](pose(TOP), pose(0));
		mixBar.value = m; box.style.setProperty('--mix', m); ends.forEach((el, i) => el.setAttribute('aria-pressed', Math.abs(m - i) < 0.005)); says.forEach((el, i) => { el.classList.toggle('on', (m >= 0.5) === !!i); });
	}
	function frame(time) {
		asked = 0; const dt = Math.min(0.05, (time - (last || time)) / 1000); last = time;
		moves = moves.filter((move) => { const u = Math.min(1, (time - (move.from ??= time)) / move.ms); move.step(1 - (1 - u) ** 3); return u < 1; });
		if (time < colorsUntil) [c1, c2] = pageColors();
		if (playing) {
			if (wait > 0) { wait -= dt; if (wait <= 0 && t >= END) restart(); }
			else { t = Math.min(END, t + dt * (slow ? slowly(t) : 1)); if (t >= END) wait = HOLD_END; }
			timeBar.value = toBar(t);
		}
		show();
		if (playing || moves.length || time < colorsUntil) wake(); else last = 0;
	}
	function restart() {
		if (fading) return; fading = true; wait = 9;
		canvas.animate({ opacity: [1, 0] }, { duration: FADE, easing: 'ease-in' }).onfinish = () => { fading = false; t = 0; wait = HOLD_START; canvas.animate({ opacity: [0, 1] }, { duration: FADE * 1.3, easing: 'ease-out' }); wake(); };
	}
	function show() {
		const yaw = view.yaw * RAD, up = view.up * RAD, back = [Math.sin(yaw) * Math.cos(up), Math.sin(up), Math.cos(yaw) * Math.cos(up)], away = Math.max(1, 1.3 * canvas.clientHeight / canvas.clientWidth); // on a narrow screen: from further away, and lower in the picture, clear of the numbers
		const glow = {}; for (const { parts, from, to, fix: good } of swing.glow) { const k = smooth(from, from + 0.06, t) * (1 - smooth(to, to + 0.09, t)) * (good ? mix : 1 - mix); for (const [b, x] of Object.entries(parts)) { glow[b] ??= [0, 0]; glow[b][+good] += x * k; } }
		const s = t - HIT, ball = s <= 0 ? ballAt : s < 0.4 ? V.add(ballAt, V.mul(now.fly, s)) : null, tint = c1.map((x, i) => x * (1 - mix) + c2[i] * mix);
		draw.draw({ pose: now.pose(t), camera: { back, eye: V.add(V.add(view.at, [0, 0.8 * (away - 1), 0]), V.mul(back, view.far * away)) }, ball, aim: ballAt[2], glow, now: t, c1, c2, lines: [
			{ line: guides[0], tint: c1, faint: 0.3 * mix, power: 1, wide: 5, tail: 1e-6 }, { line: guides[1], tint: c2, faint: 0.42 * (1 - mix), wide: 5, tail: 1e-6 },
			{ line: now.club, tint, faint: 0.38, wide: 9, tail: 0.075 }, { line: now.flight, tint: [0.9, 0.9, 0.95], wide: 5, tail: 0.03 },
		] });
	}
	const ease = (ms, step) => { if (quiet.matches) { step(1); wake(); } else { moves.push({ ms, step }); wake(); } };
	const setPlaying = (on) => { playing = on; last = 0; if (on && t >= END && wait <= 0) wait = 0.01; playButton.querySelector('svg').outerHTML = on ? PAUSE : PLAY; playButton.setAttribute('aria-label', on ? 'Pause' : 'Play'); wake(); };
	const look = (name) => { const from = { ...view }, to = stand(VIEWS[name]); from.yaw = to.yaw + ((from.yaw - to.yaw + 540) % 360 + 360) % 360 - 180; ease(700, (k) => { view.yaw = from.yaw + (to.yaw - from.yaw) * k; view.up = from.up + (to.up - from.up) * k; view.far = from.far + (to.far - from.far) * k; view.at = V.mix(from.at, to.at, k); }); mark(name); };
	const mark = (name) => box.querySelectorAll('[data-view]').forEach((el) => el.setAttribute('aria-pressed', el.dataset.view === name));
	const turn = (x, y) => { moves = moves.filter((m) => !m.look); view.yaw -= x; view.up = Math.min(86, Math.max(-4, view.up + y)); mark(''); wake(); };

	mixBar.addEventListener('input', () => { setMix(+mixBar.value); wake(); });
	for (const el of ends) el.addEventListener('click', () => { const from = mix, to = +el.dataset.to; ease(600, (k) => setMix(from + (to - from) * k)); });
	timeBar.addEventListener('input', () => { if (playing) setPlaying(false); t = fromBar(+timeBar.value); wait = 0; wake(); });
	playButton.addEventListener('click', () => setPlaying(!playing));
	slowButton.addEventListener('click', () => { slow = !slow; slowButton.setAttribute('aria-pressed', slow); });
	box.querySelectorAll('[data-view]').forEach((el) => el.addEventListener('click', () => look(el.dataset.view)));
	canvas.addEventListener('pointerdown', (e) => { if (e.button) return; canvas.setPointerCapture(e.pointerId); let x = e.clientX, y = e.clientY; const stop = new AbortController(), { signal } = stop; canvas.classList.add('held'); canvas.addEventListener('pointermove', (m) => { turn((m.clientX - x) * 0.45, (m.clientY - y) * 0.3); x = m.clientX; y = m.clientY; }, { signal }); for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { stop.abort(); canvas.classList.remove('held'); }, { signal }); });
	canvas.addEventListener('keydown', (e) => { const by = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, 5], ArrowDown: [0, -5] }[e.key]; if (by) { e.preventDefault(); turn(...by); } });
	const gone = new AbortController(), watching = [], watch = (observer, el) => { watching.push(observer); observer.observe(el); };
	document.querySelector('.colors')?.addEventListener('click', () => { colorsUntil = performance.now() + 900; wake(); }, { signal: gone.signal });
	watch(new ResizeObserver(wake), canvas);

	// Fetched when it is nearly in view, and at rest whenever it is not in view
	watch(new IntersectionObserver(async ([e], near) => {
		if (!e.isIntersecting) return; near.disconnect();
		try {
			if (!globalThis.WebGL2RenderingContext) throw new Error('no WebGL 2');
			const [data] = await Promise.all([golfer ??= unpack(GOLFER), after]); if (gone.signal.aborted) return; man = body(data.meta); const made = renderer(canvas, data);
			draw = made; rest = man(0, (k, at) => curves.fix[k](at)).club; ballAt = [rest.sweet[0] + 0.034, 0.0214, rest.sweet[2]];
			guides = [0, 1].map((m) => made.path(along(bringTo(m), m)));
			setMix(0); box.classList.add('ready'); playing = !quiet.matches; if (quiet.matches) t = 1; timeBar.value = toBar(t); setPlaying(playing);
			watch(new IntersectionObserver(([v]) => { seen = v.isIntersecting; last = 0; wake(); }), canvas);
		} catch (problem) { golfer = null; $('.wait').textContent = 'The 3D golfer does not work in this browser.'; console.error(problem); }
	}, { rootMargin: '600px' }), box);
	return () => { gone.abort(); for (const observer of watching) observer.disconnect(); seen = false; cancelAnimationFrame(asked); if (draw) canvas.getContext('webgl2').getExtension('WEBGL_lose_context')?.loseContext(); }; // the last part gives the graphics memory back
}
// On the page of a post. When it unfolds from the list, blog.js does this.
document.querySelectorAll('.golf').forEach((box) => viewer(box));

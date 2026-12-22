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
			R['hand' + s] = Q.turn(grip[s].along, grip[s].palm, shaft, Q.rot(Q.axis(shaft, (s === 'L' ? -14 : -8) * RAD), V.mul(face, s === 'L' ? -1 : 1)));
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

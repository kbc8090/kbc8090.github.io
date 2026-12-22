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

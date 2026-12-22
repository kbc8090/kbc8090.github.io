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

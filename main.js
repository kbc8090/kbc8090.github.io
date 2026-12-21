const root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- Page glow: wait until the page has been drawn once, then fade it in ---------- */
requestAnimationFrame(() => setTimeout(() => root.classList.add('glow')));

/* ---------- Light that follows the pointer across a card ---------- */
addEventListener('pointermove', (e) => {
	const el = e.target.closest?.('.card');
	if (!el) return;
	const box = el.getBoundingClientRect();
	el.style.setProperty('--x', `${e.clientX - box.left}px`);
	el.style.setProperty('--y', `${e.clientY - box.top}px`);
}, { passive: true });

/* ---------- Menu: the lit piece of border goes to the hovered link,
   or rests under the section you are reading ---------- */
const menu = document.querySelector('.menu');
const lit = document.querySelector('.lit');
const links = [...menu.querySelectorAll('a')];
let current = null;
let pointed = null;

function light() {
	const link = pointed || current;
	lit.classList.toggle('on', Boolean(link));
	if (!link) return;
	const a = link.getBoundingClientRect();
	lit.style.setProperty('--to', `${a.left - menu.getBoundingClientRect().left - menu.clientLeft + a.width / 2}px`);
}
const point = (link) => { pointed = link; light(); };
for (const link of links) {
	link.addEventListener('pointerenter', () => point(link));
	link.addEventListener('focus', () => point(link));
	link.addEventListener('blur', () => point(null));
}
menu.addEventListener('pointerleave', () => point(null));

const sections = links
	.filter((a) => a.hash.length > 1 && a.hash !== '#top')
	.map((a) => [a, document.querySelector(a.hash)])
	.filter(([, section]) => section);
function whereAmI() {
	let now = sections.findLast(([, s]) => s.getBoundingClientRect().top < innerHeight * 0.45);
	if (sections.length && scrollY > 0 && scrollY + innerHeight >= root.scrollHeight - 2) now = sections.at(-1);
	const link = now ? now[0] : null;
	if (link === current) return;
	current?.removeAttribute('aria-current');
	link?.setAttribute('aria-current', 'true');
	current = link;
	light();
}
addEventListener('scroll', whereAmI, { passive: true });
addEventListener('resize', () => { whereAmI(); light(); });
document.fonts.ready.then(light);
whereAmI();

/* ---------- Snakes that wander along the background grid ---------- */
const CELL = parseFloat(getComputedStyle(root).getPropertyValue('--cell'));
const COLORS = ['39,224,196', '75,141,255', '163,101,255'];
const FAINT = 0.38;     // brightness at the head; lower is fainter
const SPEED = [70, 130]; // pixels per second, slowest and fastest
const TURN = 0.4;       // chance of turning at each crossing
const canvas = document.getElementById('snakes');
const ctx = canvas.getContext('2d');
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const between = (a, b) => a + Math.random() * (b - a);
let cols, rows, snakes = [], frame = 0, before = 0;

function hatch(anywhere) {
	const dir = Math.floor(Math.random() * 4);
	const [dx, dy] = DIRS[dir];
	let x = Math.floor(Math.random() * (cols + 1));
	let y = Math.floor(Math.random() * (rows + 1));
	if (!anywhere) { // come in from the edge it is facing away from
		if (dx) x = dx > 0 ? -1 : cols + 1;
		else y = dy > 0 ? -1 : rows + 1;
	}
	return {
		dir, trail: [[x, y]], step: 0,
		length: between(5, 11), // in cells
		speed: between(...SPEED) / CELL,
		color: COLORS[Math.floor(Math.random() * COLORS.length)],
	};
}

function move(s, dt) {
	s.step += s.speed * dt;
	while (s.step >= 1) {
		s.step -= 1;
		const [x, y] = s.trail[0];
		const [dx, dy] = DIRS[s.dir];
		s.trail.unshift([x + dx, y + dy]);
		s.trail.length = Math.min(s.trail.length, Math.ceil(s.length) + 2);
		if (Math.random() < TURN) s.dir = (s.dir + (Math.random() < 0.5 ? 1 : 3)) % 4;
	}
	const out = ([x, y]) => x < -1 || y < -1 || x > cols + 1 || y > rows + 1;
	return !s.trail.every(out);
}

function draw(s) {
	const [dx, dy] = DIRS[s.dir];
	const [hx, hy] = s.trail[0];
	const path = [[hx + dx * s.step, hy + dy * s.step], ...s.trail];
	let gone = 0;
	for (let i = 0; i < path.length - 1 && gone < s.length; i++) {
		let [ax, ay] = path[i];
		const [bx, by] = path[i + 1];
		const full = Math.abs(bx - ax) + Math.abs(by - ay);
		if (!full) continue;
		const part = Math.min(full, s.length - gone);
		const ex = ax + (bx - ax) * (part / full);
		const ey = ay + (by - ay) * (part / full);
		// +0.5 puts the 1px stroke exactly on the CSS grid line
		const p = [ax, ay, ex, ey].map((n) => n * CELL + 0.5);
		const fade = ctx.createLinearGradient(...p);
		fade.addColorStop(0, `rgba(${s.color},${FAINT * (1 - gone / s.length)})`);
		fade.addColorStop(1, `rgba(${s.color},${FAINT * (1 - (gone + part) / s.length)})`);
		ctx.strokeStyle = fade;
		ctx.beginPath();
		ctx.moveTo(p[0], p[1]);
		ctx.lineTo(p[2], p[3]);
		ctx.stroke();
		gone += part;
	}
}

function tick(now) {
	const dt = Math.min((now - before) / 1000, 0.1); // no leaps after a pause
	before = now;
	ctx.clearRect(0, 0, innerWidth, innerHeight);
	snakes = snakes.map((s) => (move(s, dt) ? s : hatch(false)));
	snakes.forEach(draw);
	frame = requestAnimationFrame(tick);
}

function size() {
	const dpr = Math.min(devicePixelRatio || 1, 2);
	canvas.width = Math.round(innerWidth * dpr);
	canvas.height = Math.round(innerHeight * dpr);
	ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
	ctx.lineWidth = 1;
	cols = Math.ceil(innerWidth / CELL);
	rows = Math.ceil(innerHeight / CELL);
	const count = Math.max(3, Math.min(10, Math.round((innerWidth * innerHeight) / 190000)));
	while (snakes.length < count) snakes.push(hatch(true));
	snakes.length = count;
}

function run() {
	cancelAnimationFrame(frame);
	if (calm.matches || document.hidden) {
		if (calm.matches) ctx.clearRect(0, 0, innerWidth, innerHeight);
		return;
	}
	before = performance.now();
	frame = requestAnimationFrame(tick);
}
addEventListener('resize', size);
document.addEventListener('visibilitychange', run);
calm.addEventListener('change', run);
size();
run();

/* ---------- The snake running round the boxed paragraph ---------- */
const track = document.querySelector('.track');
if (track) {
	const PACE = 65;    // pixels per second
	const LENGTH = 460; // head to tip of tail, in pixels
	const LAYERS = 40;  // more layers, smoother tail
	const EDGE = 13;    // how far the canvas reaches past the box (matches .track in index.html)
	const pen = track.getContext('2d');
	const box = track.parentElement;
	// Teal at the head, through blue, to violet at the tail
	const mix = (t) => {
		const [a, b, k] = t < 0.5 ? [[39, 224, 196], [75, 141, 255], t * 2] : [[75, 141, 255], [163, 101, 255], t * 2 - 1];
		return a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(',');
	};
	let w, h, around, path, raf = 0, last = 0, head = 0, seen = false;

	const measure = () => {
		const dpr = Math.max(1, devicePixelRatio || 1);
		w = box.offsetWidth;
		h = box.offsetHeight;
		track.width = Math.round((w + EDGE * 2) * dpr);
		track.height = Math.round((h + EDGE * 2) * dpr);
		pen.setTransform(dpr, 0, 0, dpr, 0, 0);
		// Down the middle of the 1px border
		const r = parseFloat(getComputedStyle(box).borderTopLeftRadius) - 0.5;
		path = new Path2D();
		path.roundRect(EDGE + 0.5, EDGE + 0.5, w - 1, h - 1, r);
		around = 2 * (w - 1 + h - 1) - 8 * r + 2 * Math.PI * r;
	};

	// Every layer starts at the head and each is longer than the last, so they
	// pile up bright at the front and thin out to nothing. Because they are
	// strokes on the real path, the tail bends round the corners too.
	const paint = () => {
		pen.clearRect(0, 0, w + EDGE * 2, h + EDGE * 2);
		const length = Math.min(LENGTH, around * 0.45);
		for (const [width, strength] of [[9, 0.006], [5, 0.012], [1.5, 0.075]]) {
			pen.lineWidth = width;
			for (let i = LAYERS; i > 0; i--) {
				const t = i / LAYERS;
				const long = length * t * t;
				pen.strokeStyle = `rgba(${mix(t * t)},${strength})`;
				pen.setLineDash([long, around - long]);
				pen.lineDashOffset = long - head;
				pen.stroke(path);
			}
		}
	};
	const step = (now) => {
		head = (head + PACE * Math.min((now - last) / 1000, 0.1)) % around;
		last = now;
		paint();
		raf = requestAnimationFrame(step);
	};
	const go = () => {
		cancelAnimationFrame(raf);
		if (calm.matches) return pen.clearRect(0, 0, w + EDGE * 2, h + EDGE * 2);
		if (!seen || document.hidden) return;
		last = performance.now();
		raf = requestAnimationFrame(step);
	};
	new ResizeObserver(measure).observe(box);
	new IntersectionObserver(([e]) => { seen = e.isIntersecting; go(); }).observe(box);
	document.addEventListener('visibilitychange', go);
	calm.addEventListener('change', go);
	measure();
}

/* ---------- Open the connection to GitHub as soon as you point at a link to it ---------- */
addEventListener('pointerover', function warm(e) {
	if (!e.target.closest?.('a[href^="https://github.com"]')) return;
	document.head.append(Object.assign(document.createElement('link'), { rel: 'preconnect', href: 'https://github.com' }));
	removeEventListener('pointerover', warm);
}, { passive: true });

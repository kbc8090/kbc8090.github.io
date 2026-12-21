const root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const between = (a, b) => a + Math.random() * (b - a);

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

/* ---------- Random colors ---------- */
const hues = { h1: 184, h2: 298 };
document.querySelector('.colors').addEventListener('click', () => {
	const middle = (hues.h1 + hues.h2) / 2;
	let start, span;
	// Two hues a fair way apart, from everything except the muddy yellows and olives
	// (70 to 138), and never close to the pair already showing.
	do {
		span = between(70, 130);
		start = between(138, 430 - span);
	} while (Math.abs(start + span / 2 - middle) < 45);
	const flip = Math.random() < 0.5;
	hues.h1 = flip ? start + span : start;
	hues.h2 = flip ? start : start + span;
	root.style.setProperty('--h1', hues.h1);
	root.style.setProperty('--h2', hues.h2);
});

/* ---------- The pill that slides between buttons ----------
   `rest` is the button it goes back to when nothing is pointed at, if any.
   `faint` keeps it see-through while it rests, `tall` limits its height. */
function pillFor(group, { rest = null, faint = false, tall = Infinity } = {}) {
	const pill = document.createElement(group.matches('ul') ? 'li' : 'span');
	pill.className = 'pill';
	pill.setAttribute('aria-hidden', 'true');
	group.prepend(pill);
	group.classList.add('goo');
	const links = [...group.querySelectorAll('a, button')];
	let pointed = null;
	let at = null; // the button it is on

	function put(link, shift = 0) {
		const g = group.getBoundingClientRect();
		const box = link.getBoundingClientRect();
		const height = Math.min(box.height, tall);
		const x = box.left - g.left - shift;
		const y = box.top - g.top + (box.height - height) / 2;
		const dx = x - put.x;
		const dy = y - put.y;
		put.x = x;
		put.y = y;
		pill.style.translate = `${x}px ${y}px`;
		pill.style.width = `${box.width}px`;
		pill.style.height = `${height}px`;
		return Math.abs(dx) >= Math.abs(dy) ? '1.5 0.5' : '0.5 1.5'; // stretched along the way it goes
	}
	function snap(link, shift) {
		pill.style.transition = 'none';
		put(link, shift);
		pill.getBoundingClientRect(); // makes the browser apply it before transitions come back
		pill.style.transition = '';
	}
	function update() {
		const link = pointed || rest;
		// The colors button keeps the faint pill, so its two dots stay easy to see
		const dim = !pointed ? faint : pointed.matches('.colors');
		if (link && link !== at) {
			// Out of sight until now: come in from the left, or just be there if nothing is pointed at
			if (!at) snap(link, pointed ? 64 : 0);
			const stretch = put(link);
			if ((at || pointed) && !calm.matches) {
				pill.animate({ scale: ['1 1', stretch, '1 1'] }, { duration: 250, easing: 'ease' });
			}
		}
		at = link;
		pill.classList.toggle('on', Boolean(link));
		if (link) pill.classList.toggle('faint', dim);
		for (const a of links) a.classList.toggle('hot', a === link && !dim);
	}
	const point = (link) => { pointed = link; update(); };
	for (const link of links) {
		link.addEventListener('pointerenter', () => point(link));
		link.addEventListener('focus', () => { if (link.matches(':focus-visible')) point(link); });
		link.addEventListener('blur', () => point(null));
	}
	group.addEventListener('pointerleave', () => point(null));
	const settle = () => { if (at) snap(at); };
	addEventListener('resize', settle);
	document.fonts.ready.then(settle);
	update();
	return (link) => { rest = link; update(); };
}
pillFor(document.querySelector('.buttons'), { rest: document.querySelector('.solid') });
pillFor(document.querySelector('.configs'));

/* ---------- Menu: the pill rests on the section you are reading ---------- */
const nav = document.querySelector('.menu nav');
const restOn = pillFor(nav, { faint: true, tall: 40 });
const links = [...nav.querySelectorAll('a')];
let current = null;

const sections = links
	.filter((a) => a.hash && a.hash !== '#top')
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
	restOn(link);
}
addEventListener('scroll', whereAmI, { passive: true });
addEventListener('resize', whereAmI);
whereAmI();

/* ---------- Snakes that wander along the background grid ---------- */
const CELL = parseFloat(getComputedStyle(root).getPropertyValue('--cell'));
const FAINT = 0.24;     // brightness at the head; lower is fainter
const SPEED = [70, 130]; // pixels per second, slowest and fastest
const TURN = 0.4;       // chance of turning at each crossing
const canvas = document.getElementById('snakes');
const ctx = canvas.getContext('2d');
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
// Whole device pixels, plus half the line's width, so it lands exactly on the CSS grid line
const onGrid = (n) => Math.round(n * CELL * scale) + ctx.lineWidth / 2;
let scale = 1, wide = 0, high = 0, cols, rows, snakes = [], frame = 0, before = 0;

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
		const p = [ax, ay, ex, ey].map(onGrid);
		const fade = ctx.createLinearGradient(...p);
		fade.addColorStop(0, `rgba(255,255,255,${FAINT * (1 - gone / s.length)})`);
		fade.addColorStop(1, `rgba(255,255,255,${FAINT * (1 - (gone + part) / s.length)})`);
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
	ctx.clearRect(0, 0, canvas.width, canvas.height);
	snakes = snakes.map((s) => (move(s, dt) ? s : hatch(false)));
	snakes.forEach(draw);
	frame = requestAnimationFrame(tick);
}

function size() {
	// The page's own width, without the scrollbar
	wide = root.clientWidth;
	high = innerHeight;
	scale = devicePixelRatio || 1;
	canvas.width = Math.round(wide * scale);
	canvas.height = Math.round(high * scale);
	canvas.style.width = `${canvas.width / scale}px`;
	canvas.style.height = `${canvas.height / scale}px`;
	ctx.lineWidth = Math.max(1, Math.round(scale));
	cols = Math.ceil(wide / CELL);
	rows = Math.ceil(high / CELL);
	const count = Math.max(3, Math.min(10, Math.round((wide * high) / 190000)));
	while (snakes.length < count) snakes.push(hatch(true));
	snakes.length = count;
}

function run() {
	cancelAnimationFrame(frame);
	if (calm.matches || document.hidden) {
		if (calm.matches) ctx.clearRect(0, 0, canvas.width, canvas.height);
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
	const LENGTH = 240; // spark to tip of tail, in pixels
	const LAYERS = 70;  // more layers, smoother tail
	const EDGE = 25;    // how far the canvas reaches past the box (matches .track in index.html)
	const SPARK = 20;   // size of the glow round the spark
	const pen = track.getContext('2d');
	const box = track.parentElement;
	// First color at the head, second at the tail, passing through the hues between
	const mix = (t, alpha) => `oklch(${0.82 - 0.17 * t} ${0.15 + 0.06 * t} ${hues.h1 + (hues.h2 - hues.h1) * t} / ${alpha})`;
	let w, h, r, around, path, raf = 0, last = 0, head = 0, seen = false;

	const measure = () => {
		const dpr = Math.max(1, devicePixelRatio || 1);
		w = box.offsetWidth;
		h = box.offsetHeight;
		track.width = Math.round((w + EDGE * 2) * dpr);
		track.height = Math.round((h + EDGE * 2) * dpr);
		pen.setTransform(dpr, 0, 0, dpr, 0, 0);
		// Down the middle of the 1px border
		r = parseFloat(getComputedStyle(box).borderTopLeftRadius) - 0.5;
		path = new Path2D();
		path.roundRect(EDGE + 0.5, EDGE + 0.5, w - 1, h - 1, r);
		around = 2 * (w - 1 + h - 1) - 8 * r + 2 * Math.PI * r;
	};

	// Where the head is: walk the sides and corners in the order roundRect draws them
	const place = (d) => {
		const [left, top, right, bottom] = [EDGE + 0.5, EDGE + 0.5, EDGE + w - 0.5, EDGE + h - 0.5];
		const [across, down, bend] = [w - 1 - 2 * r, h - 1 - 2 * r, (Math.PI / 2) * r];
		const corner = (cx, cy, from) => [cx + r * Math.cos(from + d / r), cy + r * Math.sin(from + d / r)];
		if (d < across) return [left + r + d, top];
		if ((d -= across) < bend) return corner(right - r, top + r, -Math.PI / 2);
		if ((d -= bend) < down) return [right, top + r + d];
		if ((d -= down) < bend) return corner(right - r, bottom - r, 0);
		if ((d -= bend) < across) return [right - r - d, bottom];
		if ((d -= across) < bend) return corner(left + r, bottom - r, Math.PI / 2);
		if ((d -= bend) < down) return [left, bottom - r - d];
		d -= down;
		return corner(left + r, top + r, Math.PI);
	};

	// Every layer starts at the head and each is longer than the last, so they
	// pile up bright at the front and thin out to nothing. Because they are
	// strokes on the real path, the tail bends round the corners too.
	const paint = (now) => {
		pen.clearRect(0, 0, w + EDGE * 2, h + EDGE * 2);
		const length = Math.min(LENGTH, around * 0.3);
		const trail = (long) => {
			pen.setLineDash([long, around - long]);
			pen.lineDashOffset = long - head;
			pen.stroke(path);
		};
		for (const [width, strength] of [[9, 0.0035], [5, 0.007], [1.5, 0.045]]) {
			pen.lineWidth = width;
			for (let i = LAYERS; i > 0; i--) {
				const t = i / LAYERS;
				pen.strokeStyle = mix(t ** 3, strength);
				trail(length * t * t);
			}
		}
		// The spark: white hot for the last few pixels, inside a glow that flickers a little
		pen.lineWidth = 1.5;
		pen.strokeStyle = 'rgba(255,255,255,0.22)';
		for (let i = 1; i <= 8; i++) trail(i * 4);
		const flicker = 0.85 + 0.1 * Math.sin(now / 90) + 0.05 * Math.sin(now / 37);
		const [x, y] = place(head);
		const glow = pen.createRadialGradient(x, y, 0, x, y, SPARK);
		glow.addColorStop(0, `rgba(255,255,255,${0.95 * flicker})`);
		glow.addColorStop(0.09, `rgba(255,255,255,${0.7 * flicker})`);
		glow.addColorStop(0.2, mix(0, 0.34 * flicker));
		glow.addColorStop(0.5, mix(0, 0.09 * flicker));
		glow.addColorStop(1, mix(0, 0));
		pen.fillStyle = glow;
		pen.fillRect(x - SPARK, y - SPARK, SPARK * 2, SPARK * 2);
	};
	const step = (now) => {
		head = (head + PACE * Math.min((now - last) / 1000, 0.1)) % around;
		last = now;
		paint(now);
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

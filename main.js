const root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const between = (a, b) => a + Math.random() * (b - a);
const css = (name) => parseFloat(getComputedStyle(root).getPropertyValue(name)); // a number set in index.html
const CELL = 28; // size of the background grid's squares, in pixels

/* ---------- What can wait until the page has been drawn once ---------- */
const later = (job) => requestAnimationFrame(() => setTimeout(job));

/* ---------- Page glow: fade it in ---------- */
later(() => root.classList.add('glow'));

/* ---------- Light that follows the pointer across a card ---------- */
addEventListener('pointermove', (e) => {
	const el = e.target.closest?.('.card');
	if (!el) return;
	const box = el.getBoundingClientRect();
	el.style.setProperty('--x', `${e.clientX - box.left}px`);
	el.style.setProperty('--y', `${e.clientY - box.top}px`);
}, { passive: true });

/* ---------- Faint light on the background grid, under the pointer ----------
   Drawn once, soft edge and all, and from then on only moved. It goes from square to square, so its
   lines stay where they are while it moves over them, and most pointer moves cost nothing. */
if (matchMedia('(any-hover: hover)').matches) later(() => {
	const LINES = 0.15;  // brightness in the middle, of the grid lines
	const FILL = 0.045;  // and of the squares
	const RADIUS = 160;  // pixels
	const REACH = Math.ceil(RADIUS / CELL); // squares on each side of the pointer's own
	const SIZE = (REACH * 2 + 1) * CELL;
	const spot = document.createElement('canvas');
	spot.className = 'spot';
	spot.setAttribute('aria-hidden', 'true');
	document.body.append(spot);
	let ratio, place;
	const pixel = (n) => Math.round(n * CELL * ratio); // where the grid's line number n falls on the screen

	const draw = (left, top) => {
		spot.width = spot.height = Math.round(SIZE * ratio);
		spot.style.width = `${spot.width / ratio}px`;
		const pen = spot.getContext('2d');
		pen.fillStyle = `rgb(255 255 255/${FILL})`;
		pen.fillRect(0, 0, spot.width, spot.width);
		pen.fillStyle = `rgb(255 255 255/${LINES})`;
		const thick = Math.max(1, Math.ceil(ratio - 0.5)); // about a pixel of the page
		for (let i = 0; i < SIZE / CELL; i++) {
			pen.fillRect(pixel(left + i) - pixel(left), 0, thick, spot.width);
			pen.fillRect(0, pixel(top + i) - pixel(top), spot.width, thick);
		}
		// Keep the middle and let the rest fade away
		pen.globalCompositeOperation = 'destination-in';
		const middle = spot.width / 2;
		const fade = pen.createRadialGradient(middle, middle, 0, middle, middle, RADIUS * ratio);
		for (let t = 0; t <= 1; t += 0.125) fade.addColorStop(t, `rgb(0 0 0/${(Math.cos(Math.PI * t) + 1) / 2})`);
		pen.fillStyle = fade;
		pen.fillRect(0, 0, spot.width, spot.width);
	};

	addEventListener('pointermove', (e) => {
		if (e.pointerType === 'touch') return;
		const [left, top] = [e.clientX, e.clientY].map((n) => Math.floor(n / CELL) - REACH);
		const next = `${left} ${top} ${devicePixelRatio}`;
		if (next === place) return;
		place = next;
		// Drawn the first time, and after zooming or changing screens. Zoom levels where a square is not a
		// whole number of pixels, such as 110%, need it at every square, as the lines are not evenly spaced.
		if (ratio !== devicePixelRatio || CELL * ratio % 1) {
			ratio = devicePixelRatio;
			draw(left, top);
		}
		spot.style.transform = `translate(${pixel(left) / ratio}px,${pixel(top) / ratio}px)`;
		spot.classList.add('on');
	}, { passive: true });
	root.addEventListener('pointerleave', () => {
		spot.classList.remove('on');
		place = '';
	});
});

/* ---------- Buttons that flood with color from where the pointer comes in ---------- */
for (const el of document.querySelectorAll('.flood')) {
	const mark = (e) => {
		const box = el.getBoundingClientRect();
		// A fast pointer is already well outside when it is noticed leaving, so keep to the edge
		const x = Math.min(Math.max(e.clientX - box.left, 0), box.width);
		const y = Math.min(Math.max(e.clientY - box.top, 0), box.height);
		const reach = Math.hypot(Math.max(x, box.width - x), Math.max(y, box.height - y));
		el.style.setProperty('--x', `${x}px`);
		el.style.setProperty('--y', `${y}px`);
		el.style.setProperty('--size', `${reach * 2.35}px`); // the last bit of the circle is its soft edge
	};
	el.addEventListener('pointerenter', mark);
	el.addEventListener('pointerleave', mark);
}

/* ---------- Random colors ---------- */
let colors = Object.fromEntries(['h1', 'l1', 'k1', 'h2', 'l2', 'k2'].map((n) => [n, css(`--${n}`)]));
document.querySelector('.colors').addEventListener('click', () => {
	colors = {};
	for (const n of [1, 2]) {
		colors[`h${n}`] = between(0, 360);     // any hue at all
		colors[`l${n}`] = between(0.64, 0.92); // light enough for the dark text on hovered buttons
		colors[`k${n}`] = between(0.04, 0.29); // from pastel to vivid
	}
	for (const [name, value] of Object.entries(colors)) root.style.setProperty(`--${name}`, value);
});

/* ---------- Font picker ---------- */
const fonts = document.querySelector('.fonts');
const fontList = fonts.querySelector('fieldset');
const fontChoices = [...fonts.querySelectorAll('input')];
function setFont(choice) {
	choice.checked = true;
	root.dataset.font = choice.value;
	fonts.querySelector('summary span').textContent = choice.parentElement.textContent;
}
fonts.addEventListener('change', async ({ target }) => {
	// Fetch it first, so the page goes straight from one font to the other
	await document.fonts.load(`1em ${getComputedStyle(target.parentElement).getPropertyValue('--font')}`).catch(() => {});
	if (!target.checked) return; // another one was picked in the meantime
	const top = fonts.getBoundingClientRect().top;
	setFont(target);
	// The page may have become longer or shorter, so keep the list where it was
	scrollBy({ top: fonts.getBoundingClientRect().top - top, behavior: 'instant' });
	try { localStorage.font = target.value; } catch {} // blocked: it lasts until the next page
});
addEventListener('pointerdown', (e) => { if (!fonts.contains(e.target)) fonts.open = false; });
fonts.addEventListener('keydown', (e) => {
	if (e.key !== 'Escape') return;
	fonts.open = false;
	fonts.querySelector('summary').focus();
});
// Also for pages that were already open, or loaded ahead of time, when it was picked
function savedFont() {
	let name;
	try { name = localStorage.font; } catch {}
	setFont(fontChoices.find((choice) => choice.value === name) ?? fontChoices[0]);
}
savedFont();
addEventListener('storage', savedFont);
addEventListener('pageshow', (e) => e.persisted && savedFont());
document.addEventListener('prerenderingchange', savedFont);

/* ---------- Menu: the line of light goes to the hovered link,
   or rests under the section you are reading ---------- */
const menu = document.querySelector('.menu');
const lit = document.querySelector('.lit');
const links = [...menu.querySelectorAll('a, button')];
const here = menu.querySelector('[aria-current]'); // on the blog, its link is marked from the start
let current = here;
let pointed = null;

function light() {
	const link = pointed || current;
	lit.classList.toggle('on', Boolean(link));
	if (!link) return;
	const a = link.getBoundingClientRect();
	lit.style.setProperty('--to', `${a.left - menu.getBoundingClientRect().left + a.width / 2}px`);
}
const point = (link) => { pointed = link; light(); };
for (const link of links) {
	link.addEventListener('pointerenter', () => point(link));
	// Only for the keyboard: a tap also focuses, and would hold the light there while you scroll on
	link.addEventListener('focus', () => link.matches(':focus-visible') && point(link));
	link.addEventListener('blur', () => point(null));
}
menu.addEventListener('pointerleave', () => point(null));

const sections = links
	.filter((a) => a.hash && a.hash !== '#top')
	.map((a) => [a, document.querySelector(a.hash)])
	.filter(([, section]) => section); // the blog has none of them
function whereAmI() {
	let now = sections.findLast(([, s]) => s.getBoundingClientRect().top < innerHeight * 0.45);
	if (scrollY > 0 && scrollY + innerHeight >= root.scrollHeight - 2) now = sections.at(-1);
	const link = now ? now[0] : here;
	if (link === current) return;
	current?.removeAttribute('aria-current');
	link?.setAttribute('aria-current', 'true');
	current = link;
	light();
}
addEventListener('scroll', whereAmI, { passive: true });
addEventListener('resize', whereAmI);
const widths = new ResizeObserver(light); // the window, or the font arriving, moves the links
for (const el of [menu, ...links]) widths.observe(el);
whereAmI();

/* ---------- One clock for everything that moves ----------
   Both kinds of snake step together, so the screen is redrawn once per step and not twice.
   It stops when the tab is hidden, and when nobody has touched the page for a while. */
const FPS = 30;   // steps per second; more costs more
const REST = 60;  // seconds without the pointer, keys or scrolling before everything pauses
const steps = [];
let ticking = false, before = 0, touched = 0;
function tick(now) {
	if (calm.matches || document.hidden || now - touched > REST * 1000) {
		ticking = false;
		return;
	}
	const dt = Math.min(Math.max(now - before, 0) / 1000, 0.1); // never backwards, and no leaps after a pause
	before = now;
	for (const step of steps) step(now, dt);
	// Not on every frame: fast screens would redraw far more often than anyone can see
	setTimeout(() => requestAnimationFrame(tick), 1000 / FPS - 8);
}
function wake() {
	touched = performance.now();
	if (ticking || !steps.length || calm.matches || document.hidden) return;
	ticking = true;
	before = touched;
	requestAnimationFrame(tick);
}
for (const type of ['pointermove', 'pointerdown', 'keydown', 'scroll', 'resize']) addEventListener(type, wake, { passive: true });
document.addEventListener('visibilitychange', wake);
calm.addEventListener('change', wake);

/* ---------- Snakes that wander along the background grid, except where there is a post to read ---------- */
if (!document.querySelector('article')) {
	const FAINT = 0.18;      // brightness at the head; lower is fainter
	const SPEED = [70, 130]; // pixels per second, slowest and fastest
	const LENGTH = [280, 620]; // pixels, shortest and longest
	const TURN = 0.2;        // chance of turning at each crossing
	const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
	const layer = document.createElement('div');
	layer.className = 'snakes';
	layer.setAttribute('aria-hidden', 'true');
	document.body.append(layer);
	const tip = document.querySelector('.tip');
	const blocks = [...document.querySelectorAll('.btn, .hero img, .boxed, .card, .configs a, summary')]; // what hides the snakes
	const lines = []; // the elements, reused from step to step
	let cols, rows, covers = [], snakes = [];

	const hatch = (anywhere) => {
		const dir = Math.floor(Math.random() * 4);
		const [dx, dy] = DIRS[dir];
		let x = Math.floor(Math.random() * (cols + 1));
		let y = Math.floor(Math.random() * (rows + 1));
		if (!anywhere) { // come in from the edge it is facing away from
			if (dx) x = dx > 0 ? -1 : cols + 1;
			else y = dy > 0 ? -1 : rows + 1;
		}
		return { dir, trail: [[x, y]], step: 0, length: between(...LENGTH) / CELL, speed: between(...SPEED) / CELL }; // in cells
	};

	const move = (s, dt) => {
		s.step += s.speed * dt;
		while (s.step >= 1) {
			s.step -= 1;
			const [x, y] = s.trail[0];
			const [dx, dy] = DIRS[s.dir];
			s.trail.unshift([x + dx, y + dy]);
			s.trail.length = Math.min(s.trail.length, Math.ceil(s.length) + 2);
			if (Math.random() < TURN) s.dir = (s.dir + (Math.random() < 0.5 ? 1 : 3)) % 4;
		}
		return s.trail.some(([x, y]) => x >= -1 && y >= -1 && x <= cols + 1 && y <= rows + 1);
	};

	// Where those are on the page. Measured only when something changes size.
	const measure = () => {
		cols = Math.ceil(root.clientWidth / CELL);
		rows = Math.ceil(innerHeight / CELL);
		const count = Math.max(3, Math.min(10, Math.round((root.clientWidth * innerHeight) / 190000)));
		while (snakes.length < count) snakes.push(hatch(true));
		snakes.length = count;
		covers = blocks.map((el) => {
			const box = el.getBoundingClientRect();
			return [box.left, box.top + scrollY, box.right, box.bottom + scrollY];
		});
	};

	let used;
	const put = (left, top, width, height, light) => {
		const css = `left:${left}px;top:${top}px;width:${width}px;height:${height}px;background:rgb(255 255 255/${light})`;
		const line = lines[used] ??= layer.appendChild(document.createElement('i'));
		if (line.css !== css) line.style.cssText = line.css = css; // most pieces are the same as last time
		used++;
	};
	// One straight piece, minus whatever is covered
	const piece = (ax, ay, bx, by, light, hidden) => {
		const flat = ay === by;
		const [x, y] = [Math.min(ax, bx), Math.min(ay, by)].map((n) => Math.round(n * CELL));
		const at = flat ? y : x;
		let spans = [flat ? [x, Math.round(Math.max(ax, bx) * CELL)] : [y, Math.round(Math.max(ay, by) * CELL)]];
		for (const [left, top, right, bottom] of hidden) {
			const [near, far, from, to] = flat ? [top, bottom, left, right] : [left, right, top, bottom];
			if (at < near - 1 || at >= far) continue;
			spans = spans.flatMap(([a, b]) => [[a, Math.min(b, from)], [Math.max(a, to), b]]).filter(([a, b]) => b > a);
		}
		for (const [a, b] of spans) flat ? put(a, at, b - a, 1, light) : put(at, a, 1, b - a, light);
	};

	steps.push((now, dt) => {
		const hidden = covers
			.map(([left, top, right, bottom]) => [left, top - scrollY, right, bottom - scrollY])
			.filter(([, top, , bottom]) => bottom > 0 && top < innerHeight);
		for (const el of getComputedStyle(tip).opacity > 0 ? [menu, fontList, tip] : [menu, fontList]) {
			const box = el.getBoundingClientRect();
			hidden.push([box.left, box.top, box.right, box.bottom]);
		}
		used = 0;
		snakes = snakes.map((s) => (move(s, dt) ? s : hatch(false)));
		for (const s of snakes) {
			const [dx, dy] = DIRS[s.dir];
			const [hx, hy] = s.trail[0];
			const path = [[hx + dx * s.step, hy + dy * s.step], ...s.trail];
			for (let i = 0, gone = 0; i < path.length - 1 && gone < s.length; i++) {
				const [ax, ay] = path[i];
				const [bx, by] = path[i + 1];
				const full = Math.abs(bx - ax) + Math.abs(by - ay);
				if (!full) continue;
				const part = Math.min(full, s.length - gone);
				// Fades in small steps, too fine to see, so a piece only changes now and then
				const light = Math.round(FAINT * (1 - (gone + part / 2) / s.length) * 80) / 80;
				if (light) piece(ax, ay, ax + (bx - ax) * (part / full), ay + (by - ay) * (part / full), light, hidden);
				gone += part;
			}
		}
		for (let i = used; i < lines.length; i++) if (lines[i].css) lines[i].style.cssText = lines[i].css = '';
	});
	const sizes = new ResizeObserver(measure); // also runs once at the start
	for (const el of [layer, document.body, ...blocks]) sizes.observe(el); // the layer is as big as the window
}

/* ---------- The snake running round the boxed paragraph ---------- */
if (document.querySelector('.track')) {
	const PACE = 65;    // pixels per second
	const LENGTH = 240; // spark to tip of tail, in pixels
	const SPARK = 20;   // size of the glow round the spark
	const track = document.querySelector('.track');
	const pen = track.getContext('2d');
	const box = track.parentElement;
	// First color at the head, second at the tail, passing through the hues between
	const mix = (t, alpha) => {
		const { h1, l1, k1, h2, l2, k2 } = colors;
		const turn = ((h2 - h1 + 540) % 360) - 180; // the short way round the color wheel
		return `oklch(${l1 + (l2 - l1) * t} ${k1 + (k2 - k1) * t} ${h1 + turn * t} / ${alpha})`;
	};
	const points = []; // every pixel the tail lies on, head first
	let shades, mixed; // the tail's colors, and the set of colors they were mixed from
	let w, h, r, edge, around, ratio, head = 0, seen = false;

	const measure = () => {
		ratio = devicePixelRatio;
		const dpr = Math.max(1, ratio);
		w = box.offsetWidth;
		h = box.offsetHeight;
		edge = (track.offsetWidth - w) / 2; // how far the canvas reaches past the box
		const [across, down] = [w, h].map((n) => Math.round((n + edge * 2) * dpr));
		if (track.width === across && track.height === down) return;
		// This also wipes the canvas, so make sure it is drawn again
		track.width = across;
		track.height = down;
		wake();
		pen.setTransform(dpr, 0, 0, dpr, 0, 0);
		// Down the middle of the 1px border
		r = parseFloat(getComputedStyle(box).borderTopLeftRadius) - 0.5;
		around = 2 * (w - 1 + h - 1) - 8 * r + 2 * Math.PI * r;
	};

	// Where the head is: walk the sides and corners clockwise from the top left
	const place = (d) => {
		const [left, top, right, bottom] = [edge + 0.5, edge + 0.5, edge + w - 0.5, edge + h - 0.5];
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

	// A piece of the tail, `d` pixels behind the head. Steps of 1px keep it round in the corners.
	const line = (d, long) => {
		pen.beginPath();
		for (let i = d; i <= d + long; i++) pen.lineTo(points[i][0], points[i][1]);
		pen.stroke();
	};

	// The tail is short pieces laid end to end, each a little fainter than the one before.
	// 'lighter' adds them up, so no seam shows where two pieces meet.
	const paint = (now) => {
		pen.clearRect(0, 0, w + edge * 2, h + edge * 2);
		pen.globalCompositeOperation = 'lighter';
		// The strokes lie on top of each other, so work out their shared path once. The colors last until new ones are rolled.
		for (let i = 0; i <= LENGTH; i++) points[i] = place((head - i + around) % around);
		if (mixed !== colors) [shades, mixed] = [[], colors];
		let n = 0;
		for (const [width, strength, piece] of [[9, 0.0035, 8], [5, 0.007, 8], [1.5, 0.045, 4]]) {
			pen.lineWidth = width;
			for (let d = 0; d < LENGTH; d += piece) {
				const t = (d + piece / 2) / LENGTH;
				pen.strokeStyle = shades[n++] ??= mix(t, 0.9 * (1 - (1 - strength) ** (70 * (1 - Math.sqrt(t)))));
				line(d, piece);
			}
		}
		pen.globalCompositeOperation = 'source-over';
		// The spark: white hot for the last few pixels, inside a glow that flickers a little
		pen.lineWidth = 1.5;
		for (let d = 0; d < 32; d += 4) {
			pen.strokeStyle = `rgba(255,255,255,${1 - 0.78 ** (8 - d / 4)})`;
			line(d, 4);
		}
		const flicker = 0.85 + 0.1 * Math.sin(now / 90) + 0.05 * Math.sin(now / 37);
		const [x, y] = points[0];
		const glow = pen.createRadialGradient(x, y, 0, x, y, SPARK);
		glow.addColorStop(0, `rgba(255,255,255,${0.95 * flicker})`);
		glow.addColorStop(0.09, `rgba(255,255,255,${0.7 * flicker})`);
		glow.addColorStop(0.2, mix(0, 0.34 * flicker));
		glow.addColorStop(0.5, mix(0, 0.09 * flicker));
		glow.addColorStop(1, mix(0, 0));
		pen.fillStyle = glow;
		pen.fillRect(x - SPARK, y - SPARK, SPARK * 2, SPARK * 2);
	};
	steps.push((now, dt) => {
		if (!seen) return;
		if (ratio !== devicePixelRatio) measure(); // zoomed, or moved to another screen: the box itself stays the same size
		head = (head + PACE * dt) % around;
		paint(now);
	});
	new ResizeObserver(measure).observe(track); // also runs once at the start
	new IntersectionObserver((entries) => { seen = entries.at(-1).isIntersecting; }).observe(box); // the newest is last
}
wake();

/* ---------- Open the connection to GitHub as soon as you point at a link to it ---------- */
addEventListener('pointerover', function warm(e) {
	if (!e.target.closest?.('a[href^="https://github.com"]')) return;
	document.head.append(Object.assign(document.createElement('link'), { rel: 'preconnect', href: 'https://github.com' }));
	removeEventListener('pointerover', warm);
}, { passive: true });

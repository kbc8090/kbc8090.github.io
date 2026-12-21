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

/* ---------- Menu: the line of light goes to the hovered link,
   or rests under the section you are reading ---------- */
const menu = document.querySelector('.menu');
const lit = document.querySelector('.lit');
const links = [...menu.querySelectorAll('a, button')];
let current = null;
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
	link.addEventListener('focus', () => point(link));
	link.addEventListener('blur', () => point(null));
}
menu.addEventListener('pointerleave', () => point(null));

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
	light();
}
addEventListener('scroll', whereAmI, { passive: true });
addEventListener('resize', () => { whereAmI(); light(); });
document.fonts.ready.then(light);
whereAmI();

/* ---------- The snake running round the boxed paragraph ---------- */
const track = document.querySelector('.track');
if (track) {
	const PACE = 65;    // pixels per second
	const FPS = 30;     // redraws per second; more costs more
	const LENGTH = 240; // spark to tip of tail, in pixels
	const EDGE = 25;    // how far the canvas reaches past the box (matches .track in index.html)
	const SPARK = 20;   // size of the glow round the spark
	const pen = track.getContext('2d');
	const box = track.parentElement;
	// First color at the head, second at the tail, passing through the hues between
	const mix = (t, alpha) => `oklch(${0.82 - 0.17 * t} ${0.15 + 0.06 * t} ${hues.h1 + (hues.h2 - hues.h1) * t} / ${alpha})`;
	let w, h, r, around, raf = 0, last = 0, head = 0, seen = false;

	const measure = () => {
		const dpr = Math.max(1, devicePixelRatio || 1);
		w = box.offsetWidth;
		h = box.offsetHeight;
		track.width = Math.round((w + EDGE * 2) * dpr);
		track.height = Math.round((h + EDGE * 2) * dpr);
		pen.setTransform(dpr, 0, 0, dpr, 0, 0);
		// Down the middle of the 1px border
		r = parseFloat(getComputedStyle(box).borderTopLeftRadius) - 0.5;
		around = 2 * (w - 1 + h - 1) - 8 * r + 2 * Math.PI * r;
	};

	// Where the head is: walk the sides and corners clockwise from the top left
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

	// A piece of the tail, `d` pixels behind the head. Steps of 1px keep it round in the corners.
	const line = (d, long) => {
		pen.beginPath();
		for (let i = 0; i <= long; i++) pen.lineTo(...place((head - d - i + around) % around));
		pen.stroke();
	};

	// The tail is short pieces laid end to end, each a little fainter than the one before.
	// 'lighter' adds them up, so no seam shows where two pieces meet.
	const paint = (now) => {
		pen.clearRect(0, 0, w + EDGE * 2, h + EDGE * 2);
		pen.globalCompositeOperation = 'lighter';
		const length = Math.min(LENGTH, around * 0.3);
		for (const [width, strength, piece] of [[9, 0.0035, 8], [5, 0.007, 8], [1.5, 0.045, 4]]) {
			pen.lineWidth = width;
			for (let d = 0; d < length; d += piece) {
				const t = Math.min(1, (d + piece / 2) / length);
				pen.strokeStyle = mix(t, 0.9 * (1 - (1 - strength) ** (70 * (1 - Math.sqrt(t)))));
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
		raf = requestAnimationFrame(step);
		if (now - last < 1000 / FPS - 2) return; // fast screens would redraw it far more often than anyone can see
		head = (head + PACE * Math.min((now - last) / 1000, 0.1)) % around;
		last = now;
		paint(now);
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

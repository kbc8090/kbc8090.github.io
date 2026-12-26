// build.mjs also puts the parts about the background, by their titles, into the 404 page
const root = document.documentElement;
const between = (a, b) => a + Math.random() * (b - a);
const css = (name) => parseFloat(getComputedStyle(root).getPropertyValue(name)); // a number set in index.html
const CELL = 28; // size of the background grid's squares, in pixels
const onPage = []; // what to do each time a page has come in, also the first one

/* ---------- What can wait until the page has been drawn once ---------- */
const later = (job) => requestAnimationFrame(() => setTimeout(job));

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
const chromium = !('mozInnerScreenX' in window || 'GestureEvent' in window); // Chrome, Edge and so on, not Firefox or Safari
// How canvases are drawn. The first time Chromium has the graphics card draw one, the whole picture can stop for a moment, just
// when you scroll there. This makes the processor do it instead, which is quick for such small ones.
const DRAWN = { willReadFrequently: chromium };
let shine = () => {};
if (matchMedia('(any-hover: hover)').matches) {
	const LINES = 0.15;  // brightness in the middle, of the grid lines
	const FILL = 0.045;  // and of the squares
	const RADIUS = 160;  // pixels
	const REACH = Math.ceil(RADIUS / CELL); // squares on each side of the pointer's own
	const SIZE = (REACH * 2 + 1) * CELL;
	const spot = document.createElement('canvas');
	spot.className = 'spot';
	spot.setAttribute('aria-hidden', 'true');
	let ratio, place;
	const pixel = (n) => Math.round(n * CELL * ratio); // where the grid's line number n falls on the screen

	const draw = (left, top) => {
		spot.width = spot.height = Math.round(SIZE * ratio);
		spot.style.width = `${spot.width / ratio}px`;
		const pen = spot.getContext('2d', DRAWN);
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

	shine = (e, atOnce) => {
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
		if (!spot.isConnected) {
			document.body.append(spot);
			if (!atOnce) getComputedStyle(spot).opacity; // noticed while it is still dark, or it would not fade in
		}
		spot.classList.add('on');
	};
	addEventListener('pointermove', shine, { passive: true });
	root.addEventListener('pointerleave', () => {
		spot.classList.remove('on');
		place = '';
	});
}

/* ---------- Buttons that flood with color from where the pointer comes in ---------- */
// Where the pointer is in a button, and how far it is from there to the furthest corner
function spotIn(el, e) {
	const box = el.getBoundingClientRect();
	// A fast pointer is already well outside when it is noticed leaving, so keep to the edge
	const x = Math.min(Math.max(e.clientX - box.left, 0), box.width);
	const y = Math.min(Math.max(e.clientY - box.top, 0), box.height);
	return { x, y, reach: Math.hypot(Math.max(x, box.width - x), Math.max(y, box.height - y)) };
}
function fillFrom(el, e) {
	const { x, y, reach } = spotIn(el, e);
	el.style.setProperty('--x', `${x}px`);
	el.style.setProperty('--y', `${y}px`);
	el.style.setProperty('--size', `${reach * 2.35}px`); // the last bit of the circle is its soft edge
}
// Pressing one sends out a wave of light, which fades when you let go
const press = (el) => el.addEventListener('pointerdown', (e) => {
	if (e.button) return;
	const { x, y, reach } = spotIn(el, e);
	const wave = document.createElement('i');
	wave.className = 'wave';
	wave.style.cssText = `left:${x}px;top:${y}px;width:${reach * 2.5}px`;
	el.append(wave);
	wave.animate({ transform: ['scale(0.08)', 'none'] }, { duration: 450, easing: 'cubic-bezier(0.2, 0.6, 0.3, 1)' });
	const held = new AbortController();
	const fade = () => {
		held.abort();
		wave.animate({ opacity: [1, 0] }, { duration: 380, easing: 'ease-out', fill: 'forwards' }).onfinish = () => wave.remove();
	};
	for (const type of ['pointerup', 'pointercancel']) addEventListener(type, fade, { signal: held.signal });
});
function flood(el) {
	for (const type of ['pointerenter', 'pointerleave']) el.addEventListener(type, (e) => fillFrom(el, e));
	press(el);
}

/* ---------- Links in text: the line under them burns like a fuse ---------- */
function fuse(link) {
	let fire; // the line, while it catches or goes out
	const spark = (kind, frames, how) => {
		const el = document.createElement('i');
		el.className = kind;
		link.append(el);
		el.animate(frames, how).onfinish = () => el.remove();
		return el;
	};
	const cut = (left, right) => `inset(0 ${right}px 0 ${left}px)`; // what is dark on either side
	const burn = (frames, how) => {
		fire?.cancel();
		fire = link.animate(frames, { ...how, pseudoElement: '::after' });
	};
	// Both ways at the same speed, so it reaches the end that is nearer first
	const light = (x) => {
		const w = link.offsetWidth;
		const near = Math.min(x, w - x);
		const far = w - near;
		const duration = far * 1.7 + 60;
		link.classList.add('burning');
		burn({ clipPath: [cut(x, w - x), cut(x - near, w - x - near), cut(0, 0)], offset: [0, near / far, 1] }, { duration });
		for (const to of [0, w]) {
			const time = Math.abs(to - x) / far * duration;
			if (time < 20) continue; // it starts there
			const there = `translateX(${to}px)`;
			spark('ember', { transform: [`translateX(${x}px)`, there, there], opacity: [1, 1, 0], offset: [0, time / (time + 90), 1] }, time + 90);
		}
	};
	const goOut = (x) => {
		const from = getComputedStyle(link, '::after').clipPath; // it may not have burnt through yet
		link.classList.remove('burning');
		burn({ clipPath: [from, cut(x, link.offsetWidth - x)] }, { duration: 200, easing: 'ease-in' });
	};
	link.addEventListener('pointerenter', (e) => light(spotIn(link, e).x));
	link.addEventListener('pointerleave', (e) => goOut(spotIn(link, e).x));
	link.addEventListener('focus', () => { if (link.matches(':focus-visible:not(:hover)')) light(0); });
	link.addEventListener('blur', () => { if (link.matches('.burning:not(:hover)')) goOut(link.offsetWidth); });
	link.addEventListener('click', (e) => {
		const x = e.detail ? spotIn(link, e).x : link.offsetWidth / 2; // or it was the Enter key
		light(x);
		for (let i = 0; i < 9; i++) {
			const away = between(-26, 26);
			spark('fleck', [
				{ transform: 'none', opacity: 1, easing: 'cubic-bezier(0.2, 0.7, 0.5, 1)' },
				{ transform: `translate(${away * 0.6}px, ${between(-24, -8)}px)`, opacity: 1, offset: 0.4, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)' },
				{ transform: `translate(${away}px, ${between(6, 16)}px)`, opacity: 0 },
			], between(320, 520)).style.left = `${x}px`;
		}
	});
}

// Everything in a page that does something, once for each page
function dress(part) {
	part.querySelectorAll('.go a, .intro > p a, footer a').forEach(fuse);
	part.querySelectorAll('.flood').forEach(flood);
	part.querySelectorAll('.solid').forEach(press);
	part.querySelectorAll('.track').forEach(runAround);
}

/* ---------- Random colors ----------
   They last until the tab is closed. The next page puts them on before it is drawn, at the top of index.html. */
const pageColors = () => Object.fromEntries(['h1', 'l1', 'k1', 'h2', 'l2', 'k2'].map((n) => [n, css(`--${n}`)]));
let colors = pageColors();
document.querySelector('.colors').addEventListener('click', () => {
	colors = recipes[root.dataset.theme]();
	for (const [name, value] of Object.entries(colors)) root.style.setProperty(`--${name}`, value);
	try { localStorage.rolled = sessionStorage[colorKey()] = root.style.cssText; } catch {} // blocked: they last until the next page
});
// For pages that were already open, or loaded ahead of time, when they were rolled
function savedColors() {
	let saved;
	try { saved = sessionStorage[colorKey()] ?? ''; } catch { return; }
	if (saved === root.style.cssText) return;
	root.style.cssText = `${saved}; transition: none`; // at once, without the fade
	colors = pageColors();
	root.style.transition = '';
}
document.addEventListener('prerenderingchange', savedColors);
// Firefox shows a page it kept for the Back button an old copy of sessionStorage. So the newest colors are noted in
// localStorage too, only for such a page to see that they changed while it was away. A new visit never reads that.
let rolled;
addEventListener('pagehide', () => { try { rolled = localStorage.rolled; } catch {} });
addEventListener('pageshow', (e) => {
	if (!e.persisted) return;
	try { if (localStorage.rolled !== rolled) sessionStorage[colorKey()] = localStorage.rolled; } catch {}
	savedColors();
});

/* ---------- Dark, dim or light ----------
   Remembered in localStorage: like a cookie, but it stays in the browser. */
const modes = document.querySelector('.modes');
const modeChoices = [...modes.querySelectorAll('input')];
let most; // the lightest that the page's two colors can get
const slideTo = (choice) => modes.style.setProperty('--at', modeChoices.indexOf(choice));
function setMode(choice) {
	choice.checked = true;
	slideTo(choice);
	root.dataset.mode = choice.value;
	most = css('--most');
	colors = { ...colors }; // so the snake round the box mixes its colors again
	document.querySelector('[name="theme-color"]').content = getComputedStyle(root).getPropertyValue('--bg').trim(); // the bars around it on a phone
}
modes.addEventListener('change', ({ target }) => {
	try { localStorage.mode = target.value; } catch {} // blocked: it lasts until the next page
	modes.classList.add('picked');
	if (!document.startViewTransition) return setMode(target);
	slideTo(target); // right away, while the browser still gets the melting ready
	root.classList.add('switching');
	const melt = document.startViewTransition(() => setMode(target));
	switching = melt;
	melt.finished.finally(() => switching === melt && root.classList.remove('switching')); // or another one has started
});
modes.addEventListener('pointerleave', ({ clientX: x, clientY: y }) => {
	const box = modes.getBoundingClientRect();
	const still = x > box.left && x < box.right && y > box.top && y < box.bottom; // the melting page only got in between
	if (!still) modes.classList.remove('picked');
});
let switching;
// On a phone, a tap goes on to the next one: only that lands on the switch itself instead of a choice
modes.addEventListener('click', (e) => {
	if (e.target === modes) modeChoices[(modeChoices.findIndex((choice) => choice.checked) + 1) % modeChoices.length].click();
});
// Also for pages that were already open, or loaded ahead of time, when it was picked
function savedMode() {
	let name;
	try { name = localStorage.mode; } catch {}
	setMode(modeChoices.find((choice) => choice.value === name) ?? modeChoices[1]); // dim, for a first visit
}
savedMode();
addEventListener('storage', savedMode);
addEventListener('pageshow', (e) => e.persisted && savedMode());
document.addEventListener('prerenderingchange', savedMode);

/* ---------- Themes ----------
   A theme is its styles, plus its own way to roll random colors. What was rolled in one stays there while you try another. */
const themes = document.querySelector('.themes');
const themeChoices = [...themes.querySelectorAll('input')];
const themeButton = themes.querySelector('summary');
let wave;
const reshaped = []; // to run when the boxes may have other corners
const colorKey = () => (root.dataset.theme === 'glass' ? 'colors' : `colors-${root.dataset.theme}`);
const recipes = {
	// Two colors that belong to nothing but chance
	glass: () => ({ h1: between(0, 360), l1: between(0.64, 0.92), k1: between(0.04, 0.29), h2: between(0, 360), l2: between(0.64, 0.92), k2: between(0.04, 0.29) }),
	// A hot color that cools down into another; the page itself stays gray
	edge: () => {
		const h = between(0, 360);
		return { h1: h, l1: between(0.78, 0.9), k1: between(0.13, 0.24), h2: (h + 360 + between(35, 150) * (Math.random() < 0.5 ? -1 : 1)) % 360, l2: between(0.62, 0.76), k2: between(0.15, 0.26), tint: h, tk: 0.004 };
	},
	// Any two bright lights
	dots: () => ({ h1: between(0, 360), l1: between(0.76, 0.9), k1: between(0.12, 0.26), h2: between(0, 360), l2: between(0.7, 0.86), k2: between(0.12, 0.26), tint: between(0, 360), tk: 0.01 }),
	// The finish of the metal, from plain steel to strongly dyed, and a polished color that goes with it
	metal: () => {
		const dye = between(0, 360);
		return { h1: (dye + 360 + between(-60, 60)) % 360, l1: between(0.74, 0.86), k1: between(0.07, 0.16), h2: (dye + 360 + between(-60, 60)) % 360, l2: between(0.8, 0.9), k2: between(0.05, 0.12), tint: dye, tk: between(0.004, 0.06) };
	},
	// Two colors far enough apart to blend into a third
	grain: () => {
		const h = between(0, 360);
		const turn = between(60, 150) * (Math.random() < 0.5 ? -1 : 1);
		return { h1: h, l1: between(0.72, 0.84), k1: between(0.1, 0.2), h2: (h + 360 + turn) % 360, l2: between(0.68, 0.8), k2: between(0.1, 0.2), tint: (h + 360 + turn) % 360, tk: 0.018 };
	},
	// A gray with a hint of color, and any two lights under the boxes
	float: () => ({ h1: between(0, 360), l1: between(0.72, 0.88), k1: between(0.1, 0.22), h2: between(0, 360), l2: between(0.68, 0.84), k2: between(0.1, 0.22), tint: between(0, 360), tk: between(0.006, 0.026) }),
};
function setTheme(name) {
	const choice = themeChoices.find((c) => c.value === name) ?? themeChoices[1];
	choice.checked = true;
	root.dataset.theme = choice.value;
	themeButton.querySelector('span').textContent = choice.dataset.name;
	let saved = '';
	try { saved = sessionStorage[colorKey()] ?? ''; } catch {}
	root.style.cssText = `${saved}; transition: none`;
	most = css('--most');
	colors = pageColors();
	root.style.transition = '';
	document.querySelector('[name="theme-color"]').content = getComputedStyle(root).getPropertyValue('--bg').trim();
	for (const button of tryIt.children) button.ariaPressed = button.value === choice.value;
	for (const fit of reshaped) fit();
}
function pickTheme(name) {
	try { localStorage.theme = name; } catch {}
	if (!document.startViewTransition) return setTheme(name);
	root.classList.add('switching');
	const melt = document.startViewTransition(() => setTheme(name));
	switching = melt;
	melt.finished.finally(() => switching === melt && root.classList.remove('switching'));
	melt.finished.then(() => wave?.());
}
themes.addEventListener('change', ({ target }) => pickTheme(target.value));
async function closeThemes() {
	if (!themes.open) return;
	themes.classList.add('closing');
	await Promise.allSettled(themes.querySelector('fieldset').getAnimations().map((animation) => animation.finished));
	if (!themes.classList.contains('closing')) return;
	themes.open = false;
	themes.classList.remove('closing');
}
themeButton.addEventListener('click', (e) => {
	if (!themes.open) return;
	e.preventDefault();
	if (themes.classList.contains('closing')) themes.classList.remove('closing');
	else closeThemes();
});
addEventListener('pointerdown', (e) => { if (!themes.contains(e.target)) closeThemes(); });
themes.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeThemes(); themeButton.focus(); } });
const tryIt = document.querySelector('.try');
tryIt.addEventListener('click', (e) => e.target.value && pickTheme(e.target.value));
setTheme(root.dataset.theme);
/* What the themes do with the pointer. All of it happens once per frame, and only while the pointer moves. */
{
const pointer = { x: -999, y: -999 };
let queued = false;
let ring; // the wave that is under way
const LINES = '.menu, main, .cards, .posts .card, .boxed, .hero, .sheet';
const REACH = 340;
const lines = () => [...document.querySelectorAll(LINES)].map((el) => [el, el.getBoundingClientRect()]);
const lightUp = () => {
	const all = lines(); // first look, then change
	for (const [el, box] of all) {
		const near = pointer.x > box.left - REACH && pointer.x < box.right + REACH && pointer.y > box.top - REACH && pointer.y < box.bottom + REACH;
		el.classList.toggle('lit', near);
		if (!near) continue;
		el.style.setProperty('--mx', `${pointer.x - box.left}px`);
		el.style.setProperty('--my', `${pointer.y - box.top}px`);
		if (el.localName === 'main') el.style.setProperty('--w', `${box.width - 1}px`);
	}
}
// A wave of light through all the lines you see
const pulse = (x, y) => {
	const mine = (ring = {});
	const start = performance.now();
	const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 260;
	const all = lines().filter(([, box]) => box.bottom > 0 && box.top < innerHeight);
	const top = scrollY;
	const frame = (now) => {
		const t = Math.min(1, Math.max(0, now - start) / 1000);
		if (mine !== ring || t === 1) {
			for (const [el] of all) if (mine === ring) el.classList.remove('pulse');
			return;
		}
		for (const [el, box] of all) {
			el.style.setProperty('--ring', `${far * (1 - (1 - t) ** 1.6)}px`);
			el.style.setProperty('--fade', `${100 * (1 - t ** 3)}%`);
			el.style.setProperty('--cx', `${x - box.left}px`);
			el.style.setProperty('--cy', `${y - box.top + (el.matches('.menu') ? 0 : scrollY - top)}px`);
			if (el.localName === 'main') el.style.setProperty('--w', `${box.width - 1}px`);
			el.classList.add('pulse');
		}
		requestAnimationFrame(frame);
	};
	requestAnimationFrame(frame);
}
let held;
const follow = {
	edge: lightUp,
	dots() {
		const lamp = document.querySelector('.lamp');
		if (!lamp) return;
		const torch = lamp.querySelector('.torch') ?? lamp.appendChild(Object.assign(document.createElement('b'), { className: 'torch' }));
		torch.style.transform = `translate(${pointer.x}px, ${pointer.y}px)`;
	},
	float() {
		const card = document.elementFromPoint(pointer.x, pointer.y)?.closest('.cards .card');
		if (held && held !== card) {
			held.classList.remove('held');
			for (const name of ['--tx', '--ty', '--ts']) held.style.removeProperty(name);
		}
		held = card;
		if (!card) return;
		const box = card.getBoundingClientRect();
		card.classList.add('held');
		card.style.setProperty('--ty', `${((pointer.x - box.left) / box.width - 0.5) * 22}deg`);
		card.style.setProperty('--tx', `${((pointer.y - box.top) / box.height - 0.5) * -16}deg`);
		card.style.setProperty('--ts', 1.05);
	},
};
const followSoon = () => {
	if (queued || !follow[root.dataset.theme]) return;
	queued = true;
	requestAnimationFrame(() => { queued = false; follow[root.dataset.theme]?.(); });
}
addEventListener('pointermove', (e) => {
	if (e.pointerType === 'touch') return;
	[pointer.x, pointer.y] = [e.clientX, e.clientY];
	followSoon();
}, { passive: true });
addEventListener('scroll', followSoon, { passive: true });
root.addEventListener('pointerleave', () => { pointer.x = pointer.y = -999; followSoon(); });
// It greets you with one, too
wave = () => root.dataset.theme === 'edge' && pulse(innerWidth / 2, 0);
setTimeout(wave, 350);
addEventListener('click', (e) => { if (root.dataset.theme === 'edge' && e.isTrusted && e.clientX + e.clientY && !e.target.closest('.try, .themes')) pulse(e.clientX, e.clientY); });
}
/* ---------- Font picker ---------- */
const fonts = document.querySelector('.fonts:not(.themes)');
const fontList = fonts.querySelector('fieldset');
const fontButton = fonts.querySelector('summary');
const fontChoices = [...fonts.querySelectorAll('input')];
function setFont(choice) {
	choice.checked = true;
	root.dataset.font = choice.value;
	fontButton.querySelector('span').textContent = choice.parentElement.textContent;
}
fonts.addEventListener('change', async ({ target }) => {
	// Fetch it first, so the page goes straight from one font to the other
	const family = getComputedStyle(target.parentElement).getPropertyValue('--font');
	await Promise.all([400, 500, 650].map((weight) => document.fonts.load(`${weight} 1em ${family}`))).catch(() => {});
	if (!target.checked) return; // another one was picked in the meantime
	const top = fonts.getBoundingClientRect().top;
	setFont(target);
	// The page may have become longer or shorter, so keep the list where it was
	scrollBy({ top: fonts.getBoundingClientRect().top - top, behavior: 'instant' });
	try { localStorage.font = target.value; } catch {} // blocked: it lasts until the next page
});
// Browsers hide a closed box at once, so it is only really closed when its animation is over
async function closeFonts() {
	if (!fonts.open) return;
	fonts.classList.add('closing');
	await Promise.allSettled(fontList.getAnimations().map((animation) => animation.finished));
	if (!fonts.classList.contains('closing')) return; // opened again in the meantime
	fonts.open = false;
	fonts.classList.remove('closing');
}
fontButton.addEventListener('click', (e) => {
	if (!fonts.open) return; // the browser opens it
	e.preventDefault();
	if (fonts.classList.contains('closing')) fonts.classList.remove('closing');
	else closeFonts();
});
addEventListener('pointerdown', (e) => { if (!fonts.contains(e.target)) closeFonts(); });
fonts.addEventListener('keydown', (e) => {
	if (e.key !== 'Escape') return;
	closeFonts();
	fontButton.focus();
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

/* ---------- Menu: the section you are reading has a box ---------- */
const menu = document.querySelector('.menu');
const menuLinks = [...menu.querySelectorAll('a[href^="/"]')];
let current = menu.querySelector('[aria-current]');
let here;  // the link of the whole page, on the others than the home page
let parts; // the links to parts of this page, with those parts

function whereAmI() {
	let now = parts.findLast(([, s]) => s.getBoundingClientRect().top < innerHeight * 0.45);
	if (scrollY > 0 && scrollY + innerHeight >= root.scrollHeight - 2) now = parts.at(-1);
	const link = now ? now[0] : here;
	if (link === current) return;
	current?.removeAttribute('aria-current');
	link?.setAttribute('aria-current', 'true');
	current = link;
}
addEventListener('scroll', whereAmI, { passive: true });
addEventListener('resize', whereAmI);
onPage.push(() => {
	here = menuLinks.find((link) => link.pathname !== '/' && location.pathname.startsWith(link.pathname));
	parts = menuLinks.filter((link) => link.hash && link.pathname === location.pathname).map((link) => [link, document.querySelector(link.hash)]);
	whereAmI();
});

/* ---------- The name: its dot hops over the letters, lights each one up, and goes back ---------- */
const brand = menu.querySelector('.brand');
const dot = brand.querySelector('.dot');
let pointed = false;
let hopping = false;
// The letters stay lit while you point at the name, and at least until the dot is back
const light = () => brand.classList.toggle('on', pointed || hopping);

function hop() {
	// Where the dot has to land depends on the font, so it is measured
	const { fontWeight, fontSize, fontFamily } = getComputedStyle(brand);
	const pen = document.createElement('canvas').getContext('2d');
	pen.font = `${fontWeight} ${fontSize} ${fontFamily}`;
	const size = parseFloat(fontSize);
	const own = pen.measureText('.');
	const radius = own.actualBoundingBoxAscent / 2;
	const box = dot.getBoundingClientRect();
	const center = (own.actualBoundingBoxRight - own.actualBoundingBoxLeft) / 2;
	const line = (box.height + own.fontBoundingBoxAscent - own.fontBoundingBoxDescent) / 2; // the baseline
	dot.style.transformOrigin = `${center}px ${line - radius}px`;

	// Each stop: how far away, how high, how long the hop there takes, and how high it jumps
	const letters = [...brand.children].filter((el) => el !== dot).reverse();
	const stops = letters.map((el, i) => {
		const { left, width } = el.getBoundingClientRect();
		const top = pen.measureText(el.textContent).actualBoundingBoxAscent;
		return { el, x: left + width / 2 - box.left - center, y: top, time: i ? 115 : 150, jump: size * 0.4 };
	});
	stops.push({ x: 0, y: 0, time: 330, jump: size * 0.75 }, { x: 0, y: 0, time: 120, jump: size * 0.18 });

	const total = stops.reduce((sum, stop) => sum + stop.time, 0);
	const path = [{ offset: 0, transform: 'none' }];
	let [x, y, time] = [0, 0, 0];
	stops.forEach((to, n) => {
		const steps = Math.ceil(to.time / 14);
		for (let i = 1; i <= steps; i++) {
			const u = i / steps;
			// Bigger in the air, so you can follow it: it grows on the first hop and shrinks on the way home
			const grown = n === 0 ? u : n < letters.length ? 1 : n === letters.length ? 1 - u : 0;
			const high = y + (to.y - y) * u + 4 * to.jump * u * (1 - u) + radius * 0.7 * grown;
			path.push({
				offset: Math.min((time + to.time * u) / total, 1),
				transform: `translate(${x + (to.x - x) * u}px, ${-high}px) scale(${1 + 0.7 * grown})`,
			});
		}
		({ x, y } = to);
		time += to.time;
		if (!to.el) return;
		to.el.style.setProperty('--hit', `${time}ms`);
		to.el.animate([
			{ transform: 'none', easing: 'ease-out' },
			{ transform: 'translateY(1.5px) scaleY(0.84)', offset: 0.25 },
			{ transform: 'translateY(-1px) scaleY(1.04)', offset: 0.6 },
			{ transform: 'none' },
		], { duration: 320, delay: time - 15 });
	});
	hopping = true;
	dot.animate(path, total).onfinish = () => { hopping = false; light(); };
}
function point(on) {
	if (on === pointed) return;
	pointed = on;
	if (on && !hopping) hop();
	light();
}
brand.addEventListener('pointerenter', () => point(true));
brand.addEventListener('pointerleave', () => point(false));
brand.addEventListener('focus', () => brand.matches(':focus-visible') && point(true));
brand.addEventListener('blur', () => { if (!brand.matches(':hover')) point(false); }); // a new page takes the focus away as well

/* ---------- One clock for everything that moves ----------
   The snakes and the glow step together, so the screen is redrawn once per step and not three times.
   It stops when the tab is hidden, when the desktop on the Linux page covers everything, and when
   nobody has touched the page for a while. Where there is a post to read, only the glow goes on. */
const FPS = 30;   // steps per second; more costs more
const REST = 60;  // seconds without the pointer, keys or scrolling before everything pauses
const steps = [];  // the snakes
const always = []; // the glow
const reading = () => root.classList.contains('reading');
const still = () => document.hidden || root.classList.contains('covered');
let ticking = false, before = 0, touched = 0;
function tick(now) {
	if (still() || now - touched > REST * 1000) {
		ticking = false;
		return;
	}
	const dt = Math.min(Math.max(now - before, 0) / 1000, 0.1); // never backwards, and no leaps after a pause
	before = now;
	for (const step of reading() ? always : [...steps, ...always]) step(now, dt);
	// Not on every frame: fast screens would redraw far more often than anyone can see
	setTimeout(() => requestAnimationFrame(tick), 1000 / (reading() ? 10 : FPS) - 8);
}
function wake() {
	touched = performance.now();
	if (ticking || still()) return;
	ticking = true;
	before = touched;
	requestAnimationFrame(tick);
}
for (const type of ['pointermove', 'pointerdown', 'keydown', 'scroll', 'resize']) addEventListener(type, wake, { passive: true });
document.addEventListener('visibilitychange', wake);
onPage.push(wake);

/* ---------- The glow: two colors that drift about, each on its own side of the page ----------
   Each side has two balls that circle each other, now one and now two, so its shape keeps changing. They are drawn
   once, and from then on only moved. They are so soft and slow that ten moves a second look the same as moving them on
   every frame, and cost far less. */
later(() => {
	const PAUSE = 0.1; // seconds between two moves
	const SIZES = [0.86, 0.7]; // how big the two are, compared to the size below
	const lamp = document.createElement('div');
	lamp.className = 'lamp';
	lamp.setAttribute('aria-hidden', 'true');
	// From -1 to 1 and back, over and over, but hardly ever the same way: two waves of different lengths, in seconds
	const drift = (...lengths) => {
		const waves = lengths.map((length, i) => [i ? 0.38 : 0.62, Math.PI * 2 / length, between(0, Math.PI * 2)]);
		return (time) => waves.reduce((sum, [much, speed, start]) => sum + much * Math.sin(time * speed + start), 0);
	};
	const sides = [-1, 1].map((way) => ({
		way,
		balls: SIZES.map((share) => {
			const el = document.createElement('i');
			if (way > 0) el.className = 'second';
			lamp.append(el);
			return { el, share };
		}),
		across: drift(109, 74),
		down: drift(91, 56),
		apart: drift(39, 26),
		turned: between(0, Math.PI * 2),
	}));
	let time = 0, waited = 0, half, tall, size;

	const move = () => {
		const whole = (n) => Math.round(n * devicePixelRatio) / devicePixelRatio;
		for (const { way, balls, across, down, apart, turned } of sides) {
			const angle = way * time * Math.PI * 2 / 61 + turned;
			const gap = size * (0.34 + 0.2 * apart(time));
			balls.forEach(({ el, share }, i) => {
				const turn = i ? -gap : gap;
				// From as near to the middle as it can come with only its faint edge over it, to the edge of the window
				const near = Math.min(0.64 * size * share, half);
				const out = 0.5 + 0.34 * across(time) + turn * Math.cos(angle) / half;
				const x = half + way * (near + (half * 1.04 - near) * Math.min(Math.max(out, 0), 1));
				const y = tall * (0.5 + 0.36 * down(time)) + turn * Math.sin(angle);
				el.style.transform = `translate(${whole(x)}px,${whole(y)}px)`;
			});
		}
	};
	always.push((now, dt) => {
		time += dt;
		waited += dt;
		if (waited < PAUSE - 0.01) return;
		waited = 0;
		move();
	});
	// Also runs once at the start
	new ResizeObserver(() => {
		half = lamp.clientWidth / 2;
		tall = lamp.clientHeight;
		size = Math.min(Math.max(half * 0.66, 210), 660, Math.max(tall * 0.75, 300));
		for (const { el, share } of sides.flatMap(({ balls }) => balls)) {
			const radius = Math.round(size * share);
			el.style.width = el.style.height = `${radius * 2}px`;
			el.style.margin = `${-radius}px`;
		}
		move();
	}).observe(lamp);
	document.body.prepend(lamp);
});

/* ---------- Snakes that wander along the background grid, except where there is a post to read ---------- */
{
	const FAINT = 0.18;      // brightness at the head; lower is fainter
	const SPEED = [70, 130]; // pixels per second, slowest and fastest
	const LENGTH = [280, 620]; // pixels, shortest and longest
	const TURN = 0.2;        // chance of turning at each crossing
	const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
	const layer = document.createElement('div');
	layer.className = 'snakes';
	layer.setAttribute('aria-hidden', 'true');
	document.body.append(layer);
	const floats = [...document.querySelectorAll('.menu, .fonts fieldset')]; // what lies on top of the page
	const tips = [...document.querySelectorAll('.tip')];
	let blocks = []; // what hides the snakes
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
		const css = `left:${left}px;top:${top}px;width:${width}px;height:${height}px;background:color-mix(in srgb,var(--gleam) ${light * 100}%,transparent)`;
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
		for (const el of [...floats, ...tips.filter((tip) => getComputedStyle(tip).opacity > 0)]) {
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
	const sizes = new ResizeObserver(measure); // also runs once for everything new
	onPage.push(async () => {
		sizes.disconnect();
		blocks = [...document.querySelectorAll('.btn, .hero img, .desk, .flap, .boxed, .card, .keys button, .changes, .shots a, summary')];
		for (const el of [layer, document.body, ...blocks]) sizes.observe(el); // the layer is as big as the window
		await Promise.allSettled(blocks.flatMap((el) => el.getAnimations()).map((animation) => animation.finished));
		measure(); // again, now that they have come in and are in their places
	});
}

/* ---------- The snake running round the boxed paragraph ---------- */
function runAround(track) {
	const PACE = 65;    // pixels per second
	const LENGTH = 240; // spark to tip of tail, in pixels
	const SPARK = 20;   // size of the glow round the spark
	const pen = track.getContext('2d', DRAWN);
	const box = track.parentElement;
	// First color at the head, second at the tail, passing through the hues between
	const mix = (t, alpha) => {
		const { h1, k1, h2, k2 } = colors;
		const [l1, l2] = [colors.l1, colors.l2].map((l) => Math.min(l, most));
		const turn = ((h2 - h1 + 540) % 360) - 180; // the short way round the color wheel
		return `oklch(${l1 + (l2 - l1) * t} ${k1 + (k2 - k1) * t} ${h1 + turn * t} / ${alpha})`;
	};
	const hot = (alpha) => (most < 1 ? mix(0, alpha) : `rgba(255,255,255,${alpha})`); // white would not show on a light page
	const points = []; // every pixel the tail lies on, head first
	let shades, mixed; // the tail's colors, and the set of colors they were mixed from
	let w, h, r, edge, around, ratio, head = 0, seen = false;

	const measure = () => {
		if (!track.isConnected) return; // you are on another page
		ratio = devicePixelRatio;
		const dpr = Math.max(1, ratio);
		w = box.offsetWidth;
		h = box.offsetHeight;
		edge = (track.offsetWidth - w) / 2; // how far the canvas reaches past the box
		const [across, down] = [w, h].map((n) => Math.round((n + edge * 2) * dpr));
		const bend = Math.max(0.01, parseFloat(getComputedStyle(box).borderTopLeftRadius) - 0.5);
		if (track.width === across && track.height === down && bend === r) return;
		// This also wipes the canvas, so make sure it is drawn again
		track.width = across;
		track.height = down;
		wake();
		pen.setTransform(dpr, 0, 0, dpr, 0, 0);
		// Down the middle of the 1px border
		r = bend;
		around = 2 * (w - 1 + h - 1) - 8 * r + 2 * Math.PI * r;
	};

	reshaped.push(measure);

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
			pen.strokeStyle = hot(1 - 0.78 ** (8 - d / 4));
			line(d, 4);
		}
		const flicker = 0.85 + 0.1 * Math.sin(now / 90) + 0.05 * Math.sin(now / 37);
		const [x, y] = points[0];
		const glow = pen.createRadialGradient(x, y, 0, x, y, SPARK);
		glow.addColorStop(0, hot(0.95 * flicker));
		glow.addColorStop(0.09, hot(0.7 * flicker));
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

/* ---------- What you see comes in row by row, out of a blur, after a click in the menu ---------- */
// Not in Chromium: there a blur that changes its strength can stop the whole picture for up to a third of a second, again and
// again, so things just fade and slide in.
function comeIn() {
	const place = document.getElementById(location.hash.slice(1));
	if (place) place.scrollIntoView({ behavior: 'instant' });
	else scrollTo({ top: 0, behavior: 'instant' });
	const pieces = [...document.querySelectorAll('main h1:not(.unseen, .sheet *), .intro > p, .buttons, .hero, .boxed, main section > h2, .cards > .card, .posts li, .sheet, .blog .go, .keys, .mouse, .lead, .changes, footer')]
		.map((el) => ({ el, ...el.getBoundingClientRect().toJSON() }))
		.filter(({ width, top, bottom }) => width && bottom > 0 && top < innerHeight)
		.sort((a, b) => a.top - b.top);
	let row = -1, last = -Infinity;
	for (const { el, top } of pieces) {
		if (top - last > 12) {
			row++;
			last = top;
		}
		const how = { delay: Math.min(row, 4) * 39, fill: 'backwards' };
		el.animate({ opacity: [0, 1], ...(!chromium && { filter: ['blur(10px)', 'blur(0)'] }) }, { ...how, duration: 520, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
		if (el.tagName === 'FOOTER') continue; // below its place it would make the page longer
		// The same curve, but only its first 95%. The rest is one last pixel, which would come late, when all is sharp.
		el.animate({ transform: ['translateY(28px) scale(0.985)', 'none'] }, { ...how, duration: 243, easing: 'cubic-bezier(0.297, 0.665, 0.526, 0.91)' });
		// While something moves, Chrome rounds it to whole pixels in another way. This keeps it at that, or text and edges shift at the end.
		el.style.willChange = 'transform';
	}
}
menu.addEventListener('click', (e) => {
	const link = e.target.closest('a');
	if (!link?.hash || link.pathname !== location.pathname || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
	requestAnimationFrame(comeIn); // the browser is on its way to that part of the page
});

/* ---------- From page to page without loading one ----------
   The menu, the footer and the background stay. Only what is between them is fetched, and takes the place of what
   was there. That stays in memory, so going back to it takes no time at all. Every page is a real one as well:
   links, reloading and new tabs work as ever, and a browser without the Navigation API simply loads them. */
const isPage = ({ origin, pathname }) => origin === location.origin && /^\/(linux\/|blog\/([^/.]+\/)?)?$/.test(pathname);
const mainScript = (page) => page.querySelector('script[src*="main.js"]').getAttribute('src');
const canonical = document.querySelector('[rel="canonical"]');
let view = { main: document.querySelector('main'), skip: document.querySelector('.skip'), title: document.title }; // the page you are on
const views = new Map([[location.pathname, view]]); // the pages so far, by path
const files = new Map(); // what was fetched for them

function load(path) {
	if (!files.has(path)) {
		const file = fetch(path).then(async (answer) => {
			if (!answer.ok) throw new Error(answer.status);
			const page = new DOMParser().parseFromString(await answer.text(), 'text/html');
			// Cloudflare scrambles email addresses, and only puts them right on a page that loads normally
			if (page.querySelector('main :is([data-cfemail], [href*="/cdn-cgi/l/email-protection"])')) throw new Error('email');
			if (mainScript(page).split('?')[1] !== mainScript(document).split('?')[1]) throw new Error('the site has changed'); // since this tab was opened
			return page;
		});
		file.catch(() => files.delete(path)); // so the next try starts over
		files.set(path, file);
	}
	return files.get(path);
}
// The blog and the Linux page have styles and a script of their own. They are put in this page once, on the way there.
const extras = new Map();
function bringExtras(page) {
	const own = page.querySelectorAll('[data-for]');
	if (!own.length) return;
	const [styles, { src }] = own;
	const { for: name } = styles.dataset;
	if (!extras.has(name)) extras.set(name, document.querySelector(`[data-for="${name}"]`) ? Promise.resolve() : new Promise((done, failed) => {
		document.head.append(document.importNode(styles, true), Object.assign(document.createElement('script'), { src, onload: done, onerror: failed }));
	}));
	return extras.get(name);
}
async function make(path) {
	const page = await load(path);
	await bringExtras(page); // first, or the browser already fetches pictures that linux.js replaces
	const [main, skip] = ['main', '.skip'].map((part) => document.importNode(page.querySelector(part), true));
	const made = { main, skip, title: page.title };
	dress(main);
	if (main.querySelector('.list')) made.list = startList(made); // in blog.js
	if (main.matches('.linux')) startDesk(main); // in linux.js
	return made;
}
const listWith = (path) => [...views.values()].find(({ list }) => list?.knows(path)); // the list also shows its posts
const viewOf = (path) => listWith(path) ?? views.get(path);
function ready(path) {
	if (viewOf(path)) return viewOf(path);
	const making = make(path);
	views.set(path, making);
	making.then((made) => views.set(path, made), () => views.delete(path));
	return making;
}

// Once a page is there and all is quiet, the other pages in the menu are fetched too, so even the first tap is instant
if (window.navigation && !navigator.connection?.saveData) addEventListener('load', () => setTimeout(async () => {
	for (const { pathname } of menuLinks) try {
		if (!viewOf(pathname)) await bringExtras(await load(pathname));
	} catch {} // the click will find out
}, 1500));
// Everything is fetched again after you were elsewhere for a moment. Perhaps there is a new post by now.
document.addEventListener('visibilitychange', () => {
	if (!document.hidden) return;
	files.clear();
	for (const [path, kept] of views) if (kept !== view) views.delete(path);
});
// The rest from the moment you point at a link, but not for every one you pass
let soon;
for (const type of ['pointerover', 'pointerdown', 'focusin']) addEventListener(type, (e) => {
	clearTimeout(soon);
	const link = e.target.closest?.('a');
	if (!window.navigation || !link || !isPage(link)) return;
	const { pathname: path } = link;
	soon = setTimeout(async () => {
		try { await (listWith(path) && path !== '/blog/' ? load(path) : ready(path)); } catch {}
	}, type === 'pointerdown' ? 0 : 60);
}, { passive: true });

window.navigation?.addEventListener('navigate', (e) => {
	const to = new URL(e.destination.url);
	if (!e.canIntercept || e.navigationType === 'reload' || e.downloadRequest !== null || e.formData || !isPage(to)) return;
	navigation.updateCurrentEntry({ state: scrollY }); // for when you come back
	history.scrollRestoration = 'manual'; // Firefox would slowly scroll there by itself
	const back = e.navigationType === 'traverse'; // or forward
	if (e.hashChange && !back && viewOf(to.pathname) === view) return; // the browser goes to that part of this page
	const inList = view.list?.knows(to.pathname) && to.pathname !== location.pathname;
	e.intercept({
		scroll: 'manual',
		focusReset: inList ? 'manual' : 'after-transition',
		async handler() {
			canonical.href = new URL(to.pathname, canonical.href);
			if (inList) return void view.list.follow(); // a post unfolds or folds up
			try {
				const next = await ready(to.pathname);
				if (next.list && to.pathname !== '/blog/') await load(to.pathname); // one of its posts
				if (e.signal.aborted) return; // gone elsewhere in the meantime
				await swap(next);
				if (back) scrollTo({ top: e.destination.getState(), behavior: 'instant' }); // at once, where you were
				else comeIn();
				for (const job of onPage) job();
			} catch {
				if (!e.signal.aborted) location.reload(); // the address is right, so let the browser open it
			}
		},
	});
});
addEventListener('pagehide', () => { history.scrollRestoration = 'auto'; }); // for reloading, and coming back from another site
async function swap(next) {
	if (next !== view) {
		await view.list?.rest();
		view.title = document.title;
		view.main.replaceWith(next.main);
		view.skip.replaceWith(next.skip);
		view = next;
		document.title = view.title;
		root.classList.toggle('reading', !!view.main.querySelector('article'));
	}
	await view.list?.follow(true);
}

root.classList.toggle('reading', !!view.main.querySelector('article'));
for (const part of [menu, view.main, document.querySelector('body > footer')]) dress(part);
for (const job of onPage) job();

/* ---------- Open the connection to GitHub as soon as you point at a link to it ---------- */
addEventListener('pointerover', function warm(e) {
	if (!e.target.closest?.('a[href^="https://github.com"]')) return;
	document.head.append(Object.assign(document.createElement('link'), { rel: 'preconnect', href: 'https://github.com' }));
	removeEventListener('pointerover', warm);
}, { passive: true });

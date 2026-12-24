/* Only on the preview: ways for the page to come in after a click in the menu, to choose from.
   Put into the pages by try/add.py. */
(() => {
	const root = document.documentElement;
	const calm = matchMedia('(prefers-reduced-motion: reduce)');
	const get = (name, normal) => { try { return localStorage[name] ?? normal; } catch { return normal; } };
	const set = (name, value) => { try { localStorage[name] = value; } catch {} };
	const all = (what) => [...document.querySelectorAll(what)];
	const seen = (el) => { const { top, bottom, width } = el.getBoundingClientRect(); return width && bottom > 0 && top < innerHeight; };
	const pieces = () => all('main h1:not(.unseen), .intro > p, .buttons, .hero, .boxed, main section > h2, .cards > .card, .configs li, .posts li, .when, article > *, .go, footer').filter((el) => !el.matches('li .when, .boxed .go') && seen(el));
	const IN = { opacity: 1, filter: 'blur(0)', transform: 'none' };
	let running = [];

	function play({ x, y }) {
		const speed = +get('trySpeed', 1);
		for (const animation of running) animation.cancel();
		running = [];
		const run = (el, from, duration, delay = 0, easing = 'cubic-bezier(0.22, 0.7, 0.25, 1)') => running.push(el.animate([el.matches('footer') ? { ...from, transform: 'none' } : from /* moving it would make the page longer */, IN], { duration: duration * speed, delay: delay * speed, easing, fill: 'backwards' }));
		const whole = all('main, footer');
		const sheet = all('.sheet').filter(seen);
		const kind = get('tryKind', 'atom');
		if (kind === 'none') return;
		if (calm.matches) whole.forEach((el) => running.push(el.animate({ opacity: [0, 1] }, 200)));
		else if (kind === 'blur') whole.forEach((el) => run(el, { opacity: 0, filter: 'blur(12px)', transform: 'translateY(8px)' }, 500));
		else if (kind === 'focus') whole.forEach((el) => run(el, { opacity: 0.3, filter: 'blur(18px)', transform: 'scale(1.02)' }, 620, 0, 'cubic-bezier(0.3, 0.1, 0.2, 1)'));
		else if (kind === 'atom') {
			// Exactly as on atom-os.com/benchmarks: 0.8 s with this curve, each next row 60 ms later, five steps at most
			let row = -1, before = -99;
			sheet.forEach((el) => running.push(el.animate({ opacity: [0, 1] }, { duration: 250 * speed })));
			for (const [el, top] of pieces().map((el) => [el, el.getBoundingClientRect().top]).sort((a, b) => a[1] - b[1])) {
				if (top - before > 12) { row++; before = top; }
				run(el, { opacity: 0, filter: 'blur(10px)', transform: 'translateY(28px) scale(0.985)' }, 800, Math.min(row, 4) * 60, 'cubic-bezier(0.22, 1, 0.36, 1)');
			}
		} else if (kind === 'ripple') {
			sheet.forEach((el) => running.push(el.animate({ opacity: [0, 1] }, { duration: 250 * speed })));
			for (const el of pieces()) {
				const { left, right, top, bottom } = el.getBoundingClientRect();
				const far = Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom));
				run(el, { opacity: 0, filter: 'blur(10px)', transform: 'scale(0.965)' }, 460, Math.min(far * 0.42, 460));
			}
		}
	}

	/* ---------- A click in the menu ---------- */
	const jump = (hash) => { // without the smooth scrolling
		if (location.hash !== hash) history.pushState(null, '', hash);
		if (hash === '#top') scrollTo({ top: 0, behavior: 'instant' });
		else document.querySelector(hash).scrollIntoView({ behavior: 'instant' });
	};
	addEventListener('click', (e) => {
		const link = e.target.closest?.('.menu a');
		if (!link || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || link.origin !== location.origin) return;
		if (get('tryKind', 'atom') === 'none') return;
		const box = link.getBoundingClientRect();
		const at = e.detail ? { x: e.clientX, y: e.clientY } : { x: box.left + box.width / 2, y: box.top + box.height / 2 };
		if (link.hash && link.pathname === location.pathname) { // a part of this page
			e.preventDefault();
			jump(link.hash);
			play(at);
		} else try { sessionStorage.tryNote = JSON.stringify({ ...at, time: Date.now() }); } catch {}
	});
	function arrive() {
		try {
			const note = JSON.parse(sessionStorage.tryNote);
			sessionStorage.removeItem('tryNote');
			if (Date.now() - note.time > 5000) return;
			if (location.hash) {
				document.querySelector(location.hash)?.scrollIntoView({ behavior: 'instant' });
			}
			play(note);
		} catch {} // nobody clicked in the menu to get here
	}
	if (document.prerendering) document.addEventListener('prerenderingchange', arrive, { once: true });
	else arrive();

	/* ---------- The panel ---------- */
	const panel = document.createElement('form');
	panel.className = 'try';
	const pick = (name, normal, choices) => choices.map(([value, text]) => `<label><input type="radio" name="${name}" value="${value}"${get(name, normal) === value ? ' checked' : ''}><span>${text}</span></label>`).join('');
	panel.innerHTML = `<style>
.try { position: fixed; right: 14px; bottom: 14px; z-index: 20; width: 232px; padding: 12px; border: 1px solid var(--line); border-radius: 16px; background: var(--float); color: var(--soft); font-size: 0.86rem; line-height: 1.35; text-shadow: none; box-shadow: 0 16px 40px -10px var(--cast); }
.try b { display: block; margin: 0 0 6px 6px; color: var(--ink); font-weight: 600; }
.try div { display: grid; gap: 2px; }
.try div + div { grid-auto-flow: column; margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--line); }
.try label { position: relative; cursor: pointer; }
.try input { position: absolute; inset: 0; opacity: 0; margin: 0; cursor: pointer; }
.try label span { display: block; padding: 5px 8px; border-radius: 8px; }
.try div + div span { text-align: center; }
.try label:hover span { color: var(--ink); }
.try :checked + span { background: color-mix(in srgb, var(--mid) 26%, transparent); color: var(--ink); }
.try :focus-visible + span { outline: 2px solid var(--c1); }
.try button { width: 100%; margin-top: 8px; padding: 7px; border: 0; border-radius: 9px; background: var(--ink); color: var(--bg); font: inherit; font-weight: 600; cursor: pointer; }
.try p { margin: 8px 6px 0; }
@media (max-width: 760px) { .try { left: 8px; right: 8px; bottom: 8px; width: auto; } .try div:first-of-type { grid-template-columns: 1fr 1fr; } }
</style><b>After a click in the menu</b><div>${pick('tryKind', 'atom', [['atom', '1. Like Atom OS'], ['blur', '2. All at once, quicker'], ['ripple', '3. Ripple from your click'], ['focus', '4. Camera focus'], ['none', 'None, as it is live']])}</div><div>${pick('trySpeed', '1', [['0.65', 'Fast'], ['1', 'Normal'], ['1.6', 'Slow']])}</div><button>Play again</button>${calm.matches ? '<p>Your browser asks for less motion, so you only get a plain fade.</p>' : ''}`;
	const again = () => play({ x: innerWidth * 0.62, y: 44 });
	panel.addEventListener('change', ({ target }) => { set(target.name, target.value); again(); });
	panel.addEventListener('submit', (e) => { e.preventDefault(); again(); });
	document.body.append(panel);
})();

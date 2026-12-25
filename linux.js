/* The wallpaper you applied, like "nitrogen --restore". linux.mjs also puts this part in the page itself. */
function hang(picture, name) {
	for (const el of picture.children) for (const from of ['srcset', 'src']) {
		const next = el[from]?.replace(/walls\/\w+-/g, `walls/${name}-`);
		if (next && next !== el[from]) el[from] = next;
	}
}
function restore(desk) {
	let name;
	try { name = localStorage.wallpaper; } catch {}
	if (![...desk.querySelector('template').content.querySelectorAll('[data-wall]')].some((el) => el.dataset.wall === name)) return 'planet';
	hang(desk.querySelector('picture'), name);
	desk.style.setProperty('--wall', `url("/img/walls/${name}.webp")`);
	return name;
}

/* ---------- The desktop on the Linux page: a small dwm ----------
   Windows get their places from the same sums as in dwm.c, and keys and clicks do what config.h says they do.
   The names are from there too. Loaded by build.mjs on the page itself, and by main.js on the way to it. */
function startDesk(main) {
	const desk = main.querySelector('.desk');
	const part = (name) => desk.querySelector(`.${name}`);
	const [area, titles, symbol, clock, dmenu, jgmenu, split] = ['area', 'titles', 'symbol', 'clock', 'dmenu', 'jgmenu', 'split'].map(part);
	const tags = [...desk.querySelectorAll('.tags button')];
	const said = main.querySelector('.said');
	const narrow = matchMedia('(max-width: 600px)');
	const [TILE, MONOCLE, BSTACK] = [0, 1, 2];
	const NAMES = ['side by side', 'one at a time', 'main window on top'];
	const ALL = 2 ** tags.length - 1; // tags are bits, so that you can look at several at once
	const GAP = 8;
	const MOST = 24; // windows

	/* ---------- Windows ---------- */
	// Copies of how they all start out, to open them again
	const byName = (list) => [...list].map((el) => [el.dataset.name, el.cloneNode(true)]);
	const started = new Map(byName(area.querySelectorAll('.win')));
	const programs = new Map([...started, ...byName(area.querySelector('template').content.children)]);
	const ICONS = { viewnior: 'viewer', nitrogen: 'nitrogen' };
	const owners = new WeakMap(); // the window that a piece of the page belongs to
	let clients; // all windows, the big one of each tag first
	let recent;  // the same, the one you used last first
	let now;     // the tags you see
	let pertag;  // each tag has its own layout, gaps and so on

	function manage(el, on) {
		const tab = document.createElement('button');
		tab.type = 'button';
		tab.tabIndex = -1;
		tab.innerHTML = `<svg aria-hidden="true"><use href="#in-${ICONS[el.dataset.name] ?? 'terminal'}"/></svg><span></span>`;
		tab.lastChild.textContent = el.dataset.title;
		const client = { el, tab, name: el.dataset.name, title: el.dataset.title, on, floating: el.classList.contains('float'), hidden: false, full: false, plain: false, x: 0, y: 0 };
		owners.set(el, client);
		owners.set(tab, client);
		return client;
	}
	const seen = (c) => c.on & now;
	const showing = () => clients.filter((c) => seen(c) && !c.hidden);
	const tiled = () => showing().filter((c) => !c.floating);
	const selected = () => recent.find((c) => seen(c) && !c.hidden);
	const opened = (name) => clients.find((c) => c.name === name);
	const own = () => pertag[now === ALL ? 0 : 32 - Math.clz32(now & -now)];

	function focus(c) {
		if (!c) return;
		recent = [c, ...recent.filter((other) => other !== c)];
	}
	const next = (list, c, by) => list[(list.indexOf(c) + by + list.length) % list.length];
	function first(c) { // to the front of the row, into the big place
		clients = [c, ...clients.filter((other) => other !== c)];
	}

	/* ---------- Layouts ----------
	   Every size is a part of the screen and a number of pixels, like [0.5, -8], so CSS keeps it right at any size */
	// Number i of so many in a row, with gaps: where it starts and how long it is
	const share = (i, of, g) => [[i / of, g - (i * g) / of], [1 / of, -g / of - g]];
	const layouts = {
		[TILE](i, n, { nmaster, mfact, g }) {
			const masters = Math.min(n, nmaster);
			const f = n > masters ? masters && mfact : 1;
			if (i < masters) {
				const [top, height] = share(i, masters, g);
				return [[0, g], top, [f, f < 1 ? -g : -2 * g], height];
			}
			const [top, height] = share(i - masters, n - masters, g);
			return [[f, g], top, [1 - f, -2 * g], height];
		},
		[MONOCLE]: () => [[0, 0], [0, 0], [1, 0], [1, 0]],
		[BSTACK](i, n, { nmaster, mfact, g }) {
			const masters = Math.min(n, nmaster);
			const f = n > masters ? masters && mfact : 1;
			if (i < masters) {
				const [left, width] = share(i, masters, g);
				return [left, [0, g], width, [f, f < 1 ? -1.5 * g : -2 * g]];
			}
			const [left, width] = share(i - masters, n - masters, g);
			return masters ? [left, [f, g / 2], width, [1 - f, -1.5 * g]] : [left, [0, g], width, [1, -2 * g]];
		},
	};
	const SIDES = ['left', 'top', 'width', 'height'];
	const put = (c, box) => SIDES.forEach((side, i) => {
		if (box) c.el.style.setProperty(`--win-${side}`, `calc(${box[i][0] * 100}${i % 2 ? 'cqh' : 'cqw'} + ${box[i][1]}px)`);
		else c.el.style.removeProperty(`--win-${side}`); // the size it has in linux.css
	});
	const FULL = [[0, 0], [0, 0], [1, 0], [1, 0]];

	function arrange() {
		const p = own();
		const [here, row, sel] = [showing(), tiled(), selected()];
		const how = { ...p, g: p.gaps ? p.gap : 0 };
		row.forEach((c, i) => { c.box = layouts[p.layout](i, row.length, how); });
		desk.classList.toggle('single', p.layout === MONOCLE);
		desk.classList.toggle('bare', !p.bar || !!sel?.full);
		for (const c of clients) {
			c.el.hidden = !here.includes(c);
			for (const [name, on] of Object.entries({ on: c === sel, float: c.floating, full: c.full, plain: c.plain })) c.el.classList.toggle(name, on);
			c.el.style.translate = c.floating && !c.full ? `${c.x}px ${c.y}px` : '';
			put(c, c.full ? FULL : c.box);
		}
		// The handle between the main window and the others
		const shared = p.layout !== MONOCLE && p.nmaster && row.length > p.nmaster && !sel?.full;
		split.hidden = !shared;
		split.classList.toggle('flat', p.layout === BSTACK);
		const middle = `calc(${p.mfact * 100}${p.layout === BSTACK ? 'cqh' : `cqw + ${how.g / 2}px`} - 7px)`;
		desk.classList.toggle('picking', sel?.name === 'nitrogen');
		showPicked();
		split.style.cssText = p.layout === BSTACK ? `left:0;right:0;height:14px;top:${middle}` : `top:0;bottom:0;width:14px;left:${middle}`;
		drawbar(p, row, sel);
	}
	function drawbar(p, row, sel) {
		tags.forEach((el, i) => {
			const bit = 1 << i;
			el.classList.toggle('on', !!(now & bit));
			el.classList.toggle('taken', clients.some((c) => c.on & bit));
			el.classList.toggle('here', !!sel && !!(sel.on & bit));
			el.setAttribute('aria-pressed', !!(now & bit));
		});
		symbol.dataset.layout = p.layout;
		symbol.lastChild.textContent = p.layout === MONOCLE && row.length ? row.length : '';
		const all = clients.filter(seen);
		for (const c of all) {
			c.tab.classList.toggle('on', c === sel);
			c.tab.classList.toggle('away', c.hidden);
		}
		titles.replaceChildren(...all.map((c) => c.tab));
		said.textContent = sel?.name === 'nitrogen' ? `Nitrogen. ${shown}${shown === applied ? '' : ', not applied yet'}.` : sel ? `${sel.title}. ${all.length} window${all.length > 1 ? 's' : ''}, ${NAMES[p.layout]}.` : 'No windows here.';
	}

	/* ---------- What the keys do, by the names in config.h ---------- */
	function view(which) {
		now = which;
	}
	function tag(which) {
		const sel = selected();
		if (sel) sel.on = which;
	}
	function viewadjacent(by) {
		const at = 31 - Math.clz32(now & -now);
		view(1 << ((at + by + tags.length) % tags.length));
	}
	function setlayout(layout) {
		const p = own();
		if (layout === p.layout) return;
		[p.layout, p.last] = [layout, p.layout];
	}
	function focusstack(by) {
		const sel = selected();
		if (sel && !sel.full) focus(next(showing(), sel, by));
	}
	function rotatestack(by) {
		const row = tiled();
		if (!row.length) return;
		if (by > 0) return first(row.at(-1));
		clients = [...clients.filter((c) => c !== row[0]), row[0]];
	}
	function zoom() {
		const [sel, row] = [selected(), tiled()];
		const c = sel === row[0] ? row[1] : sel;
		if (!c || c.floating) return;
		first(c);
		focus(c);
	}
	function setgaps(by) {
		const p = own();
		p.gap = Math.max(p.gap + by, 0);
		p.gaps = true;
	}
	function setmfact(by) {
		const p = own();
		p.mfact = Math.min(Math.max(p.mfact + by, 0.05), 0.95);
	}
	function incnmaster(by) {
		const p = own();
		p.nmaster = Math.max(p.nmaster + by, 0);
	}
	function killclient(c) {
		if (!c) return;
		if (c.name === 'nitrogen' && shown !== applied) return c.el.classList.add('asking');
		clients = clients.filter((other) => other !== c);
		recent = recent.filter((other) => other !== c);
		c.el.remove();
	}
	const togglewin = (c) => {
		if (c === selected()) c.hidden = true;
		else {
			c.hidden = false;
			focus(c);
		}
	};
	// Every file is only open once, so asking for it again goes there. Terminals can be opened as often as you like.
	function spawn(name) {
		const open = name !== 'st' && opened(name);
		if (open) {
			open.hidden = false;
			if (!seen(open)) view(open.on);
			return focus(open);
		}
		if (clients.length >= MOST) return;
		const c = manage(programs.get(name).cloneNode(true), now);
		area.append(c.el);
		first(c);
		focus(c);
		c.el.animate({ opacity: [0, 1], scale: [0.96, 1] }, { duration: 170, easing: 'cubic-bezier(0.25, 0.8, 0.35, 1)' });
	}
	const jobs = {
		enter: () => spawn('st'),
		d: () => openDmenu(),
		n: () => spawn('nitrogen'),
		'S-n': () => {
			if (!lucky || lucky === shown) lucky = draw();
			preview(lucky).then(() => { fetchWall(lucky = draw()); }); // the next one is there before you ask
			if (selected()?.name === 'nitrogen') return;
			apply();
			peeking = true;
		},
		q: () => killclient(selected()),
		'S-x': () => { for (const c of showing()) if (c !== selected()) killclient(c); },
		b: () => { own().bar = !own().bar; },
		'S-b': () => { const sel = selected(); if (sel) sel.plain = !sel.plain; },
		j: () => focusstack(1),
		k: () => focusstack(-1),
		'S-j': () => rotatestack(1),
		'S-k': () => rotatestack(-1),
		i: () => incnmaster(1),
		'S-i': () => incnmaster(-1),
		h: () => setmfact(-0.025),
		';': () => setmfact(0.025),
		v: zoom,
		t: () => setlayout(TILE),
		m: () => setlayout(MONOCLE),
		u: () => setlayout(BSTACK),
		' ': () => setlayout(own().last),
		'S- ': () => {
			const sel = selected();
			if (!sel || sel.full) return;
			sel.floating = !sel.floating;
			sel.x = sel.y = 0;
		},
		f: () => { const sel = selected(); if (sel) sel.full = !sel.full; },
		'-': () => setgaps(-3),
		'=': () => setgaps(3),
		'S--': () => Object.assign(own(), { gap: GAP, gaps: true }),
		'S-=': () => { own().gaps = !own().gaps; },
		'S-h': () => viewadjacent(-1),
		'S-;': () => viewadjacent(1),
		y: () => { const sel = selected(); if (sel) sel.hidden = true; },
		s: () => { const c = recent.find((other) => seen(other) && other.hidden); if (c) togglewin(c); },
		'S-s': () => { for (const c of clients.filter(seen)) c.hidden = false; },
		0: () => view(ALL),
		'S-0': () => tag(ALL),
		apply: () => closeNitrogen(apply),
		yes: () => closeNitrogen(apply),
		no: () => closeNitrogen(() => preview(applied)),
		stay: () => opened('nitrogen')?.el.classList.remove('asking'),
		reboot: () => boot(),
		whole: () => stretch(!covering),
	};
	tags.forEach((el, i) => {
		jobs[i + 1] = () => view(1 << i);
		jobs[`S-${i + 1}`] = () => tag(1 << i);
	});

	/* ---------- Nitrogen: a click shows a wallpaper, Apply keeps it for the next time ---------- */
	const walls = [...programs.get('nitrogen').querySelectorAll('[data-wall]')].map((el) => el.dataset.wall);
	const papers = () => area.querySelectorAll(':scope > picture');
	let applied = restore(desk);
	let shown = applied; // or on its way
	let peeking = false; // the windows make way for a moment
	let back; // when they return
	let lucky; // the next random one
	let large = false; // they come in the size for the full view
	const draw = () => {
		const others = walls.filter((name) => name !== shown);
		return others[Math.floor(Math.random() * others.length)];
	};
	function fetchWall(name) {
		const picture = papers()[0].cloneNode(true);
		hang(picture, name);
		if (large) for (const el of picture.children) el.sizes = 'max(100vw, 181vh)';
		return [picture, Object.assign(new Image(), { src: `/img/walls/${name}.webp` })];
	}
	async function preview(name) {
		if (name === shown) return;
		const before = shown;
		shown = name;
		const [picture, tiny] = fetchWall(name);
		try {
			await Promise.all([picture.querySelector('img').decode(), tiny.decode()]);
		} catch { // no connection: it stays as it was
			if (shown !== name) return;
			shown = before;
			if (applied === name) apply();
			return arrange();
		}
		if (shown !== name) return; // you were quicker
		const there = lay(picture);
		desk.style.setProperty('--wall', `url("${tiny.src}")`);
		if (peeking) {
			peeking = false;
			desk.classList.add('peek');
			clearTimeout(back);
			back = setTimeout(() => desk.classList.remove('peek'), 900);
		}
		await there;
	}
	async function lay(picture) {
		[...papers()].at(-1).after(picture);
		await picture.animate({ opacity: [0, 1] }, { duration: 260, easing: 'ease-out' }).finished;
		while (picture.previousElementSibling) picture.previousElementSibling.remove();
	}
	// The full view needs a larger wallpaper. It is there before you click, as another picture on the way made it stutter.
	async function sharpen() {
		if (large) return;
		large = true;
		const name = shown;
		const [picture] = fetchWall(name);
		try {
			await picture.querySelector('img').decode();
		} catch { // no connection: maybe the next time
			large = false;
			return;
		}
		while (desk.matches('.sizing')) await new Promise((next) => requestAnimationFrame(next)); // you were quicker: once it is there
		if (shown === name) lay(picture);
	}
	desk.addEventListener('pointerenter', ({ pointerType }) => { if (pointerType !== 'touch') sharpen(); });
	desk.addEventListener('focusin', sharpen);
	function apply() {
		applied = shown;
		try { localStorage.wallpaper = applied; } catch {} // blocked: it lasts until you leave
	}
	function closeNitrogen(first) {
		first();
		killclient(opened('nitrogen'));
	}
	function showPicked() {
		const el = opened('nitrogen')?.el;
		if (!el) return;
		for (const one of el.querySelectorAll('[data-wall]')) one.setAttribute('aria-pressed', one.dataset.wall === shown);
		el.querySelector('.picked span').textContent = shown;
		if (shown === applied) el.classList.remove('asking');
	}
	area.addEventListener('click', ({ target }) => {
		const { wall } = target.closest('[data-wall]')?.dataset ?? {};
		if (wall && !dragged) act(() => preview(wall));
	});
	const pointed = new Set(); // on their way already, so that a click shows them at once
	area.addEventListener('pointerover', ({ target }) => {
		const { wall } = target.closest('[data-wall]')?.dataset ?? {};
		if (!wall || pointed.has(wall)) return;
		pointed.add(wall);
		fetchWall(wall);
	});
	// With the keyboard: arrows to go through them, Enter to apply
	function pickByKey(key) {
		const { el } = selected();
		if (key === 'Enter') return act(jobs[el.contains(document.activeElement) && document.activeElement.dataset.key || 'apply']);
		const all = [...el.querySelectorAll('[data-wall]')];
		const row = all.filter((one) => one.offsetTop === all[0].offsetTop).length;
		const to = walls.indexOf(shown) + { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -row, ArrowDown: row }[key];
		if (!all[to]) return;
		act(() => preview(walls[to]));
		all[to].scrollIntoView({ block: 'nearest' });
	}

	// In config.h, the line of the key you pressed becomes the one you are on
	async function mark(key) {
		const file = area.querySelector('[data-name="dwm"]');
		const line = file?.querySelector(`[data-key="${key}"]`) ?? file?.querySelector(`[data-key="${key.replace('S-', '')}"]`);
		if (!line) return;
		const lines = [...file.querySelectorAll('.line')];
		const at = lines.indexOf(line);
		const top = 136; // the number of the first one in the real file
		lines.forEach((el, i) => {
			el.classList.toggle('now', i === at);
			el.firstChild.textContent = i === at ? top + i : Math.abs(i - at);
		});
		await Promise.allSettled(file.getAnimations().map((animation) => animation.finished)); // until it has its new size
		const page = line.parentElement;
		if (line.offsetTop < page.scrollTop) page.scrollTop = line.offsetTop;
		else if (line.offsetTop + line.offsetHeight > page.scrollTop + page.clientHeight) page.scrollTop = line.offsetTop + line.offsetHeight - page.clientHeight;
	}
	// Everything you do goes through here
	function act(job, key) {
		desk.classList.add('run');
		closeJgmenu();
		job();
		arrange();
		if (key) {
			mark(key);
			press(key);
		}
	}
	// It goes down and lights up in the list next to the desktop as well
	function press(key) {
		frame.querySelector(`.flap [data-key="${key}"], .flap [data-lit~="${key}"]`)?.animate([
			{ background: 'var(--c2)', borderColor: 'var(--c2)', color: 'var(--on)', translate: '0 1.5px' },
			{ background: 'var(--c2)', borderColor: 'var(--c2)', color: 'var(--on)', translate: '0 0', offset: 0.3 },
			{},
		], { duration: 520, easing: 'ease-out' });
	}

	/* ---------- Keys, without having to hold Mod: browsers and Windows keep that one for themselves ---------- */
	const SAME = { _: '-', '+': '=', ':': ';' }; // what Shift makes of them
	desk.addEventListener('keydown', (e) => {
		if (e.ctrlKey || e.altKey || e.metaKey || e.target.closest('.dmenu, .jgmenu')) return;
		if (selected()?.name === 'nitrogen' && !e.shiftKey && /^(Enter|Arrow\w+)$/.test(e.key)) {
			e.preventDefault();
			return pickByKey(e.key);
		}
		const plain = e.code.startsWith('Digit') ? e.code.at(-1) : SAME[e.key] ?? e.key.toLowerCase();
		const key = `${e.shiftKey ? 'S-' : ''}${plain}`;
		if (!Object.hasOwn(jobs, key)) return;
		e.preventDefault();
		act(jobs[key], key);
	});
	main.addEventListener('click', (e) => {
		const el = e.target.closest('[data-key]');
		if (!el || dragged) return;
		const { key } = el.dataset;
		act(jobs[key], key);
		if (e.detail && key !== 'd') desk.focus({ preventScroll: true }); // from here on, the keys work as well
	});

	/* ---------- The mouse in the bar ---------- */
	const used = () => desk.contains(document.activeElement);
	const wheel = (el, job) => el.addEventListener('wheel', (e) => {
		if (!used() || !e.deltaY) return; // you are only scrolling the page
		e.preventDefault();
		if (e.timeStamp - turned < 90) return;
		turned = e.timeStamp;
		act(() => job(e.deltaY < 0 ? 1 : -1));
	}, { passive: false });
	let turned = 0;
	const tagsPart = part('tags');
	const mod = (e) => e.shiftKey || e.altKey || e.metaKey; // any of these stands in for Mod here
	tagsPart.addEventListener('click', (e) => {
		if (!tags.includes(e.target)) return;
		const key = `${mod(e) ? 'S-' : ''}${e.target.dataset.tag}`; // go there, or send the window there
		act(jobs[key], key);
	});
	tagsPart.addEventListener('contextmenu', (e) => {
		e.preventDefault();
		const bit = 1 << tags.indexOf(e.target);
		if (!tags.includes(e.target)) return;
		const sel = selected();
		if (mod(e)) act(() => { if (sel && sel.on !== bit) sel.on ^= bit; }); // the window is on that tag as well, or no longer
		else if (now !== bit) act(() => view(now ^ bit)); // the same for what you see
	});
	wheel(tagsPart, viewadjacent);
	const cyclelayout = (by) => act(() => setlayout((own().layout + by + 3) % 3));
	symbol.addEventListener('click', () => cyclelayout(1));
	symbol.addEventListener('contextmenu', (e) => { e.preventDefault(); cyclelayout(-1); });
	const tabOf = (e) => owners.get(e.target.closest('.titles button'));
	titles.addEventListener('click', (e) => tabOf(e) && act(() => togglewin(tabOf(e))));
	titles.addEventListener('mousedown', (e) => e.button === 1 && e.preventDefault()); // or Windows starts to scroll
	titles.addEventListener('auxclick', (e) => e.button === 1 && tabOf(e) && act(() => killclient(tabOf(e))));
	wheel(titles, focusstack);
	desk.addEventListener('click', (e) => {
		// The keys go to the desktop as a whole, not to the button you clicked last
		if (e.detail && !e.target.closest('.dmenu, .jgmenu, [data-key]')) desk.focus({ preventScroll: true });
	});

	/* ---------- The mouse in the windows: click to focus, drag to move, drag with the right button to resize ---------- */
	let dragged = false;
	const inside = (c, x, y) => {
		const [left, top, width, height] = c.box.map(([of, px], i) => of * (i % 2 ? area.clientHeight : area.clientWidth) + px);
		return x > left && x < left + width && y > top && y < top + height;
	};
	area.addEventListener('pointerdown', (e) => {
		dragged = false;
		const c = owners.get(e.target.closest('.win'));
		if (!c) return;
		if (c !== selected() && !e.target.closest('[data-key]')) act(() => focus(c)); // but a line of config.h is about the window you are in
		const right = e.button === 2;
		if (right && mod(e) && !split.hidden) return divide(e);
		if ((e.button && !right) || e.pointerType === 'touch' || c.full) return;
		const [startX, startY, wasX, wasY] = [e.clientX, e.clientY, c.x, c.y];
		const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = c.el;
		const held = new AbortController();
		const over = new AbortController();
		const stop = () => {
			held.abort();
			desk.classList.remove('dragging', 'pulling');
			setTimeout(() => over.abort(), 50); // on Windows the menu comes when you let go, wherever that is
		};
		if (right) addEventListener('contextmenu', (menu) => {
			menu.preventDefault();
			menu.stopPropagation();
		}, { capture: true, signal: over.signal });
		addEventListener('pointermove', ({ clientX: x, clientY: y }) => {
			if (!dragged) {
				if (Math.hypot(x - startX, y - startY) < 6) return;
				dragged = true;
				act(() => {
					focus(c);
					if (right) c.floating = true; // like in dwm, a tile you resize leaves its row
				});
				desk.classList.add(right ? 'pulling' : 'dragging');
			}
			if (right) {
				const [across, down] = [area.clientWidth, area.clientHeight];
				c.box = [[offsetLeft / across, 0], [offsetTop / down, 0], [Math.max(offsetWidth + x - startX, 120) / across, 0], [Math.max(offsetHeight + y - startY, 60) / down, 0]];
				return put(c, c.box);
			}
			if (c.floating) {
				[c.x, c.y] = [wasX + x - startX, wasY + y - startY];
				c.el.style.translate = `${c.x}px ${c.y}px`;
				return;
			}
			// Over another tile, it takes that place. The sums count, not where things are on their way.
			const { left, top } = area.getBoundingClientRect();
			const to = tiled().find((other) => inside(other, x - left, y - top));
			if (!to || to === c) return;
			const after = clients.indexOf(to) > clients.indexOf(c);
			clients = clients.filter((other) => other !== c);
			clients.splice(clients.indexOf(to) + after, 0, c);
			arrange();
		}, { signal: held.signal });
		for (const type of ['pointerup', 'pointercancel']) addEventListener(type, stop, { signal: held.signal });
	});
	area.addEventListener('contextmenu', (e) => e.target.closest('.win') && e.preventDefault()); // elsewhere it comes when you press
	// The middle button lets a window float, or puts it back in its row
	area.addEventListener('mousedown', (e) => e.button === 1 && e.preventDefault()); // or Windows starts to scroll
	area.addEventListener('auxclick', (e) => {
		const c = owners.get(e.target.closest('.win'));
		if (e.button !== 1 || !c) return;
		act(() => {
			focus(c);
			jobs['S- ']();
		});
		desk.focus({ preventScroll: true });
	});
	function divide(e) {
		desk.classList.add('run', 'sizing');
		split.setPointerCapture(e.pointerId);
	}
	split.addEventListener('pointerdown', (e) => !e.button && divide(e));
	split.addEventListener('pointermove', (e) => {
		if (!split.hasPointerCapture(e.pointerId)) return;
		const p = own();
		const box = area.getBoundingClientRect();
		p.mfact = p.layout === BSTACK ? (e.clientY - box.top) / box.height : (e.clientX - box.left - (p.gaps ? p.gap / 2 : 0)) / box.width;
		setmfact(0); // within its limits
		arrange();
	});
	split.addEventListener('lostpointercapture', () => desk.classList.remove('sizing'));

	/* ---------- dmenu: type a few letters, Enter runs it ---------- */
	const input = dmenu.querySelector('input');
	const found = dmenu.querySelector('.found');
	const pick = (el) => {
		found.querySelector('.on')?.classList.remove('on');
		el?.classList.add('on');
		if (el) found.scrollLeft = Math.max(el.offsetLeft + el.offsetWidth - found.clientWidth, 0);
	};
	function filter() {
		const letters = input.value.toLowerCase().replace(/\s/g, '');
		const fits = (name) => { // the letters in that order, with anything in between
			let at = -1;
			return [...letters].every((letter) => (at = name.indexOf(letter, at + 1)) >= 0);
		};
		const names = [...programs.keys()].filter(fits).sort((a, b) => b.startsWith(letters) - a.startsWith(letters) || a.localeCompare(b));
		found.replaceChildren(...names.map((name) => Object.assign(document.createElement('button'), { type: 'button', tabIndex: -1, textContent: name })));
		pick(found.firstChild);
	}
	function openDmenu() {
		own().bar = true;
		dmenu.hidden = false;
		input.value = '';
		filter();
		if (matchMedia('(hover: hover)').matches) input.focus({ preventScroll: true }); // on a phone the keyboard would cover it all
	}
	function closeDmenu() {
		if (dmenu.hidden) return;
		dmenu.hidden = true;
		if (used()) desk.focus({ preventScroll: true });
	}
	const run = (el) => {
		closeDmenu();
		if (el) act(() => spawn(el.textContent));
	};
	input.addEventListener('input', filter);
	input.addEventListener('keydown', (e) => {
		const on = found.querySelector('.on');
		if (e.key === 'Enter') run(on);
		else if (e.key === 'Escape') closeDmenu();
		else if (e.key === 'ArrowRight' && on?.nextSibling) pick(on.nextSibling);
		else if (e.key === 'ArrowLeft' && on?.previousSibling) pick(on.previousSibling);
		else return;
		e.preventDefault();
	});
	found.addEventListener('click', (e) => e.target.closest('button') && run(e.target));

	/* ---------- jgmenu: a right click on the wallpaper or on a title ---------- */
	const entries = [['Terminal', 'st'], ['Screenshot', 'viewnior'], ['Wallpaper', 'nitrogen'], [], ['dwm', 'dwm'], ['xmonad', 'xmonad'], ['Qtile', 'qtile'], ['awesome', 'awesome'], ['spectrwm', 'spectrwm'], ['Neovim', 'nvim'], [], ['Reboot', '']];
	jgmenu.append(...entries.map(([name]) => (name ? Object.assign(document.createElement('button'), { type: 'button', tabIndex: -1, textContent: name }) : document.createElement('hr'))));
	function openJgmenu(e) {
		e.preventDefault();
		closeDmenu();
		jgmenu.hidden = false;
		const box = area.getBoundingClientRect();
		jgmenu.style.left = `${Math.max(Math.min(e.clientX - box.left, box.width - jgmenu.offsetWidth - 4), 0)}px`;
		jgmenu.style.top = `${Math.max(Math.min(e.clientY - box.top, box.height - jgmenu.offsetHeight - 4), 0)}px`;
		jgmenu.firstChild.focus({ preventScroll: true });
	}
	function closeJgmenu() {
		if (jgmenu.hidden) return;
		const inIt = jgmenu.contains(document.activeElement);
		jgmenu.hidden = true;
		if (inIt) desk.focus({ preventScroll: true });
	}
	area.addEventListener('contextmenu', (e) => { if (!e.target.closest('.win, .jgmenu')) openJgmenu(e); });
	titles.addEventListener('contextmenu', openJgmenu);
	jgmenu.addEventListener('click', ({ target }) => {
		const [, name] = entries.find(([label]) => label && label === target.textContent) ?? [];
		if (name !== undefined) act(name ? () => spawn(name) : boot);
	});
	jgmenu.addEventListener('keydown', (e) => {
		const list = [...jgmenu.querySelectorAll('button')];
		const by = { ArrowDown: 1, j: 1, ArrowUp: -1, k: -1 }[e.key];
		if (by) next(list, document.activeElement, by).focus({ preventScroll: true });
		else if (e.key === 'Escape') closeJgmenu();
		else return;
		e.preventDefault();
	});
	jgmenu.addEventListener('pointerover', ({ target }) => target.matches('button') && target.focus({ preventScroll: true }));
	// A click somewhere else closes both
	main.addEventListener('pointerdown', (e) => {
		if (!dmenu.contains(e.target)) closeDmenu();
		if (!jgmenu.contains(e.target)) closeJgmenu();
	});

	/* ---------- The full view: the desktop gets the whole page ---------- */
	const frame = desk.parentElement; // keeps its place on the page
	const button = part('grow');
	for (const el of frame.querySelectorAll('.demo, .hint, .flap')) el.addEventListener('mousedown', (e) => e.preventDefault()); // the desktop keeps the keys
	frame.querySelector('.demo').addEventListener('click', () => desk.focus({ preventScroll: true }));
	let growing;  // the way there or back
	let covering; // ends everything that is only for the full view
	async function glide(from, to) {
		const step = ({ left, top, width, height }, borderRadius) => ({ left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px`, borderRadius });
		desk.classList.add('sizing'); // the windows keep up with it
		const mine = growing = desk.animate([step(from, covering ? '12px' : '0px'), step(to, covering ? '0px' : '12px')], { duration: 280, easing: 'cubic-bezier(0.3, 0.7, 0.2, 1)', fill: 'forwards' });
		await mine.finished;
		mine.cancel();
		desk.classList.remove('sizing');
	}
	const label = (text) => {
		button.title = text;
		button.setAttribute('aria-label', text);
	};
	// Back into the page, at once
	function settle() {
		uncover();
		growing?.cancel();
		if (desk.isConnected && desk.popover) desk.hidePopover();
		desk.removeAttribute('popover');
		desk.classList.remove('whole', 'sizing');
	}
	function uncover() {
		covering?.abort();
		covering = undefined;
		root.classList.remove('covered');
		label('Full view');
		wake(); // the background, in main.js
	}
	async function stretch(on) {
		if (on === !!covering) return;
		try {
			if (!on) {
				const box = desk.getBoundingClientRect();
				growing?.cancel();
				uncover(); // the page has its scrollbar again before you see it
				await glide(box, frame.getBoundingClientRect());
				settle();
				return;
			}
			covering = new AbortController();
			desk.classList.add('known'); // the arrow to its button has done its work
			const { signal } = covering;
			const box = desk.getBoundingClientRect();
			growing?.cancel();
			if (!desk.popover) desk.popover = 'manual';
			if (!desk.matches(':popover-open')) desk.showPopover();
			desk.focus({ preventScroll: true });
			label('Leave the full view');
			// The page behind it is out of reach
			for (let el = desk; el !== document.body; el = el.parentElement) for (const other of el.parentElement.children) {
				if (other === el || other.inert || other === said) continue;
				other.inert = true;
				signal.addEventListener('abort', () => { other.inert = false; });
			}
			addEventListener('keydown', (e) => {
				if (e.key !== 'Escape' || e.defaultPrevented) return;
				e.preventDefault();
				stretch(false);
			}, { signal });
			window.navigation?.addEventListener('navigate', settle, { signal }); // Back leads to another page
			if (window.CloseWatcher) { // Android: swiping back only leaves the full view
				const watcher = new CloseWatcher();
				watcher.onclose = () => stretch(false);
				signal.addEventListener('abort', () => watcher.destroy());
			}
			desk.classList.add('whole');
			await glide(box, { left: 0, top: 0, width: innerWidth, height: innerHeight });
			if (signal.aborted) return;
			root.classList.add('covered'); // only now that you do not see the page move
			frame.classList.add('out', 'used'); // nor the lists, if you came here straight away
		} catch { /* you changed your mind on the way */ }
	}
	if (!desk.showPopover) for (const el of main.querySelectorAll('[data-key="whole"]')) el.remove(); // older browsers

	/* ---------- The clock in the bar: the real time ---------- */
	let ticks;
	function tell() {
		clearTimeout(ticks);
		const time = new Date();
		const day = time.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: '2-digit' });
		clock.textContent = `${day} ${time.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }).replace(/\s/, '')}`;
		ticks = setTimeout(tell, 60000 - (Date.now() % 60000));
	}
	new IntersectionObserver((entries) => { // only while you can see it. This also runs once at the start.
		if (entries.at(-1).isIntersecting) tell();
		else clearTimeout(ticks);
	}).observe(desk);

	/* ---------- Start: what is in the page opens on tags 1 to 4 ---------- */
	function boot() {
		if (clients) {
			for (const { el } of clients) el.remove();
			area.append(...[...started.values()].map((el) => el.cloneNode(true)));
			preview(applied);
		}
		clients = [...area.querySelectorAll('.win')].map((el) => manage(el, 1 << (el.dataset.tag - 1)));
		recent = [...clients];
		now = 1;
		pertag = Array.from({ length: tags.length + 1 }, (_, i) => ({ layout: i === 2 || narrow.matches ? BSTACK : TILE, last: MONOCLE, mfact: 0.5, nmaster: 1, gap: GAP, gaps: true, bar: true }));
	}
	desk.addEventListener('animationend', (e) => { if (e.target === clients[0]?.el) desk.classList.add('run'); }); // the last one has opened
	boot();
	arrange();
}
if (view.main.matches('.linux')) startDesk(view.main); // this page itself, if it is that one
// The lists on both sides are out from when you click the desktop until you click or go somewhere else
for (const type of ['pointerdown', 'focusin']) {
	addEventListener(type, ({ target }) => {
		const hero = target.closest?.('.linux .hero');
		if (hero) {
			if (!target.closest('.grow') && !hero.querySelector('.desk[popover]')) hero.classList.add('out', 'used'); // the full view does that itself
		} else if (!target.closest?.('.keys')) document.querySelector('.hero.out')?.classList.remove('out'); // those work it, too
	});
}

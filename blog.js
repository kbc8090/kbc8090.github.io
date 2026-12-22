/* The blog without page loads. A click on a post in the list fetches it, unfolds its box to the full
   width and puts the post's own address in the address bar. Every post is a normal page as well, so
   links to it, reloading and opening it in a new tab all work. Loaded after main.js. */
const list = document.querySelector('.list');
const home = location.pathname;
// Escape closes a post, unless the font box is open: then it is for that. It listens before the box does.
const onEscape = (close) => addEventListener('keydown', (e) => {
	if (e.key !== 'Escape' || fonts.open || (list && location.pathname === home)) return;
	e.preventDefault(); // or the browser takes it as "stop loading"
	if (!e.repeat) close();
}, true);

if (!list) {
	// The page of a post. After reloading one that was unfolded from the list, "back" only changes the address.
	history.scrollRestoration = 'auto';
	addEventListener('popstate', () => { if (location.pathname !== home) location.reload(); });
	onEscape(() => document.querySelector('.close').click());
} else {
	const OPEN = 340, CLOSE = 260; // milliseconds
	const EASE = 'cubic-bezier(0.2, 0, 0, 1)';
	const main = list.parentElement;
	const cards = [...list.querySelectorAll('.card')];
	const name = document.title;
	let opened = null; // the card of the post you are reading
	let reader;        // the element it is in
	let scrolled = 0;  // where the list was
	let golfers = [];  // how to stop the 3D golfers in the post, if it has any

	/* ---------- Fetching: one post at a time, from the moment you point at it ---------- */
	const pages = new Map();
	function load({ href }) {
		if (!pages.has(href)) {
			const page = fetch(href).then(async (answer) => {
				if (!answer.ok) throw new Error(answer.status);
				const post = new DOMParser().parseFromString(await answer.text(), 'text/html');
				// Cloudflare scrambles email addresses, and only puts them right on a page that loads normally
				if (post.querySelector('main :is([data-cfemail], [href*="/cdn-cgi/l/email-protection"])')) throw new Error('email');
				// A post with the 3D golfer needs its script as well
				const script = post.querySelector('script[src^="/golf/"]');
				if (script) post.golfer = (await import(script.src)).viewer;
				return post;
			});
			page.catch(() => pages.delete(href)); // so the next try starts over
			pages.set(href, page);
		}
		return pages.get(href);
	}
	for (const card of cards) {
		let soon;
		card.addEventListener('pointerenter', () => { soon = setTimeout(load, 60, card); }); // not for every box you pass
		card.addEventListener('pointerleave', () => clearTimeout(soon));
		card.addEventListener('pointerdown', () => load(card));
	}

	/* ---------- The address says what should be open. Everything follows from it. ---------- */
	const plain = (e) => !(e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey);
	document.addEventListener('click', (e) => {
		const link = e.target.closest('a');
		if (!link || !plain(e) || link.origin !== location.origin || link.hash) return;
		// A post in the list, or a link back to the list while reading
		if (!cards.includes(link) && !(link.pathname === home && location.pathname !== home)) return;
		e.preventDefault();
		if (link.pathname !== location.pathname) go(link.href);
	});
	onEscape(() => go(home));
	function go(address) {
		history.scrollRestoration = 'manual'; // the list and the post each have their own place
		history.pushState(null, '', address);
		follow();
	}
	addEventListener('popstate', () => follow());

	let turn = Promise.resolve();
	let moving; // the animation of the box
	function follow() {
		moving?.finish(); // in a hurry: do not wait for the last one
		turn = turn.then(async () => {
			const card = cards.find(({ pathname }) => pathname === location.pathname) ?? null;
			if (card === opened) return;
			if (opened) await fold();
			if (card) await unfold(card);
		}).catch(() => location.reload()); // whatever went wrong, the address is right, so let the browser open it
	}

	/* ---------- The animation ---------- */
	const hide = (el, on) => { el.style.visibility = on ? 'hidden' : ''; };
	const fade = (el, on, options) => el.animate({ opacity: on ? [0, 1] : [1, 0] }, { duration: 130, fill: 'both', ...options });
	const whole = (from, to) => to + Math.round(from - to); // moves `from` so it is a whole number of pixels away
	// Where the text of a title is within its box: its left, its middle, its width, and the top of the title itself
	function textIn(el, box) {
		const range = document.createRange();
		range.selectNodeContents(el);
		const text = range.getBoundingClientRect();
		return { left: text.left - box.left, middle: text.top + text.height / 2 - box.top, width: text.width, top: el.getBoundingClientRect().top - box.top };
	}
	const oneLine = (el) => el.getBoundingClientRect().height < parseFloat(getComputedStyle(el).lineHeight) * 1.5;

	// Moves the sheet between the box in the list and its place as a post, both measured in the window.
	// `above` is how much of the post is out of sight above it.
	async function move(sheet, card, small, big, above, opening) {
		const title = sheet.querySelector('h1');
		const rest = [...sheet.children].filter((el) => el !== title);
		const inCard = textIn(card.querySelector('h2'), small);
		const inSheet = textIn(title, sheet.getBoundingClientRect());
		const slides = oneLine(card.querySelector('h2')) && oneLine(title) && !above;

		// The text of the box in the list lies on top, and gives way to the post
		const cover = document.createElement('div');
		cover.className = `posts cover${card.matches(':hover') ? ' lit' : ''}`;
		cover.inert = true;
		cover.append(card.cloneNode(true));
		hide(cover.firstChild, false); // the one in the list is hidden by now
		const cardTitle = cover.querySelector('h2');
		if (slides) hide(opening ? cardTitle : title, true);
		cover.querySelector('.when').style.marginTop = getComputedStyle(card.querySelector('.when')).marginTop; // or it would keep to the bottom of the box as that grows
		cover.style.setProperty('--width', `${card.querySelector('p').offsetWidth}px`);
		sheet.style.setProperty('--width', `${sheet.querySelector('article').offsetWidth}px`); // so no line breaks differently on the way
		title.style.marginTop = `${-above}px`;
		sheet.append(cover);
		sheet.classList.add('moving');

		const area = main.getBoundingClientRect();
		const place = ({ left, top, width, height }) => ({ left: `${left - area.left}px`, top: `${top - area.top}px`, width: `${width}px`, height: `${height}px` });
		const way = (from, to) => (opening ? [from, to] : [to, from]);
		const timing = { duration: opening ? OPEN : CLOSE, easing: EASE, fill: 'both' };
		const part = (start, length) => ({ delay: start * timing.duration, duration: length * timing.duration });
		const { borderColor, boxShadow } = getComputedStyle(sheet);
		moving = sheet.animate(way(
			{ ...place(small), borderColor: getComputedStyle(card).borderColor, boxShadow: '0 30px 80px #0000', '--glow': 0 },
			{ ...place(big), borderColor, boxShadow, '--glow': 1 },
		), timing);
		if (slides) {
			// The title that stays in the end does the moving, so that it arrives exactly as it stays.
			// The font is wider at small sizes, so a scaled one never quite matches the other.
			const [from, to] = opening ? [inCard, inSheet] : [inSheet, inCard];
			const size = from.width / to.width;
			const x = from.left - to.left;
			const y = from.middle - to.top - size * (to.middle - to.top);
			(opening ? title : cardTitle).animate({ transform: [`translate(${x}px, ${y}px) scale(${size})`, 'none'] }, timing);
		} else fade(title, opening, opening ? part(0.2, 0.55) : part(0, 0.47));
		for (const el of rest) fade(el, opening, opening ? part(0.2, 0.55) : part(0, 0.35));
		if (opening) fade(cover, false, part(0, 0.36));
		else for (const el of cover.firstChild.children) if (!slides || el !== cardTitle) fade(el, true, part(0.32, 0.59));
		await moving.finished;
		moving = null;
	}

	async function unfold(card) {
		const page = await load(card);
		if (location.pathname !== card.pathname) return; // gone back in the meantime
		const from = card.getBoundingClientRect();
		const before = list.getBoundingClientRect();
		scrolled = scrollY;
		opened = card;
		document.title = page.title;
		reader = document.createElement('div');
		reader.append(...document.importNode(page.querySelector('main'), true).children);
		flood(reader.querySelector('.close'));
		main.append(reader);
		root.classList.add('reading');
		let arrived;
		if (page.golfer) {
			if (!document.querySelector('style[data-golf]')) document.head.append(document.importNode(page.querySelector('style[data-golf]'), true));
			const after = new Promise((done) => { arrived = done; }); // so its start does not hold up the animation
			golfers = [...reader.querySelectorAll('.golf')].map((box) => page.golfer(box, after));
		}

		if (!calm.matches) {
			// The list stays where it was while it fades
			list.classList.add('leaving');
			hide(card, true);
			scrollTo({ top: 0, behavior: 'instant' });
			const area = main.getBoundingClientRect();
			Object.assign(list.style, { left: `${before.left - area.left}px`, top: `${before.top - area.top}px`, width: `${before.width}px` });
			fade(list, false);
			const sheet = reader.querySelector('.sheet');
			const { left, top, width, height } = sheet.getBoundingClientRect();
			reader.style.height = `${reader.getBoundingClientRect().height}px`; // the page has its full length right away
			// A whole number of pixels to go, or the text would shift by part of one at the end
			const start = { left: whole(from.left, left), top: whole(from.top, top), width: from.width, height: from.height };
			// Growing further than you can see would only look rushed
			await move(sheet, card, start, { left, top, width, height: Math.min(height, Math.max(innerHeight - top, 0) + 40) }, 0, true);
			tidy(sheet);
			for (const animation of list.getAnimations()) animation.cancel();
			list.classList.remove('leaving');
			list.removeAttribute('style');
			hide(card, false);
			reader.removeAttribute('style');
			fade(reader.querySelector('.go'), true);
		}
		list.hidden = true;
		scrollTo({ top: 0, behavior: 'instant' });
		const title = reader.querySelector('h1');
		title.tabIndex = -1; // so the keyboard and screen readers go on from here
		title.focus({ preventScroll: true });
		arrived?.();
	}

	async function fold() {
		const card = opened;
		const sheet = reader.querySelector('.sheet');
		const { left, top, width, bottom } = sheet.getBoundingClientRect();
		const inside = reader.contains(document.activeElement);
		opened = null;
		document.title = name;
		list.hidden = false;
		reader.style.height = 0; // the list decides how long the page is again
		scrollTo({ top: scrolled, behavior: 'instant' });
		if (!calm.matches) {
			hide(card, true);
			fade(list, true, { duration: CLOSE * 0.77 });
			// A whole number of pixels to go again, but this time the box in the list is what has to match
			const to = card.getBoundingClientRect();
			// From the part of the post you can see. No further down, or a scrollbar could show up.
			const from = top < -40 ? -40 : top;
			await move(sheet, card, to, { left: whole(left, to.left), top: whole(from, to.top), width, height: Math.max(Math.min(bottom, innerHeight) - from, 0) }, from - top, false);
			for (const animation of list.getAnimations()) animation.cancel();
			hide(card, false);
		}
		reader.remove();
		for (const stop of golfers.splice(0)) stop?.();
		root.classList.remove('reading');
		history.scrollRestoration = 'auto';
		if (inside) card.focus({ preventScroll: true });
	}

	function tidy(sheet) {
		sheet.querySelector('.cover').remove();
		sheet.classList.remove('moving');
		sheet.removeAttribute('style');
		sheet.querySelector('h1').removeAttribute('style');
		for (const el of [sheet, ...sheet.children]) for (const animation of el.getAnimations()) animation.cancel();
	}
}

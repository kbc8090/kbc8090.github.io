/* The blog without page loads. A click on a post in the list fetches it, unfolds its box to the full
   width and puts the post's own address in the address bar. Every post is a normal page as well, so
   links to it, reloading and opening it in a new tab all work. Loaded after main.js. */
const list = document.querySelector('.list');
const home = location.pathname;

if (!list) {
	// The page of a post. After reloading one that was unfolded from the list, "back" only changes the address.
	history.scrollRestoration = 'auto';
	addEventListener('popstate', () => { if (location.pathname !== home) location.reload(); });
} else {
	const OPEN = 340, CLOSE = 260; // milliseconds
	const EASE = 'cubic-bezier(0.2, 0, 0, 1)';
	const main = list.parentElement;
	const cards = [...list.querySelectorAll('.card')];
	const name = document.title;
	let opened = null; // the card of the post you are reading
	let reader;        // the element it is in
	let scrolled = 0;  // where the list was

	/* ---------- Fetching: one post at a time, from the moment you point at it ---------- */
	const pages = new Map();
	function load({ href }) {
		if (!pages.has(href)) {
			const page = fetch(href).then(async (answer) => {
				if (!answer.ok) throw new Error(answer.status);
				const post = new DOMParser().parseFromString(await answer.text(), 'text/html');
				// Cloudflare scrambles email addresses, and only puts them right on a page that loads normally
				if (post.querySelector('main :is([data-cfemail], [href*="/cdn-cgi/l/email-protection"])')) throw new Error('email');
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
		if (link.pathname === location.pathname) return;
		history.scrollRestoration = 'manual'; // the list and the post each have their own place
		history.pushState(null, '', link.href);
		follow();
	});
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
		});
	}

	/* ---------- The animation ---------- */
	const hide = (el, on) => { el.style.visibility = on ? 'hidden' : ''; };
	const fade = (el, on, options) => el.animate({ opacity: on ? [0, 1] : [1, 0] }, { duration: 130, fill: 'both', ...options });
	const oneLine = (el) => el.getBoundingClientRect().height < parseFloat(getComputedStyle(el).lineHeight) * 1.5;

	// Moves the sheet between the box in the list and its place as a post, both measured in the window.
	// `above` is how much of the post is out of sight above it.
	async function move(sheet, card, small, big, above, opening) {
		const title = sheet.querySelector('h1');
		const rest = [...sheet.children].filter((el) => el !== title);
		const [was, will] = [card.querySelector('h2'), title].map((el) => el.getBoundingClientRect());
		const box = sheet.getBoundingClientRect();
		const slides = oneLine(card.querySelector('h2')) && oneLine(title) && !above;

		// The text of the box in the list lies on top, and gives way to the post
		const cover = document.createElement('div');
		cover.className = `posts cover${card.matches(':hover') ? ' lit' : ''}`;
		cover.inert = true;
		cover.append(card.cloneNode(true));
		hide(cover.firstChild, false); // the one in the list is hidden by now
		if (slides) hide(cover.querySelector('h2'), true);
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
			const size = parseFloat(getComputedStyle(card.querySelector('h2')).fontSize) / parseFloat(getComputedStyle(title).fontSize);
			const x = (was.left - small.left) - (will.left - box.left);
			const y = (was.top - small.top) - (will.top - box.top);
			title.animate({ transform: way(`translate(${x}px, ${y}px) scale(${size})`, 'none') }, timing);
		} else fade(title, opening, opening ? part(0.2, 0.55) : part(0, 0.47));
		for (const el of rest) fade(el, opening, opening ? part(0.2, 0.55) : part(0, 0.35));
		fade(cover, !opening, opening ? part(0, 0.36) : part(0.32, 0.59));
		await moving.finished;
		moving = null;
	}

	async function unfold(card) {
		let page;
		try {
			page = await load(card);
		} catch {
			location.reload(); // the address is already that of the post, so let the browser try
			return;
		}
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
			const start = { left: left + Math.round(from.left - left), top: top + Math.round(from.top - top), width: from.width, height: from.height };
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
			// From the part of the post you can see. No further down, or a scrollbar could show up.
			const from = top < -40 ? -40 : top;
			await move(sheet, card, card.getBoundingClientRect(), { left, top: from, width, height: Math.max(Math.min(bottom, innerHeight) - from, 0) }, from - top, false);
			for (const animation of list.getAnimations()) animation.cancel();
			hide(card, false);
		}
		reader.remove();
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

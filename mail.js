/* The mail box: a small window that opens from the button at the bottom of every page, and
   functions/send.js sends what is in it. main.js loads this file when that button comes in sight. */
const TO = ['zerix', 'zerix.net'].join('@');
const style = document.createElement('style');
style.textContent = `
.letter { position: fixed; inset: auto; min-width: 0; margin: 0; padding: 0; overflow: visible; border: 0; background: none; color: var(--ink); font-size: 0.9375rem; line-height: 1.5; }
/* The same glass as the menu's, but thicker, as there is more to read on it */
.letter::before { content: ""; position: absolute; inset: -32px; clip-path: inset(32px round 18px); background: color-mix(in srgb, var(--panel) var(--thick, 62%), transparent); -webkit-backdrop-filter: blur(16px) saturate(1.8); backdrop-filter: blur(16px) saturate(1.8); pointer-events: none; }
[data-mode="light"] .letter { --thick: 74%; }
.letter::after { content: ""; position: absolute; inset: 0; border-radius: 18px; box-shadow: inset 0 0 0 1px var(--rim), 0 0 0 1px color-mix(in srgb, var(--cast) 28%, transparent), 0 24px 60px -8px color-mix(in srgb, var(--cast) 70%, transparent); pointer-events: none; }
.letter .sheet-of { position: relative; z-index: 1; display: flex; flex-direction: column; height: 100%; }
.letter .top { display: flex; flex: none; align-items: center; justify-content: space-between; height: 46px; padding: 0 9px 0 18px; font-weight: 600; touch-action: none; -webkit-user-select: none; user-select: none; }
.letter .shut { display: grid; place-items: center; width: 30px; height: 30px; padding: 0; border: 0; border-radius: 9px; background: none; color: var(--soft); }
.letter .shut::after { content: none; }
.letter .shut svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; }
.letter .line { position: relative; display: flex; flex: none; align-items: center; gap: 12px; height: 40px; padding: 0 18px; border-top: 1px solid var(--line); cursor: inherit; }
.letter .line span { flex: none; width: 58px; color: var(--soft); }
/* The line under what you are filling in takes on the two colors */
.letter .line::after { content: ""; position: absolute; right: 0; bottom: -1px; left: 0; z-index: 1; height: 1px; background: linear-gradient(90deg, var(--c1), var(--c2)); transform: scaleX(0); transform-origin: 0 50%; transition: transform 0.3s cubic-bezier(0.2, 0.7, 0.3, 1); pointer-events: none; }
.letter .line:focus-within::after { transform: none; }
.letter :is(input, textarea) { min-width: 0; margin: 0; padding: 0; border: 0; outline: 0; border-radius: 0; background: none; color: inherit; font: inherit; text-shadow: inherit; caret-color: var(--c1); cursor: var(--beam) 16 16, text; }
.letter input { flex: 1; align-self: stretch; }
.letter ::placeholder { color: color-mix(in srgb, var(--soft) 72%, transparent); opacity: 1; }
.letter :autofill { box-shadow: inset 0 0 0 99px var(--panel); -webkit-text-fill-color: var(--ink); }
.letter textarea { flex: 1; min-height: 0; padding: 14px 18px; border-top: 1px solid var(--line); resize: none; scrollbar-width: thin; scrollbar-color: var(--bar) transparent; }
.letter [name="website"] { position: absolute; left: -9999px; }
.letter .word { flex: none; margin: 0; padding: 0 18px 10px; color: var(--soft); }
.letter .word:empty { display: none; }
.letter .foot { display: flex; flex: none; align-items: center; justify-content: space-between; gap: 14px; padding: 0 34px 16px 18px; }
.letter .send { min-width: 92px; padding: 8px 20px; border: 0; border-radius: 10px; background: none; font: inherit; font-weight: 600; }
.letter .foot a { color: var(--soft); }
.letter .foot a:hover { color: var(--ink); }
.letter .grip { position: absolute; right: 0; bottom: 0; width: 30px; height: 30px; padding: 0; border: 0; border-radius: 0 0 18px 0; background: none; color: var(--soft); cursor: nwse-resize; touch-action: none; }
.letter .grip:active { cursor: nwse-resize; }
.letter .grip:hover { color: var(--c1); }
.letter .grip svg { position: absolute; right: 7px; bottom: 7px; width: 12px; height: 12px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; }
.letter :is(.shut, .grip):focus-visible { outline: 2px solid var(--c1); outline-offset: -2px; }
.letter.moving { cursor: grabbing; }
.plane { position: fixed; inset: 0 auto auto 0; width: 30px; height: 30px; margin: 0; padding: 0; overflow: visible; border: 0; background: none; pointer-events: none; }
.plane svg { display: block; width: 100%; height: 100%; }
@media (max-width: 600px) {
	.letter { width: auto !important; height: min(440px, 100dvh - 24px) !important; inset: 12px 12px auto !important; font-size: 1rem; }
	.letter .grip { display: none; }
	.letter .foot { padding-right: 18px; }
}
@media (prefers-reduced-transparency: reduce) { .letter::before { background: var(--panel); -webkit-backdrop-filter: none; backdrop-filter: none; } }
`;
document.head.append(style);

const letter = document.createElement('form');
letter.className = 'letter';
letter.popover = 'manual';
letter.noValidate = true;
letter.setAttribute('role', 'dialog');
letter.setAttribute('aria-label', 'New message');
letter.innerHTML = `<div class="sheet-of">
<div class="top">New message<button type="button" class="shut flood" style="--i:9" aria-label="Close"><svg viewBox="0 0 14 14" aria-hidden="true"><path d="m2 2 10 10M12 2 2 12"/></svg></button></div>
<div class="line"><span>To</span>${TO}</div>
<label class="line"><span>From</span><input name="from" maxlength="150" autocomplete="email" autocapitalize="off" spellcheck="false" placeholder="Your name or email"></label>
<label class="line"><span>Subject</span><input name="subject" maxlength="150" autocomplete="off"></label>
<textarea name="text" maxlength="10000" aria-label="Message" placeholder="Your message"></textarea>
<input name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
<p class="word" role="status"></p>
<div class="foot"><button class="send solid">Send</button><a href="mailto:${TO}">Use my email app</a></div>
<button type="button" class="grip" aria-label="Bigger or smaller"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M11 1 1 11M11 6l-5 5"/></svg></button>
</div>`;
document.body.append(letter);
const { from, subject, text, website } = letter.elements;
const [word, sendButton, ownApp, grip] = ['.word', '.send', '.foot a', '.grip'].map((part) => letter.querySelector(part));
const EDGE = 12; // it keeps this far from the edge of the window
const SMALLEST = [320, 330];
const START = { width: 625, height: 480 };
let place = { left: 0, top: 0, ...START };
let small; // what it was before it was made big
let folding; // the way out
const button = document.querySelector('.write');

flood(letter.querySelector('.shut'));

function put(next) {
	const width = Math.min(Math.max(next.width, SMALLEST[0]), innerWidth - EDGE * 2);
	const height = Math.min(Math.max(next.height, SMALLEST[1]), innerHeight - EDGE * 2);
	place = {
		width, height,
		left: Math.min(Math.max(next.left, EDGE), innerWidth - EDGE - width),
		top: Math.min(Math.max(next.top, EDGE), innerHeight - EDGE - height), // no room below, so it grows upwards
	};
	for (const [side, size] of Object.entries(place)) letter.style[side] = `${Math.round(size)}px`;
}
// Its glass, its outline and what is on it move one by one: moving it as a whole would switch the blur off meanwhile
const move = (glass, outline, rest, how) => [letter.animate(glass, { ...how, pseudoElement: '::before' }), letter.animate(outline, { ...how, pseudoElement: '::after' }), letter.firstElementChild.animate(rest, how)];
const folded = (edge) => `inset(${edge + letter.offsetHeight * 0.7}px ${edge + letter.offsetWidth * 0.55}px ${edge}px ${edge}px round 18px)`;
const open = (edge) => `inset(${edge}px round 18px)`;

export const toggleLetter = () => (letter.classList.contains('open') ? closeLetter() : openLetter());
function openLetter() {
	folding?.forEach((one) => one.cancel());
	folding = null;
	if (!letter.matches(':popover-open')) {
		const link = button.getBoundingClientRect();
		letter.showPopover();
		put({ ...place, left: link.left, top: link.top - 10 - place.height });
		const seen = [0, 1];
		move({ opacity: seen, clipPath: [folded(32), open(32)] }, { opacity: [0, 0, 1] }, { opacity: seen, clipPath: [folded(0), open(0)] }, { duration: 230, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' });
	}
	button.setAttribute('aria-expanded', true);
	letter.classList.add('open'); // blog.js looks at it when you press Escape
	(from.value ? text : from).focus({ preventScroll: true });
}
// What was written stays in it until it is sent or the tab is closed
function closeLetter() {
	if (!letter.matches(':popover-open') || folding) return;
	const gone = [1, 0];
	folding = move({ opacity: gone, clipPath: [open(32), folded(32)] }, { opacity: [1, 0, 0] }, { opacity: gone, clipPath: [open(0), folded(0)] }, { duration: 170, easing: 'cubic-bezier(0.5, 0, 0.8, 0.5)', fill: 'forwards' });
	letter.classList.remove('open');
	button.setAttribute('aria-expanded', false);
	folding[0].onfinish = () => {
		const inside = letter.contains(document.activeElement);
		letter.hidePopover();
		folding.forEach((one) => one.cancel());
		folding = null;
		if (inside) button.focus({ preventScroll: true, focusVisible: false });
	};
}
letter.querySelector('.shut').addEventListener('click', closeLetter);
addEventListener('keydown', (e) => {
	if (!letter.classList.contains('open')) return;
	if (e.key === 'Escape') {
		e.preventDefault();
		e.stopImmediatePropagation();
		closeLetter();
	}
	if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && letter.contains(e.target)) letter.requestSubmit();
}, true);
addEventListener('resize', () => letter.matches(':popover-open') && put(place));

/* Moving it by its top */
const hold = (el, start) => el.addEventListener('pointerdown', (e) => {
	if (e.button || e.target.closest('.shut')) return;
	e.preventDefault(); // so that what you were filling in keeps the caret
	el.setPointerCapture(e.pointerId);
	const held = new AbortController();
	const { moved, done } = start(e);
	el.addEventListener('pointermove', moved, { signal: held.signal });
	for (const type of ['pointerup', 'pointercancel']) el.addEventListener(type, () => { held.abort(); done?.(); }, { signal: held.signal });
});
hold(letter.querySelector('.top'), ({ clientX, clientY }) => {
	const { left, top } = place;
	letter.classList.add('moving');
	return {
		moved: (e) => put({ ...place, left: left + e.clientX - clientX, top: top + e.clientY - clientY }),
		done: () => letter.classList.remove('moving'),
	};
});
/* Pulling at its corner makes it bigger or smaller. At the bottom of the window it goes on growing, upwards. A click makes it big, and small again. */
let pulled = false;
hold(grip, ({ clientX, clientY }) => {
	const { left, top, width, height } = place;
	let x = clientX, y = clientY, more = 0, frame, last;
	pulled = false;
	const size = () => put({ left, top, width: Math.min(width + x - clientX, innerWidth - EDGE - left), height: height + y - clientY + more });
	const grow = (now) => {
		if (last && top + height + y - clientY >= innerHeight - EDGE && place.top > EDGE) { more += (now - last) * 0.6; size(); }
		last = now;
		frame = requestAnimationFrame(grow);
	};
	return {
		moved: (e) => {
			[x, y] = [e.clientX, e.clientY];
			if (!pulled && Math.hypot(x - clientX, y - clientY) < 4) return;
			if (!pulled) frame = requestAnimationFrame(grow);
			pulled = true;
			small = null;
			size();
		},
		done: () => cancelAnimationFrame(frame),
	};
});
grip.addEventListener('click', () => {
	if (pulled) return pulled = false;
	const was = { ...place };
	const big = { width: Math.max(was.width, 800), height: Math.max(was.height, Math.min(720, innerHeight - 120)) };
	const next = small ?? (big.width > was.width || big.height > was.height ? big : START); // pulled that big already: back to how it opens
	small = next === big ? was : null;
	put({ ...next, left: was.left, top: was.top + was.height - next.height });
	const sizes = (box) => Object.fromEntries(Object.entries(box).map(([side, size]) => [side, `${Math.round(size)}px`]));
	letter.animate([sizes(was), sizes(place)], { duration: 260, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' });
});

/* Sending it */
letter.addEventListener('input', () => {
	word.textContent = '';
	const parts = [subject.value && `subject=${encodeURIComponent(subject.value)}`, text.value && `body=${encodeURIComponent(text.value.slice(0, 1500))}`].filter(Boolean);
	ownApp.href = `mailto:${TO}${parts.length ? '?' : ''}${parts.join('&')}`;
});
from.addEventListener('change', () => { if (from.value.trim() && !/\S@\S+\.\S/.test(from.value)) word.textContent = 'Add your email if you want an answer.'; });
const SAYS = { often: 'That is a lot of messages. Try again in an hour, or use your email app.', long: 'That is too long to send from here. Your email app can do it.' };
let sending = false;
letter.addEventListener('submit', async (e) => {
	e.preventDefault();
	if (sending) return;
	const missing = !from.value.trim() ? [from, 'Fill in your name or email first.'] : !text.value.trim() ? [text, 'Write a message first.'] : null;
	if (missing) {
		word.textContent = missing[1];
		return missing[0].focus();
	}
	sending = true;
	sendButton.textContent = 'Sending';
	word.textContent = '';
	let error;
	try {
		const reply = await fetch('/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ from: from.value, subject: subject.value, text: text.value, website: website.value }), signal: AbortSignal.timeout(20_000) });
		const said = await reply.json();
		if (!said.sent) error = said.error;
	} catch { error = 'failed'; }
	sending = false;
	sendButton.textContent = 'Send';
	if (error) {
		word.textContent = SAYS[error] ?? 'It could not be sent from here. Your email app can do it: what you wrote comes along.';
		return;
	}
	word.textContent = 'Sent. Thank you!';
	fly();
	setTimeout(() => {
		closeLetter();
		subject.value = text.value = word.textContent = '';
		letter.dispatchEvent(new Event('input'));
	}, 1100);
});
/* A paper plane in the two colors takes off from the button, up and out of the window */
function fly() {
	const box = sendButton.getBoundingClientRect();
	const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
	const far = Math.min(innerWidth - x + 60, 1100);
	const path = `path("M${x} ${y} C${x + far * 0.3} ${y + 46} ${x + far * 0.52} ${y - y * 0.2} ${x + far * 0.5} ${y * 0.55} S${x + far * 0.7} ${y * 0.1} ${x + far} -60")`;
	for (const [i, opacity] of [1, 0.35, 0.16].entries()) {
		const plane = document.createElement('div');
		plane.className = 'plane';
		plane.popover = 'manual'; // on top of the box
		plane.setAttribute('aria-hidden', 'true');
		plane.innerHTML = '<svg viewBox="0 0 30 30"><path fill="var(--c1)" d="M29 15 3 4l5 11Z"/><path fill="var(--c2)" d="M29 15 3 26l5-11Z"/></svg>';
		plane.style.offsetPath = path;
		plane.style.opacity = 0;
		document.body.append(plane);
		plane.showPopover();
		plane.animate({ offsetDistance: ['0%', '100%'], opacity: [opacity, opacity] }, { duration: 1150, delay: i * 38, easing: 'cubic-bezier(0.45, 0.05, 0.75, 0.6)' }).onfinish = () => plane.remove();
	}
}

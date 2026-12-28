/* A right-click on an empty part of the page opens our own menu. Links, pictures, text and the copy of the desktop keep
   the menu they had, and so does everything with Shift held. main.js loads this file when all is quiet, if there is a
   mouse. The menu is only made the first time it opens, styles and all. */
const CONTEXT = `
.context { position: fixed; inset: auto; width: 232px; margin: 0; padding: 0; overflow: visible; border: 0; background: none; color: var(--text); font-size: 0.9375rem; font-weight: 500; line-height: 20px; -webkit-user-select: none; user-select: none; }
.context:focus { outline: none; }
/* The glass reaches past the menu and is cut back to size, or its blur would be weak along the edges */
.context::before { content: ""; position: absolute; inset: -32px; clip-path: inset(32px round 14px); background: color-mix(in srgb, var(--float) var(--thick, 74%), transparent); -webkit-backdrop-filter: blur(16px) saturate(1.7); backdrop-filter: blur(16px) saturate(1.7); pointer-events: none; }
[data-mode="light"] .context { --thick: 84%; }
.context::after { content: ""; position: absolute; inset: 0; border-radius: 14px; box-shadow: inset 0 0 0 1px var(--rim), 0 0 0 1px color-mix(in srgb, var(--cast) 30%, transparent), 0 16px 40px -6px color-mix(in srgb, var(--cast) 65%, transparent); pointer-events: none; }
.context .rows { position: relative; z-index: 1; padding: 6px; }
.context.leaving { pointer-events: none; }
.context button { border: 0; background: none; color: inherit; font: inherit; text-shadow: inherit; }
.context .row { display: flex; align-items: center; gap: 11px; width: 100%; height: 34px; padding: 0 11px; border-radius: 9px; text-align: left; }
.context .row[hidden] { display: none; }
.context .row::before { transition-duration: 0.24s; }
.context .flood { transition: color 0.12s 0.02s, text-shadow 0.12s 0.02s, box-shadow 0.2s; }
.context .flood::after { content: none; }
.context .flood:is(:hover, :focus-visible) { outline: none; box-shadow: 0 0 16px -4px color-mix(in srgb, var(--fill) 60%, transparent); }
.context svg { flex: none; width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
.context .two { isolation: isolate; stroke: none; }
.context .two circle { fill: var(--c1); }
.context .two circle + circle { fill: var(--c2); mix-blend-mode: screen; }
[data-mode="light"] .context .two circle + circle { mix-blend-mode: multiply; }
.context .flood:is(:hover, :focus-visible) .two circle { fill: var(--on); mix-blend-mode: normal; }
.context .flood:is(:hover, :focus-visible) .two circle + circle { fill: color-mix(in srgb, var(--on) 45%, transparent); }
.context .tone { position: relative; display: grid; grid-template-columns: repeat(3, 1fr); height: 32px; margin: 4px 0; border-radius: 9px; background: #868ea024; }
.context .tone::before { content: ""; position: absolute; inset: 0 auto 0 0; width: calc(100% / 3); border-radius: 9px; background: #868ea070; transform: translateX(calc(var(--at) * 100%)); transition: transform 0.2s cubic-bezier(0.3, 0.9, 0.3, 1); }
.context .tone button { position: relative; display: grid; place-items: center; padding: 0; border-radius: 9px; color: var(--soft); transition: color 0.15s; }
.context .tone button:is(:hover, [aria-checked="true"]) { color: var(--ink); }
.context .face { display: grid; grid-template-columns: 34px 1fr 34px; align-items: center; margin: 4px 0; border-radius: 9px; background: #868ea024; text-align: center; }
.context .face span { overflow: hidden; font-family: var(--font), system-ui, sans-serif; white-space: nowrap; }
.context .face button { display: grid; place-items: center; height: 32px; padding: 0; border-radius: 9px; }
.context :is(.tone, .face) button:focus-visible { outline: 2px solid var(--c1); outline-offset: -2px; }
.context hr { height: 1px; margin: 6px 11px; border: 0; background: var(--line); }
.context p { white-space: nowrap; margin: 6px 0 3px; color: var(--soft); font-size: 0.8125rem; font-weight: 400; text-align: center; }
/* While the page melts from one brightness into the other, the lit block just moves on, like the one in the menu */
.switching .context .tone { view-transition-name: tone; }
.switching .context .tone::before { transition: transform 0.2s cubic-bezier(0.3, 0.9, 0.3, 1) !important; }
::view-transition-old(tone) { display: none; }
::view-transition-new(tone) { animation: none; }
@media (prefers-reduced-transparency: reduce) { .context::before { background: var(--float); -webkit-backdrop-filter: none; backdrop-filter: none; } }
`;
let context, leaving, hadFocus; // the menu, its way out, and what had the focus
// Its glass, its outline and what is in it move one by one. Moving the menu as a whole would switch the blur off meanwhile.
const move = (glass, outline, rows, how) => [context.animate(glass, { ...how, pseudoElement: '::before' }), context.animate(outline, { ...how, pseudoElement: '::after' }), context.firstElementChild.animate(rows, how)];
function makeContext() {
	const icon = (path) => `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${path}"/></svg>`;
	const row = (name, picture, text, shade) => `<button type="button" role="menuitem" class="row flood" style="--i:${shade}" data-do="${name}">${picture}<span>${text}</span></button>`;
	const tones = modeChoices.map((choice) => `<button type="button" role="menuitemradio" data-tone="${choice.value}" aria-label="${choice.getAttribute('aria-label')}">${choice.parentElement.querySelector('svg').outerHTML}</button>`).join('');
	const style = document.createElement('style');
	style.textContent = CONTEXT;
	document.head.append(style);
	context = document.createElement('div');
	context.className = 'context';
	context.popover = 'manual';
	context.tabIndex = -1;
	context.setAttribute('role', 'menu');
	context.setAttribute('aria-label', 'This page');
	context.innerHTML = `<div class="rows">${row('colors', '<svg class="two" viewBox="0 0 28 20" aria-hidden="true"><circle cx="9.5" cy="10" r="8.5"/><circle cx="18.5" cy="10" r="8.5"/></svg>', 'Random colors', 0)}
<div class="tone" role="group" aria-label="Brightness">${tones}</div>
<div class="face" role="group" aria-label="Font"><button type="button" role="menuitem" data-step="-1" aria-label="Previous font">${icon('m12 5-5 5 5 5')}</button><span aria-live="polite"></span><button type="button" role="menuitem" data-step="1" aria-label="Next font">${icon('m8 5 5 5-5 5')}</button></div>
<hr>
${row('back', icon('M16 10H4.5m5-5-5 5 5 5'), 'Go back', 4)}
${row('top', icon('M10 16V4.5m-5 5 5-5 5 5'), 'Go to the top', 7)}
${row('copy', icon('M8.6 11.4a3 3 0 0 0 4.3 0l2.8-2.8a3 3 0 0 0-4.3-4.3l-1 1M11.4 8.6a3 3 0 0 0-4.3 0l-2.8 2.8a3 3 0 0 0 4.3 4.3l1-1'), 'Copy link', 10)}
<p>Hold Shift for the browser's menu</p></div>`;
	document.body.append(context);
	context.querySelectorAll('.flood').forEach(flood);

	context.addEventListener('click', async ({ target }) => {
		const { do: job, tone, step } = target.closest('button')?.dataset ?? {};
		if (tone) {
			const choice = modeChoices.find(({ value }) => value === tone);
			if (choice.checked) return;
			context.querySelector('.tone').style.setProperty('--at', modeChoices.indexOf(choice)); // right away, like slideTo
			choice.click();
			showChoices();
		}
		if (step) {
			const now = fontChoices.findIndex((choice) => choice.value === context.querySelector('.face span').dataset.font);
			const next = fontChoices.at((now + +step) % fontChoices.length);
			next.click();
			showChoices(next);
		}
		if (job === 'colors') document.querySelector('.colors').click();
		if (job === 'back') history.back();
		if (job === 'top') scrollTo({ top: 0 });
		if (job === 'back' || job === 'top') closeContext();
		if (job === 'copy') {
			const text = target.closest('button').querySelector('span');
			try {
				await navigator.clipboard.writeText(location.href);
				text.textContent = 'Copied';
			} catch { text.textContent = 'Could not copy it'; }
			setTimeout(closeContext, 700);
		}
	});
	// Only one row is lit: the one you point at, or the one the arrow keys went to
	context.addEventListener('pointerover', ({ target }) => (target.closest('button') ?? context).focus({ preventScroll: true, focusVisible: false }));
	context.addEventListener('contextmenu', (e) => e.preventDefault());
}
function showChoices(font = fontChoices.find((choice) => choice.checked)) {
	const face = context.querySelector('.face span');
	face.textContent = font.parentElement.textContent;
	face.dataset.font = font.value;
	for (const button of context.querySelectorAll('[data-tone]')) button.setAttribute('aria-checked', modeChoices.some((choice) => choice.checked && choice.value === button.dataset.tone));
}
function openContext({ clientX: x, clientY: y }) {
	if (!context) makeContext();
	leaving?.forEach((one) => one.cancel());
	leaving = null;
	context.classList.remove('leaving');
	context.querySelector('.tone').style.setProperty('--at', modeChoices.findIndex((choice) => choice.checked));
	showChoices();
	context.querySelector('[data-do="copy"] span').textContent = 'Copy link';
	context.querySelector('[data-do="back"]').hidden = !window.navigation?.canGoBack;
	context.querySelector('[data-do="top"]').hidden = scrollY < 200;
	if (!context.contains(document.activeElement)) hadFocus = document.activeElement;
	if (!context.matches(':popover-open')) context.showPopover();
	const { offsetWidth: wide, offsetHeight: high } = context;
	const left = x + wide + 8 > root.clientWidth; // no room on the right of the pointer, so it opens to the left
	const up = y + high + 8 > innerHeight;
	context.style.left = `${Math.max(8, left ? x - wide : x)}px`;
	context.style.top = `${Math.max(8, up ? y - high : y)}px`;
	context.focus({ preventScroll: true, focusVisible: false });
	// It unfolds from the pointer. Only its outline moves, so the text stays sharp and in place.
	const from = (edge) => `inset(${edge + (up ? high * 0.6 : 0)}px ${edge + (left ? 0 : wide * 0.45)}px ${edge + (up ? 0 : high * 0.6)}px ${edge + (left ? wide * 0.45 : 0)}px round 14px)`;
	const fade = { opacity: [0, 1] };
	move({ ...fade, clipPath: [from(32), 'inset(32px round 14px)'] }, { opacity: [0, 0, 1] }, { ...fade, clipPath: [from(0), 'inset(0px round 14px)'] }, { duration: 170, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' });
}
function closeContext() {
	if (!context?.matches(':popover-open') || leaving) return;
	context.classList.add('leaving');
	const fade = { opacity: [1, 0] };
	leaving = move(fade, fade, fade, { duration: 110, fill: 'forwards' });
	leaving[0].onfinish = () => {
		const inside = context.contains(document.activeElement);
		context.hidePopover();
		leaving.forEach((one) => one.cancel());
		leaving = null;
		if (inside) hadFocus?.focus({ preventScroll: true });
	};
}
const isOpen = () => context?.matches(':popover-open') && !leaving;
// Whether there is text right there, not just the empty rest of its line
function onText({ target, clientX: x, clientY: y }) {
	const range = document.createRange();
	return [...target.childNodes].some((node) => {
		if (node.nodeType !== Node.TEXT_NODE || !node.data.trim()) return false;
		range.selectNodeContents(node);
		return [...range.getClientRects()].some((line) => x > line.left - 4 && x < line.right + 4 && y > line.top - 4 && y < line.bottom + 4);
	});
}
addEventListener('contextmenu', (e) => {
	if (e.defaultPrevented || e.shiftKey || e.button !== 2 || e.pointerType === 'touch') return;
	if (e.target.closest('a, button, summary, input, label, img, video, .linux .hero') || onText(e)) return;
	e.preventDefault();
	openContext(e);
});
addEventListener('pointerdown', (e) => { if (isOpen() && !context.contains(e.target)) closeContext(); }, true);
for (const type of ['wheel', 'resize', 'blur', 'pagehide']) addEventListener(type, (e) => { if (e.target === window || type === 'wheel') closeContext(); }, { passive: true });
window.navigation?.addEventListener('navigate', closeContext);
// Before the blog hears of it, where Escape closes the post
addEventListener('keydown', (e) => {
	if (!isOpen()) return;
	const buttons = [...context.querySelectorAll('button:not([hidden])')];
	const here = document.activeElement;
	const lines = [...context.firstElementChild.children].filter((line) => !line.hidden && line.matches('.row, .tone, .face'));
	const line = lines.findIndex((one) => one.contains(here));
	const inLine = (one) => one.querySelector('[aria-checked="true"]') ?? (one.matches('button') ? one : one.querySelector('button:last-of-type'));
	const light = (button) => button.focus({ focusVisible: true });
	const next = {
		Escape: closeContext,
		Tab: closeContext,
		ArrowDown: () => light(inLine(lines[(line + 1) % lines.length])),
		ArrowUp: () => light(inLine(lines.at(Math.max(line, 0) - 1))),
		Home: () => light(buttons[0]),
		End: () => light(buttons.at(-1)),
		ArrowRight: () => lines[line]?.contains(buttons[buttons.indexOf(here) + 1]) && light(buttons[buttons.indexOf(here) + 1]),
		ArrowLeft: () => lines[line]?.contains(buttons[buttons.indexOf(here) - 1]) && light(buttons[buttons.indexOf(here) - 1]),
	}[e.key];
	if (!next) return;
	e.preventDefault();
	e.stopImmediatePropagation();
	next();
}, true);

// Only for the preview: ways a link could answer when you point at it and click it.
{
	const add = (parent, kind, tag = 'i') => {
		const el = document.createElement(tag);
		el.className = kind;
		el.setAttribute('aria-hidden', 'true');
		parent.append(el);
		return el;
	};
	// Its colors run across the whole drawing. Measured by the line itself they would vanish on a flat one.
	let drawings = 0;
	const drawing = (parent, inside) => {
		const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
		const id = `beam${drawings++}`;
		svg.setAttribute('aria-hidden', 'true');
		svg.innerHTML = `<linearGradient id="${id}" gradientUnits="userSpaceOnUse"><stop style="stop-color:var(--c1)"/><stop offset=".5" style="stop-color:var(--mid)"/><stop offset="1" style="stop-color:var(--c2)"/></linearGradient>${inside}`;
		svg.style.setProperty('--beam-lines', `url(#${id})`);
		svg.size = (w, h) => {
			svg.setAttribute('width', w);
			svg.setAttribute('height', h);
			svg.firstChild.setAttribute('x2', w);
		};
		parent.append(svg);
		return svg;
	};
	const between = (a, b) => a + Math.random() * (b - a);
	const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
	const hidden = (left, right) => `inset(-20px ${right}px -20px ${left}px)`;

	const ways = {
		now: () => ({}),

		// One pill for all links in a row. It slides over to the next one, its front faster than its back.
		glide(link) {
			const row = link.parentElement;
			const pill = row.querySelector('.pill') ?? add(row, 'pill');
			const over = () => [link.offsetLeft - 11, link.offsetLeft + link.offsetWidth + 11];
			const put = (l, r) => { pill.style.setProperty('--l', `${l}px`); pill.style.setProperty('--r', `${r}px`); };
			return {
				enter(x) {
					const [l, r] = over();
					clearTimeout(row.gone);
					if (!row.classList.contains('lit')) { // nothing to slide over from: it opens where you come in
						pill.style.transition = 'none';
						put(link.offsetLeft + x - 14, link.offsetLeft + x + 14);
						pill.offsetWidth;
						pill.style.transition = '';
						pill.dataset.to = '';
					} else pill.dataset.to = l > parseFloat(pill.style.getPropertyValue('--l')) ? 'right' : 'left';
					row.classList.add('lit');
					put(l, r);
				},
				leave() { row.gone = setTimeout(() => row.classList.remove('lit'), 90); },
				click: () => pill.animate({ '--press': ['60%', '0%'] }, { duration: 420, easing: 'ease-out' }),
			};
		},

		// A marker is drawn over the words, from the side you come in. The letters change exactly at its edge.
		marker(link) {
			const ink = add(link, 'ink', 'span');
			ink.textContent = link.dataset.text;
			let late;
			const draw = (a, b, duration) => { late = ink.animate({ '--a': a, '--b': b }, { duration, fill: 'forwards', easing: 'cubic-bezier(0.35, 0, 0.2, 1)' }); };
			return {
				enter: (x, w) => (x < w / 2 ? draw(['0%', '0%'], ['0%', '100%'], 260) : draw(['100%', '0%'], ['100%', '100%'], 260)),
				leave: (x, w) => (x < w / 2 ? draw(['0%', '0%'], ['100%', '0%'], 200) : draw(['0%', '100%'], ['100%', '100%'], 200)),
				click: () => ink.animate({ '--shine': ['-30%', '130%'] }, { duration: 380, easing: 'ease-out' }),
			};
		},

		// Each letter rolls over to its colored side, starting where you come in
		roll(link) {
			const row = letters(link, (el, char) => { el.textContent = ''; el.append(Object.assign(document.createElement('u'), { textContent: char })); el.firstChild.dataset.char = char; });
			let gone, turned = false;
			const turn = (x, from, to) => {
				let last = 0;
				for (const { el, middle } of row.all) {
					const delay = Math.abs(middle - x) * 1.1;
					last = Math.max(last, delay);
					el.firstChild.animate({ transform: [`translateY(${from}%)`, `translateY(${to}%)`] }, { delay, duration: 240, fill: 'both', easing: 'cubic-bezier(0.4, 0, 0.15, 1)' });
				}
				return last + 240;
			};
			return {
				enter(x) {
					clearTimeout(gone);
					row.show();
					turn(x, 0, -100);
					turned = true;
				},
				leave(x) { if (turned) gone = setTimeout(row.hide, turn(x, -100, 0)); turned = false; },
				click: (x) => turn(x, 0, -100),
			};
		},

		// Brackets open around the words
		brackets(link) {
			const pair = [add(link, 'bracket open'), add(link, 'bracket shut')];
			return { click: () => pair.forEach((el, i) => el.animate({ transform: ['none', `translateX(${i ? -7 : 7}px)`, 'none'] }, { duration: 260, easing: 'cubic-bezier(0.3, 0, 0.3, 1)' })) };
		},

		// Everything else in the box steps back
		focus(link) {
			const box = link.closest('.way');
			return {
				enter() { box.classList.add('hushed'); link.classList.add('chosen'); },
				leave() { box.classList.remove('hushed'); link.classList.remove('chosen'); },
				click: () => link.animate({ opacity: [0.35, 1] }, { duration: 260, easing: 'ease-out' }),
			};
		},

		// A little picture beside the link says what it does, and a click plays it
		tells(link) {
			const loads = /^Download/.test(link.dataset.text);
			const svg = drawing(link, loads
				? '<g class="arrow"><path d="M8 1.5V9.5M4.5 6.5L8 10L11.5 6.5"/></g><path class="tray" d="M1.5 10.5V12.5Q1.5 14.5 3.5 14.5H12.5Q14.5 14.5 14.5 12.5V10.5"/><path class="done" pathLength="1" d="M4 7L7 10L12.5 3"/>'
				: '<path class="lt" d="M5 4L1.5 8L5 12"/><path class="slash" d="M9.2 3L6.8 13"/><path class="gt" d="M11 4L14.5 8L11 12"/>');
			svg.size(16, 16);
			svg.classList.add(loads ? 'load' : 'code');
			const fill = add(link, 'fill');
			return {
				click() {
					if (!loads) {
						svg.querySelector('.lt').animate({ transform: ['none', 'translateX(3px)', 'none'] }, 240);
						svg.querySelector('.gt').animate({ transform: ['none', 'translateX(-3px)', 'none'] }, 240);
						return;
					}
					svg.querySelector('.arrow').animate({ transform: ['none', 'translateY(9px)'], opacity: [1, 0] }, { duration: 200, easing: 'ease-in' });
					fill.animate({ transform: ['scaleX(0)', 'scaleX(1)'] }, { duration: 420, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' });
					link.classList.add('started');
					clearTimeout(link.done);
					link.done = setTimeout(() => link.classList.remove('started'), 1600);
				},
			};
		},

		// A small card says where the link leads
		peek(link) {
			const loads = /^Download/.test(link.dataset.text);
			const card = add(link, 'peek-card', 'span');
			card.innerHTML = loads
				? '<strong>RustMediaPlayer-windows.zip</strong><small>The latest release, from GitHub</small>'
				: '<strong>kbc8090/rust-mediaplayer</strong><small>The code, on GitHub</small>';
			const lean = (e) => { const box = link.getBoundingClientRect(); card.style.setProperty('--lean', `${((e.clientX - box.left) / box.width - 0.5) * 22}px`); };
			link.addEventListener('pointermove', lean, { passive: true });
			return { enter() {}, click: () => card.animate({ '--press': ['50%', '0%'] }, { duration: 420, easing: 'ease-out' }) };
		},

		// The border of the box sends its light down a wire to the link
		wire(link) {
			const box = link.closest('.way');
			const svg = drawing(box, '<path class="on" pathLength="1"/><path class="pulse" pathLength="1"/>');
			const [on, pulse] = svg.querySelectorAll('path');
			svg.classList.add('wiring');
			new ResizeObserver(() => {
				const [a, b] = [link.getBoundingClientRect(), box.getBoundingClientRect()];
				const [w, h, r] = [b.width, b.height, 17.5];
				const [x, y, end] = [Math.round(a.left - b.left) - 13.5, Math.round(a.bottom - b.top) - 4, a.right - b.left];
				svg.size(w, h);
				// Along the bottom and up in front of the link, or straight in if it is the first one
				const d = x < r + 8
					? `M.5 ${h * 0.2}V${y - 10}Q.5 ${y} 10.5 ${y}H${end}`
					: `M.5 ${h * 0.3}V${h - 0.5 - r}A${r} ${r} 0 0 0 ${r + 0.5} ${h - 0.5}H${x - 6}Q${x} ${h - 0.5} ${x} ${h - 6.5}V${y + 6}Q${x} ${y} ${x + 6} ${y}H${end}`;
				on.setAttribute('d', d);
				pulse.setAttribute('d', d);
			}).observe(box);
			const send = (duration) => pulse.animate({ strokeDashoffset: [0.12, -1], opacity: [1, 1, 0] }, { duration, easing: 'cubic-bezier(0.4, 0, 0.4, 1)' });
			return {
				enter() {
					on.animate({ strokeDashoffset: [1, 0], opacity: [1, 1] }, { duration: 340, fill: 'forwards', easing: 'cubic-bezier(0.4, 0, 0.4, 1)' });
					send(400);
				},
				leave() { on.animate({ strokeDashoffset: [0, -1] }, { duration: 300, fill: 'forwards', easing: 'cubic-bezier(0.4, 0, 0.6, 1)' }); },
				click: () => send(420),
			};
		},

		// A spark lands where you come in and burns along the line, to both sides
		fuse(link) {
			const burn = add(link, 'burn');
			const embers = [add(link, 'ember'), add(link, 'ember')];
			const light = (x, w) => {
				burn.animate({ clipPath: [hidden(x, w - x), hidden(0, 0)] }, { duration: Math.max(x, w - x) * 1.7 + 60, fill: 'forwards', easing: 'linear' });
				embers.forEach((ember, i) => {
					const to = i ? w : 0;
					const duration = Math.abs(to - x) * (Math.max(x, w - x) * 1.7 + 60) / Math.max(x, w - x);
					ember.animate({ transform: [`translateX(${x}px)`, `translateX(${to}px)`] }, { duration, fill: 'forwards' });
					ember.animate({ opacity: [1, 1, 0], offset: [0, 0.8, 1] }, { duration: duration + 90 });
				});
			};
			const flecks = (x) => {
				for (let i = 0; i < 9; i++) {
					const fleck = add(link, 'fleck');
					const [away, up] = [between(-26, 26), between(8, 24)];
					fleck.style.left = `${x}px`;
					fleck.animate([
						{ transform: 'none', opacity: 1, easing: 'cubic-bezier(0.2, 0.7, 0.5, 1)' },
						{ transform: `translate(${away * 0.6}px, ${-up}px)`, opacity: 1, offset: 0.4, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)' },
						{ transform: `translate(${away}px, ${between(6, 16)}px)`, opacity: 0 },
					], between(320, 520)).onfinish = () => fleck.remove();
				}
			};
			return {
				enter: light,
				leave: (x, w) => burn.animate({ clipPath: [hidden(0, 0), hidden(x, w - x)] }, { duration: 200, fill: 'forwards', easing: 'ease-in' }),
				click(x, w) { flecks(x); light(x, w); },
			};
		},

		// The line is a string: crossing it or clicking plucks it, and it swings until it is still
		string(link) {
			const svg = drawing(link, '<path/><g class="veil"><path class="lit"/></g>');
			const [line, lit] = svg.querySelectorAll('path');
			const veil = svg.querySelector('.veil');
			let w = 0, at = 0, force = 0, since = 0, swinging = false;
			const shape = (bend) => {
				const d = `M0 15.5Q${at} ${15.5 + bend * 2} ${w} 15.5`;
				line.setAttribute('d', d);
				lit.setAttribute('d', d);
			};
			const size = () => {
				w = link.offsetWidth;
				svg.size(w, 30);
				at = w / 2;
				shape(0);
			};
			new ResizeObserver(size).observe(link);
			const swing = (now) => {
				const t = now - since;
				const left = Math.exp(-t / 170);
				if (left < 0.03) {
					swinging = false;
					return shape(0);
				}
				shape(force * left * Math.cos(t / 15.5));
				requestAnimationFrame(swing);
			};
			const pluck = (x, strength) => {
				at = clamp(x, w * 0.12, w * 0.88);
				force = strength;
				since = performance.now();
				if (!swinging) requestAnimationFrame(swing);
				swinging = true;
			};
			let last;
			link.addEventListener('pointermove', (e) => {
				const box = link.getBoundingClientRect();
				const y = e.clientY - (box.bottom - 4);
				if (last !== undefined && Math.sign(y) !== Math.sign(last)) pluck(e.clientX - box.left, clamp((y - last) * 0.7, -7, 7) || 3);
				last = y;
			});
			return {
				enter(x, w, fromBelow) {
					last = undefined;
					pluck(x, fromBelow ? -5 : 5);
					veil.animate({ clipPath: [hidden(x, w - x), hidden(0, 0)] }, { duration: 240, fill: 'forwards', easing: 'ease-out' });
				},
				leave(x, w) {
					pluck(x, 3);
					veil.animate({ clipPath: [hidden(0, 0), hidden(x, w - x)] }, { duration: 260, fill: 'forwards', easing: 'ease-in' });
				},
				click: (x) => pluck(x, 9),
			};
		},

		// The line closes into a window's border around the link, like in dwm
		window(link) {
			const fill = add(link, 'fill');
			const svg = drawing(link, '<path pathLength="1"/><path pathLength="1"/>');
			const [left, right] = svg.querySelectorAll('path');
			new ResizeObserver(() => {
				const [w, h, r] = [link.offsetWidth + 20, link.offsetHeight + 2, 7];
				svg.size(w, h);
				const [m, b, e] = [w / 2, h - 0.75, w - 0.75];
				left.setAttribute('d', `M${m} ${b}H${r}Q.75 ${b} .75 ${b - r}V${r}Q.75 .75 ${r} .75H${m}`);
				right.setAttribute('d', `M${m} ${b}H${w - r}Q${e} ${b} ${e} ${b - r}V${r}Q${e} .75 ${w - r} .75H${m}`);
			}).observe(link);
			return { click: () => fill.animate({ opacity: [0.55, 0.09] }, { duration: 420, easing: 'ease-out' }) };
		},

		// Water rises behind the words, and a click floods them
		tide(link) {
			add(add(link, 'sea'), 'water');
			return { click: () => flash(link, 420) };
		},

		// A pool of light in the letters follows the pointer, and a click lights them all
		torch(link) {
			link.addEventListener('pointermove', (e) => {
				const box = link.getBoundingClientRect();
				link.style.setProperty('--x', `${e.clientX - box.left}px`);
				link.style.setProperty('--y', `${e.clientY - box.top - 6}px`);
			}, { passive: true });
			return { enter: (x) => link.style.setProperty('--x', `${x}px`), click: () => flash(link, 480) };
		},

		// The line rolls up into a dot, which hops over the words and rolls out again in color
		hop(link) {
			const run = add(link, 'run');
			const dot = add(link, 'dot');
			let going = [];
			const start = (el, frames, how) => { going.push(el.animate(frames, { fill: 'both', ...how })); };
			const over = (from, to, high) => Array.from({ length: 13 }, (_, i) => {
				const u = i / 12;
				return { transform: `translate(${from + (to - from) * u}px, ${-4 * high * u * (1 - u)}px)` };
			});
			return {
				enter(x, w) {
					for (const one of going) one.cancel();
					going = [];
					const back = x > w / 2; // away from the side you come in
					const [from, to] = back ? [w, 0] : [0, w];
					start(run, { clipPath: [back ? hidden(0, w) : hidden(w, 0), hidden(0, 0)] }, { delay: 300, duration: 170, easing: 'cubic-bezier(0.3, 0.6, 0.3, 1)' });
					start(dot, over(from, to, 34), { duration: 300 });
					start(dot, { opacity: [1, 1, 0], offset: [0, 0.9, 1] }, { duration: 460 });
				},
				leave(x, w) { start(run, { clipPath: [hidden(0, 0), hidden(x, w - x)] }, { duration: 190, easing: 'ease-in' }); },
				click(x, w) {
					start(dot, over(clamp(x, 0, w), clamp(x, 0, w), 26), { duration: 330 });
					start(dot, { opacity: [1, 1, 0], offset: [0, 0.9, 1] }, { duration: 340 });
					start(run, { transform: ['none', 'translateY(3px)', 'none'] }, { delay: 320, duration: 160 });
				},
			};
		},

		// The letters turn up out of falling signs, first where you come in. A click makes them glitch.
		matrix(link) {
			const SIGNS = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾂﾃﾅﾆﾇﾈﾊﾋﾎﾏﾐﾑﾒﾓﾔﾕﾗﾘﾜ0123456789:=*+<>';
			const THIN = '1:=*+<>ｲﾄﾉﾘ';
			const sign = (width = 9) => { const from = width < 8 ? THIN : SIGNS; return from[Math.floor(Math.random() * from.length)]; };
			const rain = add(link, 'rain');
			for (let i = 0; i < 12; i++) {
				const drop = document.createElement('b');
				drop.textContent = Array.from({ length: 5 }, () => sign()).join('\n');
				drop.style.cssText = `left:${(i + 0.2) / 12 * 100}%;animation-duration:${between(0.7, 1.3)}s;animation-delay:${-between(0, 1.3)}s`;
				rain.append(drop);
			}
			const row = letters(link);
			const slices = [add(link, 'slice one', 'span'), add(link, 'slice two', 'span')];
			for (const slice of slices) slice.textContent = link.dataset.text;
			let run = 0;
			return {
				enter(x) {
					const mine = ++run;
					const start = performance.now();
					row.show();
					let last = 0;
					const step = (now) => {
						if (mine !== run) return;
						const t = now - start;
						const fresh = now - last > 32;
						if (fresh) last = now;
						let open = 0;
						for (const { el, char, middle, width } of row.all) {
							const at = 110 + Math.abs(middle - x) * 1.7;
							if (t < at) {
								open++;
								if (fresh) el.textContent = sign(width);
								el.className = 'off';
							} else {
								if (t < at + 90) open++;
								el.textContent = char;
								el.className = t < at + 90 ? 'new' : '';
							}
						}
						open ? requestAnimationFrame(step) : row.hide();
					};
					requestAnimationFrame(step);
				},
				leave() {
					run++;
					row.hide();
				},
				click() {
					run++;
					row.hide();
					link.classList.add('cut');
					const cut = (top, bottom, x) => ({ clipPath: `inset(${top}% -8px ${bottom}% -8px)`, transform: `translateX(${x}px)`, opacity: 1, easing: 'steps(1, end)' });
					slices[0].animate([cut(-20, 52, -5), cut(-20, 64, 4), cut(-20, 38, -3), cut(-20, 56, 5), cut(-20, 50, 0)], 280);
					slices[1].animate([cut(48, -20, 5), cut(36, -20, -4), cut(62, -20, 3), cut(44, -20, -6), cut(50, -20, 0)], 280).onfinish = () => link.classList.remove('cut');
				},
			};
		},

		// The letters smoulder, and a click fans the fire
		fire(link) {
			const glows = [add(link, 'low', 'span'), add(link, 'high', 'span')];
			for (const glow of glows) glow.textContent = link.dataset.text;
			return {
				click(x, w) {
					glows[1].animate({ opacity: [1, 1, 0], offset: [0, 0.35, 1] }, { duration: 620, easing: 'ease-out' });
					for (let i = 0; i < 14; i++) {
						const fleck = add(link, 'fleck');
						const [from, sway] = [clamp(x + between(-46, 46), 0, w), between(-9, 9)];
						fleck.style.left = `${from}px`;
						fleck.animate([
							{ transform: 'none', opacity: 0 },
							{ transform: `translate(${sway}px, ${between(-10, -16)}px)`, opacity: 1, offset: 0.3 },
							{ transform: `translate(${-sway}px, ${between(-26, -44)}px)`, opacity: 0 },
						], { duration: between(450, 850), delay: between(0, 90), fill: 'backwards', easing: 'ease-out' }).onfinish = () => fleck.remove();
					}
				},
			};
		},

		// Letters get heavier under the pointer, and a click sends a wave of that through the words
		weight(link) {
			const row = letters(link);
			const REST = 600;
			let gone;
			const lean = (x) => { for (const { el, middle } of row.all) el.style.fontWeight = Math.round(REST - 130 + 330 * Math.exp(-(((middle - x) / 34) ** 2))); };
			link.addEventListener('pointermove', (e) => lean(e.clientX - link.getBoundingClientRect().left), { passive: true });
			return {
				enter(x) {
					clearTimeout(gone);
					row.show();
					for (const { el } of row.all) {
						el.style.fontWeight = REST;
						el.offsetWidth; // so that it starts from there
					}
					lean(x);
				},
				leave() {
					for (const { el } of row.all) el.style.fontWeight = REST;
					gone = setTimeout(row.hide, 190);
				},
				click(x) {
					for (const { el, middle } of row.all) el.animate({ fontWeight: [800, 800], color: ['var(--c1)', 'var(--c1)'], transform: ['none', 'translateY(-3px)', 'none'] }, { delay: Math.abs(middle - x) * 1.6, duration: 170 });
				},
			};
		},
	};
	// The letters of a link one by one, exactly over the real ones, which are only see-through meanwhile. So nothing ever moves.
	function letters(link, make = (el, char) => { el.textContent = char; }) {
		const row = add(link, 'letters', 'span');
		const all = [];
		const text = link.firstChild;
		const lay = () => {
			const box = link.getBoundingClientRect();
			const range = document.createRange();
			row.replaceChildren();
			all.length = 0;
			[...text.data].forEach((char, i) => {
				range.setStart(text, i);
				range.setEnd(text, i + 1);
				const { left, width } = range.getBoundingClientRect();
				if (char === ' ') return;
				const el = document.createElement('em');
				make(el, char);
				el.style.left = `${left - box.left + width / 2}px`;
				row.append(el);
				all.push({ el, char, width, middle: left - box.left + width / 2 });
			});
		};
		new ResizeObserver(lay).observe(link);
		return { all, show: () => link.classList.add('split'), hide: () => link.classList.remove('split') };
	}
	function flash(link, ms) {
		link.classList.add('full');
		clearTimeout(link.done);
		link.done = setTimeout(() => link.classList.remove('full'), ms);
	}

	for (const link of document.querySelectorAll('.l')) {
		const way = ways[link.classList[1]](link);
		const where = (e) => {
			const box = link.getBoundingClientRect();
			return [clamp(e.clientX ? e.clientX - box.left : box.width / 2, 0, box.width), box.width, e.clientY > box.top + box.height / 2];
		};
		link.addEventListener('pointerenter', (e) => way.enter?.(...where(e)));
		link.addEventListener('pointerleave', (e) => way.leave?.(...where(e)));
		link.addEventListener('focus', () => link.matches(':focus-visible') && way.enter?.(0, link.offsetWidth));
		link.addEventListener('blur', () => { if (!link.matches(':hover')) way.leave?.(link.offsetWidth, link.offsetWidth); });
		link.addEventListener('click', (e) => { // here they lead nowhere
			e.preventDefault();
			way.click?.(...where(e));
		});
	}
}

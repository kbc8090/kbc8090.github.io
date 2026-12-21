const $ = (s) => document.querySelector(s);

$('#remix').addEventListener('click', remixColors);

// Presets borrowed from HeliumFox Colors: name and OKLCH hue.
const PRESETS = [['Blue', 255], ['Teal', 185], ['Green', 140], ['Orange', 50], ['Rose', 10], ['Magenta', 340], ['Violet', 290]];
for (const [name, hue] of PRESETS) {
	const b = document.createElement('button');
	b.type = 'button';
	b.title = name;
	b.setAttribute('aria-label', `Color this page ${name.toLowerCase()}`);
	b.style.setProperty('--h', hue);
	b.addEventListener('click', () => setColors(hue, hue + 28, hue - 28));
	$('#swatches').append(b);
}

// Underline the section you are in.
const links = [...document.querySelectorAll('.bar li a')];
const sections = links.map((a) => $(a.getAttribute('href')));
function mark() {
	const line = innerHeight * 0.4;
	let current = sections.findLast((s) => s.getBoundingClientRect().top < line);
	if (scrollY + innerHeight >= document.documentElement.scrollHeight - 2) current = sections.at(-1);
	links.forEach((a, i) => {
		if (sections[i] === current) a.setAttribute('aria-current', 'true');
		else a.removeAttribute('aria-current');
	});
}
let queued = false;
addEventListener('scroll', () => {
	if (queued) return;
	queued = true;
	requestAnimationFrame(() => { queued = false; mark(); });
}, { passive: true });
addEventListener('resize', mark);
mark();

// The background only drifts while the hero is on screen. Behind the frosted
// sheet nobody can see it move, and re-blurring it every frame costs battery.
new IntersectionObserver(([e]) => {
	document.body.classList.toggle('still', !e.isIntersecting);
}).observe($('.hero'));

// The hero is fixed in place, so tabbing back to it won't scroll there by itself.
$('.hero').addEventListener('focusin', () => {
	if (document.body.classList.contains('still')) scrollTo({ top: 0 });
});

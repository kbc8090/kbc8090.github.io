// Picks the page's colors. The old site rolled three random hex values;
// this rolls hues in OKLCH, so every mix keeps the same depth and stays readable.
(function () {
	var root = document.documentElement.style;

	// Olive and mustard (hues 72 to 138) go muddy when they are this dark.
	function clean(h) {
		h = ((h % 360) + 360) % 360;
		return h > 72 && h < 138 ? (h < 105 ? 62 : 148) : h;
	}

	window.setColors = function (h1, h2, h3, angle) {
		root.setProperty('--h1', clean(h1));
		root.setProperty('--h2', clean(h2));
		root.setProperty('--h3', clean(h3));
		if (angle !== undefined) root.setProperty('--angle', angle + 'deg');
	};

	var last;
	window.remixColors = function () {
		// Three neighboring hues from the 290 degrees that look good.
		var span = 65 + Math.random() * 55;
		var start, middle;
		// Never land close to the last mix, or the button looks broken.
		do {
			start = 140 + Math.random() * (290 - span);
			middle = start + span / 2;
		} while (last !== undefined && Math.abs(middle - last) < 45);
		last = middle;
		var end = start + span;
		var flip = Math.random() < 0.5;
		setColors(flip ? end : start, middle, flip ? start : end, 100 + Math.random() * 60);
	};

	remixColors();
})();

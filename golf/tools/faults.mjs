/* The faults, in plain words. Each one is the good swing with a few things changed, and the fix is the way back to it.
   A fault can also have a fix of its own, for a feel that is not quite the good swing: its changes go under fix.

   A change is: what, then how much at which moments. It fades in and out on its own between the moments.

   Moments:  setup · club level going back · halfway back · top · start down · halfway down ·
             club level coming down · just before the ball · ball · just after · halfway through · finish

   The body does exactly what it is told (degrees, centimetres, or percent):
     hips open · hips toward the target · hips toward the ball · hips up · shoulders open · bent over ·
     leaning away from the target · right elbow away from the side (100 = all the way out) · right heel up ·
     right knee toward the ball (100 = instead of toward the left knee) · clubface open
   The arms and the club go there as well as a real body can (centimetres and degrees):
     hands toward the target · hands toward the ball · hands up · clubhead toward the ball · club let go early ·
     left wrist cupped · wrists cocked
     club points: the direction it points in at a moment, as [toward the target, up, toward the ball]
   Less than nothing is the other way: hips open -20 is hips that hang back.

   path: degrees from the inside (+) or the outside (-). down: how steeply the club comes down on the ball.
   lights: what glows on the body, from when to when, for the fault and for the fix.
   line from: where the line of the clubhead starts for the fix, if not at the top.
   The camera steps back by itself when the club reaches higher than usual.

   After a change: node golf/tools/fit.mjs over-the-top, then npm run build. */
export const FAULTS = {
	'over-the-top': {
		path: -7, down: 6,
		'shoulders open': { 'start down': 9, 'halfway down': 19, 'club level coming down': 19, 'just before the ball': 15, ball: 11, 'just after': 5 },
		'hips open': { 'start down': -7, 'halfway down': -18, 'club level coming down': -20, ball: -19, 'just after': -17, 'halfway through': -12 },
		'hips toward the target': { top: -1, 'halfway down': -4, 'club level coming down': -5, ball: -5, 'just after': -4, 'halfway through': -3 },
		'leaning away from the target': { 'halfway down': -6, 'club level coming down': -7, ball: -7, 'just after': -6 },
		'bent over': { 'halfway down': 2, 'club level coming down': 3, ball: 3 },
		'right elbow away from the side': { 'halfway down': 35, 'club level coming down': 30, 'just before the ball': 15 },
		'hands toward the ball': { 'start down': 10, 'halfway down': 15, 'club level coming down': 9, 'just before the ball': 5 },
		'clubhead toward the ball': { 'start down': 18, 'halfway down': 42, 'club level coming down': 24, 'just before the ball': 11 },
		lights: { fault: ['right shoulder', 'start down', 'club level coming down'], fix: ['hips', 'top', 'halfway down'] },
	},
	'elbow-out': {
		path: -3, down: 6,
		'right elbow away from the side': { 'start down': 40, 'halfway down': 80, 'club level coming down': 100, 'just before the ball': 100, ball: 90, 'just after': 30 },
		'hands toward the target': { 'halfway down': -2, 'club level coming down': -11, 'just before the ball': -10, ball: -6 },
		'club let go early': { 'halfway down': 14, 'club level coming down': 12, 'just before the ball': 4 },
		'bent over': { 'halfway down': 4, 'club level coming down': 7, ball: 7, 'just after': 4 },
		'hips open': { 'halfway down': -8, 'club level coming down': -10, ball: -10, 'just after': -8 },
		'hips toward the target': { 'halfway down': -3, 'club level coming down': -4, ball: -4, 'just after': -3 },
		lights: { fault: ['right elbow', 'start down', 'ball'], fix: ['right elbow', 'start down', 'ball'] },
	},
	'club-to-the-sky': {
		path: -4, down: 7, 'line from': 'club level going back',
		'clubhead toward the ball': { 'start down': 22, 'halfway down': 40, 'club level coming down': 22, 'just before the ball': 9 },
		'hands toward the ball': { 'start down': 4, 'halfway down': 8, 'club level coming down': 5, 'just before the ball': 3 },
		'shoulders open': { 'start down': 5, 'halfway down': 11, 'club level coming down': 11, 'just before the ball': 8, ball: 6, 'just after': 3 },
		'hips open': { 'start down': -4, 'halfway down': -9, 'club level coming down': -11, ball: -10, 'just after': -8, 'halfway through': -5 },
		'club let go early': { 'halfway down': 8, 'club level coming down': 6 },
		fix: {
			path: 4, down: 3,
			'club points': { 'halfway back': [-0.2, 0.96, 0.12], top: [0.04, 0.99, -0.14], 'start down': [-0.27, 0.84, -0.47], 'halfway down': [-0.62, 0.45, -0.64], 'club level coming down': [-0.98, -0.1, -0.12], 'just before the ball': [-0.78, -0.42, 0.36] },
			'hands toward the ball': { 'halfway back': 5, top: 5, 'start down': -2, 'halfway down': -8, 'club level coming down': -4 },
			'hands toward the target': { 'start down': -4, 'halfway down': -2 },
		},
		lights: { fault: ['wrists', 'start down', 'club level coming down'], fix: ['wrists', 'top', 'halfway down'] },
	},
};

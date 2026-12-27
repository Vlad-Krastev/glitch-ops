import test from 'node:test';
import assert from 'node:assert/strict';
import { center, diagramSize, gesture, origin, padding, zoomLimits, zoomScroll } from '../src/diagrams/geometry.mjs';
import { connectControls } from '../src/diagrams/controls.mjs';
import { labelYears } from '../src/diagrams/viewer.mjs';

const wide = { width: 1400, height: 280 };
const mobile = { width: 390, height: 720 };
const desktop = { width: 1600, height: 900 };

test('only consecutive year labels collapse, independently on each timeline axis', () => {
	const ticks = ['2027', '2027', '2028', 'Jan', 'Jan', '2027'].map(textContent => ({
		textContent, setAttribute(key, value) { this[key] = value; },
	}));
	const second = { textContent: '2027' };
	labelYears({ querySelectorAll: () => [{ querySelectorAll: () => ticks }, { querySelectorAll: () => [second] }] });
	assert.deepEqual(ticks.filter(tick => tick.visibility === 'hidden'), [ticks[1]]);
});

test('only measurable SVGs get controls, including Gantt charts with negative viewBox origins', () => {
	const svg = (width, height) => ({ viewBox: { baseVal: { x: -18, y: -3, width, height } } });
	assert.equal(diagramSize(null), null);
	assert.equal(diagramSize(svg(0, 100)), null);
	assert.equal(diagramSize(svg(20, Infinity)), null);
	assert.deepEqual(diagramSize(svg(450, 600)), { width: 450, height: 600 });
});

test('Fit respects both axes and permits a very wide diagram below the normal zoom minimum', () => {
	assert.equal(zoomLimits(wide, mobile).fit, 0.25);
	for (const viewport of [mobile, desktop]) {
		for (const size of [wide, { width: 90, height: 2800 }, { width: 9000, height: 400 }, { width: 6, height: 8 }]) {
			const { fit, min, max } = zoomLimits(size, viewport);
			assert.ok(min <= fit && fit <= max);
			assert.ok(size.width * fit + 2 * padding <= viewport.width + 1e-8);
			assert.ok(size.height * fit + 2 * padding <= viewport.height + 1e-8);
		}
	}
});

test('zoom from a centered overview keeps the tapped node in the same position', () => {
	const before = { viewport: mobile, scale: 0.25 };
	const after = { viewport: mobile, scale: 1 };
	const node = { x: 120, y: 360 };
	assert.deepEqual(origin(wide, mobile, 0.25), { x: 20, y: 325 });
	const scroll = zoomScroll(wide, before, after, { x: 0, y: 0 }, node, node);
	assert.deepEqual(scroll, { x: 300, y: 0 });
	assert.deepEqual(zoomScroll(wide, after, before, scroll, node, node), { x: 0, y: 0 });
});

test('rotating a phone preserves the diagram center on scrollable axes', () => {
	const landscape = { width: 720, height: 390 };
	const before = { viewport: mobile, scale: 3 };
	const after = { viewport: landscape, scale: 3 };
	assert.deepEqual(zoomScroll(wide, before, after, { x: 500, y: 36 }, center(mobile), center(landscape)),
		{ x: 335, y: 201 });
});

test('drag and pinch handle a moving midpoint and simultaneous zoom', () => {
	const a = { x: 60, y: 70 };
	assert.deepEqual(gesture([a]), { focus: a, distance: 0 });
	const start = gesture([a, { x: 140, y: 130 }]);
	const end = gesture([{ x: 50, y: 100 }, { x: 210, y: 220 }]);
	assert.equal(end.distance / start.distance, 2);
	const offset = zoomScroll(wide, { viewport: mobile, scale: 1 }, { viewport: mobile, scale: 2 },
		{ x: 80, y: 0 }, start.focus, end.focus);
	assert.equal(offset.x, 210);
});

test('controls start at natural size, refit on resize, honor browser shortcuts and detach on close', t => {
	let resize;
	const previous = globalThis.ResizeObserver;
	globalThis.ResizeObserver = class {
		constructor(callback) { resize = callback; }
		observe() {}
		disconnect() { resize = null; }
	};
	t.after(() => {
		if (previous) globalThis.ResizeObserver = previous;
		else delete globalThis.ResizeObserver;
	});
	const dialog = new EventTarget();
	const canvas = Object.assign(new EventTarget(), {
		clientWidth: mobile.width, clientHeight: mobile.height,
		classList: { toggle() {}, remove() {} },
		scrollTo(x, y) { this.scrollLeft = Math.max(0, x); this.scrollTop = Math.max(0, y); },
		scrollBy(x, y) { this.scrollTo(this.scrollLeft + x, this.scrollTop + y); },
		querySelector() { return { style: { setProperty() {} } }; },
	});
	const output = {};
	const zoomIn = {};
	const zoomOut = {};
	const controls = {
		'.ops-canvas': canvas, output, '.ops-zoom': new EventTarget(),
		'[data-zoom=in]': zoomIn, '[data-zoom=out]': zoomOut,
	};
	dialog.querySelector = selector => controls[selector] ?? {};
	const key = (key, ctrlKey = false) => dialog.dispatchEvent(
		Object.assign(new Event('keydown', { cancelable: true }), { key, ctrlKey }));
	const close = connectControls(dialog, wide, null);
	assert.equal(output.value, '100%');
	key('ArrowRight');
	assert.equal(canvas.scrollLeft, 48);
	key('0');
	assert.equal(output.value, '25%');
	assert.equal(zoomOut.ariaDisabled, 'true');
	assert.equal(zoomOut.disabled, undefined);
	key('-'); // A disabled command must not cancel Fit on the next resize.
	canvas.clientWidth = 740;
	resize();
	assert.equal(output.value, '50%');
	key('1');
	assert.equal(zoomOut.ariaDisabled, 'false');
	assert.equal(key('k', true), false);
	assert.equal(key('+', true), true);
	assert.equal(output.value, '100%');
	for (let i = 0; i < 10; i++) key('+');
	assert.equal(output.value, '400%');
	assert.equal(zoomIn.ariaDisabled, 'true');
	assert.equal(zoomIn.disabled, undefined);
	close();
	assert.equal(resize, null);
	assert.equal(key('k', true), true);
	key('-');
	assert.equal(output.value, '400%');
});

import { center, gesture, padding, zoomLimits, zoomScroll } from './geometry.mjs';

export function connectControls(dialog, size, target) {
	const canvas = dialog.querySelector('.ops-canvas');
	const surface = canvas.querySelector('.ops-surface');
	const output = dialog.querySelector('output');
	const zoomIn = dialog.querySelector('[data-zoom=in]');
	const zoomOut = dialog.querySelector('[data-zoom=out]');
	const controller = new AbortController();
	const { signal } = controller;
	const points = new Map();
	const viewport = () => ({ width: canvas.clientWidth, height: canvas.clientHeight });
	const scroll = () => ({ x: canvas.scrollLeft, y: canvas.scrollTop });
	const position = event => {
		const bounds = canvas.getBoundingClientRect();
		return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
	};
	let view = { viewport: viewport(), scale: 1 };
	let fitted = false;

	surface.style.padding = padding + 'px';
	function draw(next, offset) {
		view = next;
		const { scale } = view;
		const limits = zoomLimits(size, view.viewport);
		surface.style.setProperty('--diagram-width', size.width * scale + 'px');
		surface.style.setProperty('--diagram-height', size.height * scale + 'px');
		canvas.scrollTo(offset.x, offset.y);
		output.value = Math.round(scale * 100) + '%';
		// Native disabled moves focus out of the dialog when a focused button reaches its limit.
		zoomOut.ariaDisabled = String(scale <= limits.min);
		zoomIn.ariaDisabled = String(scale >= limits.max);
		canvas.classList.toggle('can-pan', scale > limits.fit);
	}

	function zoom(request, from = center(view.viewport), to = from) {
		const bounds = viewport();
		const { min, max, fit } = zoomLimits(size, bounds);
		fitted = request === 'fit';
		const scale = fitted ? fit : Math.min(max, Math.max(min, request));
		const next = { viewport: bounds, scale };
		draw(next, zoomScroll(size, view, next, scroll(), from, to));
	}

	// Expand opens at the start of the diagram. Clicking the drawing targets a specific node.
	const middle = center(view.viewport);
	draw(view, target ? {
		x: padding + size.width * target.x - middle.x,
		y: padding + size.height * target.y - middle.y,
	} : { x: 0, y: 0 });

	function command(action) {
		switch (action) {
			case 'in':
				if (zoomIn.ariaDisabled !== 'true') zoom(view.scale * 1.25);
				break;
			case 'out':
				if (zoomOut.ariaDisabled !== 'true') zoom(view.scale / 1.25);
				break;
			case 'actual': zoom(1); break;
			case 'fit': zoom('fit'); break;
		}
	}
	dialog.querySelector('.ops-zoom').addEventListener('click', event => {
		command(event.target.closest('button')?.dataset.zoom);
	}, { signal });

	const keys = new Map([['+', 'in'], ['=', 'in'], ['-', 'out'], ['0', 'fit'], ['1', 'actual']]);
	const steps = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
	dialog.addEventListener('keydown', event => {
		// Starlight's window shortcut would stack a second modal over this one.
		if ((event.ctrlKey || event.metaKey) && event.key === 'k') {
			event.stopPropagation();
			event.preventDefault();
			return;
		}
		if (event.altKey || event.ctrlKey || event.metaKey) return;
		const step = steps[event.key];
		if (keys.has(event.key)) command(keys.get(event.key));
		else if (step) {
			const distance = event.shiftKey ? 180 : 48;
			canvas.scrollBy(step[0] * distance, step[1] * distance);
		} else return;
		event.preventDefault();
	}, { signal });

	canvas.addEventListener('wheel', event => {
		if (event.shiftKey || event.ctrlKey || event.metaKey || !event.deltaY) return;
		event.preventDefault();
		const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? canvas.clientHeight : 1);
		zoom(view.scale * Math.exp(-Math.max(-200, Math.min(delta, 200)) / 500), position(event));
	}, { passive: false, signal });

	canvas.addEventListener('pointerdown', event => {
		if (event.button !== 0 || points.size >= 2 || event.target.closest('a')) return;
		const point = position(event);
		if (point.x >= canvas.clientWidth || point.y >= canvas.clientHeight) return;
		points.set(event.pointerId, point);
		canvas.setPointerCapture(event.pointerId);
		canvas.classList.add('panning');
	}, { signal });
	canvas.addEventListener('pointermove', event => {
		if (!points.has(event.pointerId)) return;
		const before = gesture(points.values());
		points.set(event.pointerId, position(event));
		const after = gesture(points.values());
		if (before.distance > 0 && after.distance > 0) {
			zoom(view.scale * after.distance / before.distance, before.focus, after.focus);
		} else {
			canvas.scrollBy(before.focus.x - after.focus.x, before.focus.y - after.focus.y);
		}
	}, { signal });
	function release(event) {
		points.delete(event.pointerId);
		if (!points.size) canvas.classList.remove('panning');
	}
	for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
		canvas.addEventListener(type, release, { signal });
	}

	const observer = new ResizeObserver(() => {
		const bounds = viewport();
		if (bounds.width === view.viewport.width && bounds.height === view.viewport.height) return;
		zoom(fitted ? 'fit' : view.scale, center(view.viewport), center(bounds));
	});
	observer.observe(canvas);
	return () => {
		controller.abort();
		observer.disconnect();
		canvas.classList.remove('panning', 'can-pan');
	};
}

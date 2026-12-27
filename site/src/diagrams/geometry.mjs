export const padding = 20;
export const maxZoom = 4;

export function diagramSize(svg) {
	const box = svg?.viewBox?.baseVal;
	if (!box || ![box.width, box.height].every(value => Number.isFinite(value) && value > 0)) return null;
	return { width: box.width, height: box.height };
}

export function zoomLimits(size, viewport) {
	const available = length => Math.max(1, length - 2 * padding);
	const fit = Math.min(maxZoom, available(viewport.width) / size.width, available(viewport.height) / size.height);
	return { fit, min: Math.min(fit, 0.25), max: maxZoom };
}

export function center(viewport) {
	return { x: viewport.width / 2, y: viewport.height / 2 };
}

// Mirror the centered CSS grid. On each axis the drawing either fits or scrolls with a margin.
export function origin(size, viewport, scale) {
	return {
		x: Math.max(padding, (viewport.width - size.width * scale) / 2),
		y: Math.max(padding, (viewport.height - size.height * scale) / 2),
	};
}

// Preserve the point under the cursor or the midpoint of two moving fingers.
export function zoomScroll(size, before, after, scroll, from, to) {
	const start = origin(size, before.viewport, before.scale);
	const end = origin(size, after.viewport, after.scale);
	const ratio = after.scale / before.scale;
	return {
		x: end.x + (scroll.x + from.x - start.x) * ratio - to.x,
		y: end.y + (scroll.y + from.y - start.y) * ratio - to.y,
	};
}

export function gesture(points) {
	const [a, b] = points;
	if (!b) return { focus: a, distance: 0 };
	return {
		focus: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
		distance: Math.hypot(a.x - b.x, a.y - b.y),
	};
}

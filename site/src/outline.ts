import { defineRouteMiddleware } from '@astrojs/starlight/route-data';

export const onRequest = defineRouteMiddleware(({ locals }) => {
	const route = locals.starlightRoute;
	// Suppress the whole rail, including its mobile offset, on pages with only Overview.
	const toc = route.toc;
	if (toc && !route.headings.some(({ depth }) => depth >= toc.minHeadingLevel && depth <= toc.maxHeadingLevel)) {
		route.toc = undefined;
	}
});

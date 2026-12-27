// Sidebar links are the authority for routes. Never construct a link from stored data.
export function pagePath(value) {
	if (typeof value !== 'string' || !/^\/(?!\/)/.test(value) || /[\\\s?#]/.test(value)) return '';
	const path = value.replace(/\/+$/, '');
	return path && !/\/(?:\.|%2e){1,2}(\/|$)/i.test(path) ? path + '/' : '';
}

export function navigation(sidebar) {
	const pages = [];
	function walk(entries, ancestors) {
		for (const item of entries) {
			if (item.type === 'group') {
				// The wiki maps one directory to one group. Only real index pages are clickable.
				const index = item.entries.find(child => child.type === 'link' &&
					pagePath(child.href).split('/').filter(Boolean).length === ancestors.length + 1);
				const group = { label: item.label, href: index ? pagePath(index.href) : '' };
				walk(item.entries, [...ancestors, group]);
				continue;
			}
			const href = pagePath(item.href);
			if (!href) continue;
			const group = ancestors.at(-1);
			const overview = group?.href === href;
			const parents = overview ? ancestors.slice(0, -1) : ancestors;
			pages.push({
				href, title: overview ? group.label : item.label, parents, overview,
				section: parents.map(parent => parent.label).join(' / '),
				current: item.isCurrent,
			});
		}
	}
	walk(sidebar, []);
	return pages;
}

const terms = text => text.toLowerCase().match(/[\p{Letter}\p{Number}]+/gu) ?? [];

export function filterPages(pages, query) {
	const words = terms(query);
	if (!words.length) return [];
	return pages.filter(page => {
		const tokens = terms(page.title + ' ' + page.section);
		if (words.length === 1) return tokens.some(token => token.includes(words[0]));
		return words.every(word => tokens.some(token => token.startsWith(word)));
	}).sort((a, b) => Number(b.title.toLowerCase().startsWith(words[0])) -
		Number(a.title.toLowerCase().startsWith(words[0])));
}

// Prefer explicit links and common title terms. Use sidebar order as the tie-breaker.
export function relatedPages(pages, body = '', pagination) {
	const current = pages.find(page => page.current);
	if (!current || current.overview) return [];
	const adjacent = [pagePath(pagination?.prev?.href), pagePath(pagination?.next?.href)];
	const linked = new Set(Array.from((body ?? '').matchAll(/\]\((\/[^)#\s?]+)/g), match => pagePath(match[1])));
	const words = new Set(terms(current.title).filter(word => word.length > 2 && !['and','the','for'].includes(word)));
	return pages.filter(page => !page.current && !page.overview &&
		(page.section === current.section || linked.has(page.href)))
		.map(page => ({
			page,
			score: (linked.has(page.href) ? 10 : 0) + (adjacent.includes(page.href) ? -1 : 0) +
				terms(page.title).filter(word => words.has(word)).length,
		}))
		.sort((a, b) => b.score - a.score)
		.slice(0, 3)
		.map(({page}) => page);
}

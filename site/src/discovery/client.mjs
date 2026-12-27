import { filterPages, pagePath } from './navigation.mjs';
import { createLibrary, storageKey } from './library.mjs';

function pageLink(page) {
	const link = document.createElement('a');
	link.href = page.href;
	if (page.href === pagePath(location.pathname)) link.setAttribute('aria-current', 'page');
	if (page.section) {
		const section = document.createElement('small');
		section.textContent = page.section;
		link.append(section);
	}
	const title = document.createElement('span');
	title.textContent = page.title;
	link.append(title);
	return link;
}

function mobileFilter(pages) {
	const filter = document.querySelector('.ops-filter');
	if (!filter) return;
	const input = filter.querySelector('input');
	const status = filter.querySelector('[role=status]');
	const matches = filter.querySelector('.ops-matches');
	function reset() {
		input.value = '';
		matches.hidden = true;
		matches.replaceChildren();
		status.textContent = '';
	}
	input.addEventListener('input', () => {
		const query = input.value.trim();
		if (!query) return reset();
		const results = filterPages(pages, query);
		matches.replaceChildren(...results.map(pageLink));
		status.textContent = results.length === 1 ? '1 matching page' : results.length + ' matching pages';
		if (!results.length) matches.textContent = 'No pages found. Try a topic name.';
		matches.hidden = false;
	});
	input.addEventListener('keydown', event => {
		if (event.isComposing) return;
		if (event.key === 'Escape' && input.value) {
			event.stopPropagation();
			event.preventDefault();
			reset();
		} else if (event.key === 'Enter') {
			event.preventDefault();
			matches.querySelector('a')?.click();
		}
	});
	filter.hidden = false;
}

// Pagefind renders on demand. Leave its form, keyboard behavior and result markup intact.
function attachSearch(panel, catalog, show, getDefaultMode) {
	const search = document.querySelector('site-search');
	const dialog = search?.querySelector('dialog');
	const trigger = search?.querySelector('button[data-open-modal]');
	const saved = document.querySelector('.ops-library');
	if (!dialog || !trigger || !saved) return;

	function sync() {
		if (!dialog.open) return;
		const container = dialog.querySelector('.search-container');
		if (!container) return;
		if (!panel.isConnected) container.append(panel);
		const input = container.querySelector('.pagefind-ui__search-input');
		panel.hidden = Boolean(input?.value.trim());
		for (const link of container.querySelectorAll('.pagefind-ui__result-link')) {
			// Pagefind owns the connector on nested section links.
			if (link.closest('.pagefind-ui__result-nested')) continue;
			const section = catalog.get(pagePath(link.pathname))?.section;
			if (section) link.dataset.section = section;
			else delete link.dataset.section;
		}
	}
	const observer = new MutationObserver(sync);
	observer.observe(dialog, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'href'] });
	dialog.addEventListener('input', sync);
	dialog.addEventListener('close', () => show(getDefaultMode()));
	saved.addEventListener('click', () => {
		// Let the outside click finish before Starlight starts listening for dismissal.
		requestAnimationFrame(() => {
			if (dialog.open) return;
			show('saved');
			// Starlight focuses the input on open. Keep mobile keyboards out of the saved list.
			const input = dialog.querySelector('.pagefind-ui__search-input');
			if (input) input.inert = true;
			try {
				trigger.click();
				if (input?.value) dialog.querySelector('.pagefind-ui__search-clear')?.click();
				sync();
				panel.querySelector('[data-mode=saved]').focus();
			} finally {
				if (input) input.inert = false;
			}
		});
	});
	saved.hidden = false;
	sync();
}

export function initDiscovery() {
	const template = document.getElementById('ops-discovery');
	if (!template) return;
	const pages = JSON.parse(template.dataset.catalog).map(([href, title, section, overview]) =>
		({ href, title, section, overview }));
	const catalog = new Map(pages.map(page => [page.href, page]));
	const path = pagePath(location.pathname);
	const library = createLibrary(catalog);
	const save = document.querySelector('.ops-save');
	const notice = document.getElementById('ops-notice');
	const panel = template.content.firstElementChild.cloneNode(true);
	const list = panel.querySelector('.ops-pick-list');
	const options = panel.querySelector('.ops-recents-options');
	const remember = options.querySelector('input');
	const clear = options.querySelector('[data-clear]');
	let state = library.change('visit', path);
	const defaultMode = () => state.recent.some(href => href !== path) ? 'recent' :
		state.saved.length ? 'saved' : 'topics';
	let mode = defaultMode();

	function show(nextMode = mode) {
		mode = nextMode;
		if (save) {
			const active = state.saved.includes(path);
			save.hidden = !catalog.has(path);
			save.setAttribute('aria-pressed', String(active));
			save.querySelector('span').textContent = active ? 'Saved' : 'Save';
		}
		for (const button of panel.querySelectorAll('[data-mode]')) {
			button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
		}
		panel.querySelector('[data-mode=saved] span').textContent = state.saved.length;
		options.hidden = mode !== 'recent';
		remember.checked = state.remember;
		clear.disabled = !state.recent.length;
		panel.querySelector('.ops-storage').textContent = library.available ?
			'Saved pages and history stay in this browser.' : 'Storage unavailable. Changes last only on this page.';

		const results = mode === 'topics' ? pages.filter(page => page.overview && !page.section) :
			state[mode].filter(href => mode !== 'recent' || href !== path).map(href => catalog.get(href));
		list.replaceChildren();
		for (const page of results) {
			const row = document.createElement('div');
			row.append(pageLink(page));
			if (mode === 'saved') {
				const remove = document.createElement('button');
				remove.type = 'button';
				remove.textContent = '×';
				remove.title = 'Remove bookmark';
				const name = page.section ? page.section + ' / ' + page.title : page.title;
				remove.setAttribute('aria-label', 'Remove ' + name + ' from saved pages');
				remove.addEventListener('click', () => {
					const index = Array.from(list.children).indexOf(row);
					state = library.change('remove', page.href);
					show();
					const next = list.children[index] ?? list.lastElementChild;
					(next?.querySelector('button') ?? panel.querySelector('[data-mode=saved]')).focus();
				});
				row.append(remove);
			}
			list.append(row);
		}
		if (!results.length) {
			list.textContent = mode === 'saved' ? 'Use Save above an article to keep it here.' :
				mode === 'recent' ? 'No other pages visited yet.' : 'Type to search the wiki.';
		}
	}

	save?.addEventListener('click', () => {
		const action = library.refresh().saved.includes(path) ? 'remove' : 'save';
		state = library.change(action, path);
		show(defaultMode());
		notice.textContent = library.available ?
			(action === 'save' ? 'Page saved.' : 'Bookmark removed.') : 'Storage unavailable. Changes will not persist.';
		if (!library.available) save.querySelector('span').textContent = 'Storage unavailable';
	});
	for (const button of panel.querySelectorAll('[data-mode]')) {
		button.addEventListener('click', () => show(button.dataset.mode));
	}
	clear.addEventListener('click', () => {
		state = library.change('clear');
		show();
		remember.focus();
	});
	remember.addEventListener('change', () => {
		state = library.change('remember');
		show();
	});
	function refresh() {
		state = library.refresh();
		show(panel.closest('dialog')?.open ? mode : defaultMode());
	}
	window.addEventListener('storage', event => {
		if (!event.key || event.key === storageKey) refresh();
	});
	window.addEventListener('pageshow', event => {
		if (event.persisted) refresh();
	});
	show();
	mobileFilter(pages);
	attachSearch(panel, catalog, show, defaultMode);
}

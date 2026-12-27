import test from 'node:test';
import assert from 'node:assert/strict';
import { navigation, filterPages, pagePath, relatedPages } from '../src/discovery/navigation.mjs';
import { createLibrary, readLibrary, storageKey } from '../src/discovery/library.mjs';

const link = (href, label, isCurrent = false) => ({ type: 'link', href, label, isCurrent });
const group = (label, ...entries) => ({ type: 'group', label, entries });
const pages = navigation([
	group('Lab', link('/lab/start', 'Start'), link('/lab/', 'Overview'),
		group('Widgets', link('/lab/widgets/', 'Overview'),
			link('/lab/widgets/start/', 'Start', true), link('/lab/widgets/prepare/', 'Prepare'),
			link('/lab/widgets/build/', 'Build'), link('/lab/widgets/finish/', 'Finish'))),
	group('Manuals', link('/manuals/other/', 'Other'), link('/manuals/build/', 'Build')),
	link('https://example.org/', 'External'), link('/', 'Home'),
]);
const paths = results => results.map(page => page.href);

test('accepts local article paths and normalizes trailing slashes', () => {
	assert.equal(pagePath('/file'), '/file/');
	assert.equal(pagePath('/file//'), '/file/');
	for (const value of ['/', '/a#b', '/a?q=1', '//other', '/\\other', 'mailto:x', 'a', '/a b',
		'/../a', '/a/%2e./b', '/a/./b', null, undefined]) {
		assert.equal(pagePath(value), '');
	}
});

test('uses the actual index even when it is not first and skips the current breadcrumb', () => {
	assert.equal(pages.length, 9);
	const current = pages.find(page => page.current);
	assert.deepEqual(current.parents, [{ label: 'Lab', href: '/lab/' }, { label: 'Widgets', href: '/lab/widgets/' }]);
	assert.equal(current.section, 'Lab / Widgets');
	const overview = pages.find(page => page.href === '/lab/widgets/');
	assert.equal(overview.title, 'Widgets');
	assert.equal(overview.section, 'Lab');
	assert.deepEqual(paths(pages.filter(page => page.overview && !page.section)), ['/lab/']);
	assert.deepEqual(pages.at(-1).parents, [{ label: 'Manuals', href: '' }]);
});

test('distinguishes identical titles by section and matches multiple terms', () => {
	assert.deepEqual(paths(filterPages(pages, 'start')), ['/lab/start/', '/lab/widgets/start/']);
	assert.deepEqual(paths(filterPages(pages, 'WIDGETS / start')), ['/lab/widgets/start/']);
	assert.deepEqual(paths(filterPages(pages, 'build, manual')), ['/manuals/build/']);
	assert.deepEqual(filterPages(pages, '   '), []);
	assert.deepEqual(filterPages(pages, 'absent'), []);
});

test('a topic name cannot also match a second keyword buried in its middle', () => {
	const catalog = navigation([group('Planet', link('/planet/', 'Overview'),
		link('/planet/intro/', 'Introduction'), link('/planet/network/', 'Network design'))]);
	assert.deepEqual(paths(filterPages(catalog, 'planet net')), ['/planet/network/']);
	assert.deepEqual(paths(filterPages(catalog, 'work')), ['/planet/network/']);
});

test('related links favor referenced pages, limit to three, and de-prioritize pagination neighbors', () => {
	const body = '[Other](/manuals/other#intro) [self](/lab/widgets/start/) [overview](/lab/)';
	assert.deepEqual(paths(relatedPages(pages, body, {next: {href: '/lab/widgets/prepare'}})),
		['/manuals/other/', '/lab/widgets/build/', '/lab/widgets/finish/']);
	assert.deepEqual(relatedPages(pages.filter(page => !page.current)), []);
	assert.deepEqual(relatedPages(pages.map(page => ({...page, current: page.href === '/lab/'}))), []);
});

const catalog = new Set(Array.from({ length: 10 }, (_, n) => '/page-' + n + '/'));
const [first, second] = catalog;

test('invalid, removed, repeated and foreign entries never enter the library', () => {
	assert.deepEqual(readLibrary('not json', catalog), { saved: [], recent: [], remember: true });
	const raw = JSON.stringify({saved: ['//other', first, first, second, '/old/', null], recent: 'bad', remember: false});
	assert.deepEqual(readLibrary(raw, catalog), { saved: [first, second], recent: [], remember: false });
});

function storage() {
	const data = new Map();
	return {getItem: key => data.get(key), setItem: (key, value) => data.set(key, value)};
}

test('recent list stays bounded, ordered and unique and pause survives reloads', () => {
	const store = storage();
	const library = createLibrary(catalog, () => store);
	library.change('visit', first + '?q=private');
	assert.equal(store.getItem(storageKey), undefined);
	for (const href of catalog) library.change('visit', href);
	const recent = [...catalog].reverse().slice(0, 8);
	assert.deepEqual(library.refresh().recent, recent);
	assert.deepEqual(library.change('visit', recent.at(-1)).recent, [recent.pop(), ...recent]);
	library.change('save', second);
	library.change('clear');
	library.change('remember');
	const reloaded = createLibrary(catalog, () => store);
	assert.deepEqual(reloaded.change('visit', first), {saved: [second], recent: [], remember: false});
	reloaded.change('remember');
	assert.deepEqual(reloaded.change('visit', first).recent, [first]);
});

test('two tabs see each other’s saved pages and do not duplicate or overwrite them', () => {
	const store = storage();
	const a = createLibrary(catalog, () => store);
	const b = createLibrary(catalog, () => store);
	a.change('save', first);
	b.change('save', second);
	assert.deepEqual(a.change('save', first).saved, [second, first]);
	b.change('remove', first);
	assert.deepEqual(a.refresh().saved, [second]);
});

test('storage denial and quota failures keep changes in memory', () => {
	const denied = () => { throw new Error('unavailable'); };
	for (const getStorage of [denied, () => ({ getItem: () => null, setItem: denied })]) {
		const library = createLibrary(catalog, getStorage);
		library.change('save', first);
		assert.equal(library.available, false);
		assert.deepEqual(library.refresh().saved, [first]);
		assert.deepEqual(library.change('remove', first).saved, []);
	}
});

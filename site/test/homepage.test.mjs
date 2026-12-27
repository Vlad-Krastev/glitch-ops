import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';

// The real sync replaces its entire output directory. Run a copy in an isolated site.
function fixture(t) {
	const root = mkdtempSync(join(resolve(tmpdir()), 'site-sync-'));
	t.after(() => {
		assert.equal(dirname(root), resolve(tmpdir()));
		rmSync(root, { recursive: true, force: true });
	});
	const source = join(root, 'content');
	const script = join(root, 'scripts', 'sync-content.mjs');
	mkdirSync(dirname(script));
	copyFileSync(new URL('../scripts/sync-content.mjs', import.meta.url), script);
	return {
		source,
		root,
		sync(file) {
			const log = execFileSync(process.execPath, [script], {
				env: { ...process.env, CONTENT_DIR: source, REPOS_DIR: root },
				encoding: 'utf8',
			});
			assert.doesNotMatch(log, /PRIVATE_FIXTURE/);
			return readFileSync(join(root, 'src/content/docs', file), 'utf8');
		},
	};
}

test('homepage layout is applied only to the generated copy on every sync', (t) => {
	const { source, sync } = fixture(t);
	mkdirSync(source);
	const home = join(source, 'index.md');
	const input = '---\r\ntitle: PRIVATE_FIXTURE\r\ndirectory: {}\r\n---\r\n';
	writeFileSync(home, input);
	const output = sync('index.md');
	assert.equal(output, input.replace('---\r\n', '---\r\ntemplate: splash\r\n'));
	assert.equal(sync('index.md'), output);
	assert.equal(readFileSync(home, 'utf8'), input);
});

test('an existing MDX homepage and ordinary Markdown remain untouched', (t) => {
	const { source, sync } = fixture(t);
	mkdirSync(source);
	const old = '---\ntitle: PRIVATE_FIXTURE\ntemplate: splash\n---\n';
	writeFileSync(join(source, 'index.mdx'), old);
	assert.equal(sync('index.mdx'), old);
	const plain = '---\ntitle: PRIVATE_FIXTURE\n---\ndirectory: body text\n';
	writeFileSync(join(source, 'index.md'), plain);
	assert.equal(sync('index.md'), plain);
});

test('a checkout without private content uses the placeholder', (t) => {
	const { root, sync } = fixture(t);
	mkdirSync(join(root, 'placeholder'));
	const placeholder = '---\ntitle: Placeholder\n---\n';
	writeFileSync(join(root, 'placeholder/index.md'), placeholder);
	assert.equal(sync('index.md'), placeholder);
});

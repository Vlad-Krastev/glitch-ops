import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isRecordTable, isDirectoryEntry, updateTableOverflow } from '../src/reading.mjs';

function row(width) {
	return { cells: Array.from({ length: width }, () => ({ tagName: 'TD', colSpan: 1, rowSpan: 1 })) };
}

test('only overflowing tables gain a tab stop and scroll description, preserving author attributes', () => {
	const hint = { id: 'ops-scroll-1', hidden: true };
	const attributes = new Map();
	const table = {
		previousElementSibling: hint,
		dataset: {},
		hasAttribute: name => attributes.has(name),
		getAttribute: name => attributes.get(name) ?? null,
		setAttribute: (name, value) => attributes.set(name, value),
		removeAttribute: name => attributes.delete(name),
		set tabIndex(value) { attributes.set('tabindex', String(value)); },
	};
	updateTableOverflow(table, true);
	updateTableOverflow(table, true);
	assert.equal(hint.hidden, false);
	assert.equal(attributes.get('aria-describedby'), hint.id);
	assert.equal(attributes.get('tabindex'), '0');
	updateTableOverflow(table, false);
	assert.equal(hint.hidden, true);
	assert.equal(attributes.size, 0);

	attributes.set('aria-describedby', 'notes');
	attributes.set('tabindex', '-1');
	updateTableOverflow(table, true);
	assert.equal(attributes.get('aria-describedby'), 'notes ' + hint.id);
	assert.equal(attributes.get('tabindex'), '-1');
	updateTableOverflow(table, false);
	assert.equal(attributes.get('aria-describedby'), 'notes');
	assert.equal(attributes.get('tabindex'), '-1');
});

test('diagnostic tables require a symptom column and simple, labelled values', () => {
	assert.ok(isRecordTable(['Symptom', 'Check'], [row(2)]));
	assert.ok(isRecordTable(['Symptoms', 'Reason', 'Action'], [row(3), row(3)]));
	assert.ok(!isRecordTable(['Plan', 'Small', 'Large'], [row(3)]));
	assert.ok(!isRecordTable(['Symptom', 'A', 'B', 'C'], [row(4)]));
	assert.ok(!isRecordTable(['Symptom', ''], [row(2)]));
	assert.ok(!isRecordTable(['Symptom', 'Check'], []));
});

test('linked task directories stack on mobile while comparison tables remain intact', () => {
	const linked = { ...row(3), querySelector: selector => selector === 'td a[href]' ? {} : null };
	const plain = { ...row(3), querySelector: () => null };
	assert.ok(isRecordTable(['Task', 'Guide', 'Follow-up'], [linked]));
	assert.ok(!isRecordTable(['Task', 'Linux', 'BSD'], [plain]));
	assert.ok(!isRecordTable(['Task', 'Guide', 'Follow-up'], [linked, plain]));
});

test('ragged rows, spans and row headers keep their original table layout', () => {
	const headers = ['Symptom', 'Details'];
	assert.ok(!isRecordTable(headers, [row(2), row(1)]));
	for (const properties of [{ rowSpan: 2 }, { colSpan: 2 }, { tagName: 'TH' }]) {
		const item = row(2);
		Object.assign(item.cells[0], properties);
		assert.ok(!isRecordTable(headers, [item]));
	}
});

test('index formatting requires a local link followed by a line break and prose', () => {
	assert.ok(isDirectoryEntry('/section/page/', '\nRead more.'));
	assert.ok(isDirectoryEntry('/section/page/', '  \r\nMore text'));
	assert.ok(!isDirectoryEntry('/section/page/', ' is a normal link.\nMore.'));
	assert.ok(!isDirectoryEntry('/section/page/', '\n'));
	assert.ok(!isDirectoryEntry('#title', '\nHeading'));
	assert.ok(!isDirectoryEntry('//other.example', '\nExternal'));
});

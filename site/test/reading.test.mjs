import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isDiagnosticTable, isDirectoryEntry } from '../src/reading.mjs';

function row(width) {
	return { cells: Array.from({ length: width }, () => ({ tagName: 'TD', colSpan: 1, rowSpan: 1 })) };
}

test('diagnostic tables require a symptom column and simple, labelled values', () => {
	assert.ok(isDiagnosticTable(['Symptom', 'Check'], [row(2)]));
	assert.ok(isDiagnosticTable(['Symptoms', 'Reason', 'Action'], [row(3), row(3)]));
	assert.ok(!isDiagnosticTable(['Plan', 'Small', 'Large'], [row(3)]));
	assert.ok(!isDiagnosticTable(['Symptom', 'A', 'B', 'C'], [row(4)]));
	assert.ok(!isDiagnosticTable(['Symptom', ''], [row(2)]));
	assert.ok(!isDiagnosticTable(['Symptom', 'Check'], []));
});

test('ragged rows, spans and row headers keep their original table layout', () => {
	const headers = ['Symptom', 'Details'];
	assert.ok(!isDiagnosticTable(headers, [row(2), row(1)]));
	for (const properties of [{ rowSpan: 2 }, { colSpan: 2 }, { tagName: 'TH' }]) {
		const item = row(2);
		Object.assign(item.cells[0], properties);
		assert.ok(!isDiagnosticTable(headers, [item]));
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

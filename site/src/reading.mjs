// An index entry is a local link on its own line followed by a description.
export function isDirectoryEntry(href, followingText) {
	return /^\/(?!\/)/.test(href) && /^\s*\n\s*\S/.test(followingText);
}

// Stack troubleshooting records and linked task directories, but keep comparisons side by side.
export function isRecordTable(headers, rows) {
	const taskDirectory = /^tasks?$/i.test(headers[0]) &&
		rows.every(row => row.querySelector('td a[href]'));
	return headers.length >= 2 && headers.length <= 3 &&
		(taskDirectory || /^symptoms?$/i.test(headers[0])) && headers.every(Boolean) &&
		rows.length > 0 && rows.every(({ cells }) =>
			cells.length === headers.length &&
			Array.from(cells).every(cell => cell.colSpan === 1 && cell.rowSpan === 1 && cell.tagName === 'TD')
		);
}

function labelRecords(table) {
	if (table.tHead?.rows.length !== 1 || table.tBodies.length !== 1 || table.tFoot || table.caption) return;
	const columns = Array.from(table.tHead.rows[0].cells);
	if (columns.some(cell => cell.tagName !== 'TH' || cell.colSpan !== 1 || cell.rowSpan !== 1)) return;
	const headers = columns.map(cell => cell.textContent.trim());
	const body = table.tBodies[0];
	const rows = Array.from(body.rows);
	if (!isRecordTable(headers, rows)) return;

	// Preserve the table hierarchy when mobile CSS changes display to block.
	table.classList.add('ops-records');
	table.role = 'table';
	table.tHead.role = body.role = 'rowgroup';
	table.tHead.rows[0].role = 'row';
	for (const header of columns) {
		header.scope = 'col';
		header.role = 'columnheader';
	}
	for (const row of rows) {
		row.role = 'row';
		for (const cell of row.cells) {
			cell.role = 'cell';
			if (cell.cellIndex === 0) continue;
			const label = document.createElement('span');
			label.className = 'ops-field';
			label.setAttribute('aria-hidden', 'true');
			label.textContent = headers[cell.cellIndex];
			cell.prepend(label);
		}
	}
}

let tableNumber = 0;

function prepareTable(table, observer) {
	labelRecords(table);
	const frame = document.createElement('div');
	frame.className = 'ops-table';
	const hint = document.createElement('div');
	hint.className = 'ops-scroll-hint';
	hint.id = 'ops-scroll-' + ++tableNumber;
	hint.textContent = 'Scroll horizontally for more columns';
	hint.hidden = true;
	table.before(frame);
	frame.append(hint, table);
	observer.observe(table);
}

function prepareCode(pre, observer) {
	const frame = pre.parentElement;
	const button = document.createElement('button');
	button.type = 'button';
	button.className = 'ops-wrap';
	button.hidden = true;
	button.textContent = 'Wrap lines';
	button.setAttribute('aria-pressed', 'false');
	button.addEventListener('click', () => {
		// Expressive Code supplies the wrap styles. Never rewrite its text or copy payload.
		const wrapped = pre.classList.toggle('wrap');
		button.setAttribute('aria-pressed', String(wrapped));
		if (wrapped) pre.scrollLeft = 0;
	});
	const header = frame.querySelector(':scope > figcaption');
	if (header && frame.matches('.is-terminal:not(.has-title)')) header.append(button);
	else frame.append(button);
	observer.observe(pre);
}

export function updateTableOverflow(table, overflowing) {
	const hint = table.previousElementSibling;
	if (hint.hidden === !overflowing) return;
	hint.hidden = !overflowing;
	const descriptions = (table.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
	if (overflowing) {
		if (!table.hasAttribute('tabindex')) {
			table.tabIndex = 0;
			table.dataset.opsFocusable = '';
		}
		table.setAttribute('aria-describedby', [...descriptions, hint.id].join(' '));
	} else {
		if ('opsFocusable' in table.dataset) {
			table.removeAttribute('tabindex');
			delete table.dataset.opsFocusable;
		}
		const remaining = descriptions.filter(id => id !== hint.id);
		if (remaining.length) table.setAttribute('aria-describedby', remaining.join(' '));
		else table.removeAttribute('aria-describedby');
	}
}

function updateOverflow({ target }) {
	const overflowing = target.scrollWidth > target.clientWidth + 1;
	if (target.tagName === 'TABLE') {
		updateTableOverflow(target, overflowing);
	} else {
		const button = target.parentElement.querySelector('.ops-wrap');
		button.hidden = !overflowing && !target.classList.contains('wrap');
	}
}

export function enhanceArticle(article) {
	if (article.hasAttribute('data-index')) {
		for (const link of article.querySelectorAll('.sl-markdown-content > p > a:first-child')) {
			if (link.previousSibling || !isDirectoryEntry(link.getAttribute('href'), link.nextSibling?.nodeValue ?? '')) continue;
			link.parentElement.classList.add('ops-entry');
		}
	}
	const observer = new ResizeObserver(entries => entries.forEach(updateOverflow));
	for (const table of article.querySelectorAll('.sl-markdown-content > table')) prepareTable(table, observer);
	for (const pre of article.querySelectorAll('.expressive-code .frame > pre:not(.wrap)')) prepareCode(pre, observer);
}

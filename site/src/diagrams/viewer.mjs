import { diagramSize } from './geometry.mjs';
import { connectControls } from './controls.mjs';

// A year-only axis can repeat the same year at every quarter. Keep the grid lines.
export function labelYears(svg) {
	for (const axis of svg.querySelectorAll('.grid')) {
		let previous;
		for (const tick of axis.querySelectorAll('.tick text')) {
			const label = tick.textContent.trim();
			if (/^\d{4}$/.test(label) && label === previous) tick.setAttribute('visibility', 'hidden');
			previous = label;
		}
	}
}

function heading(pre) {
	const article = pre.closest('.sl-markdown-content');
	let title = '';
	for (const item of article.querySelectorAll('h2, h3, h4, h5, h6, pre.mermaid')) {
		if (item === pre) break;
		if (item.localName !== 'pre') title = item.textContent.trim();
	}
	return title || document.querySelector('main h1')?.textContent.trim() || 'Diagram';
}

function enableFullscreen(dialog) {
	// Fullscreen targets the inner frame. Browsers reject requests on the dialog itself.
	const frame = dialog.querySelector('.ops-viewer-frame');
	const toggle = dialog.querySelector('[data-screen]');
	dialog.querySelector('[data-close]').addEventListener('click', async () => {
		if (document.fullscreenElement === frame) await document.exitFullscreen().catch(() => {});
		dialog.close();
	});
	if (!document.fullscreenEnabled || !frame.requestFullscreen) return;
	const status = dialog.querySelector('.ops-screen-status');
	dialog.addEventListener('close', () => { status.textContent = ''; });
	toggle.hidden = false;
	document.addEventListener('fullscreenchange', () => {
		status.textContent = '';
		const full = document.fullscreenElement === frame;
		toggle.title = full ? 'Exit full screen' : 'Full screen';
		toggle.setAttribute('aria-label', toggle.title);
		toggle.setAttribute('aria-pressed', String(full));
	});
	toggle.addEventListener('click', async () => {
		try {
			if (document.fullscreenElement === frame) await document.exitFullscreen();
			else await frame.requestFullscreen();
		} catch {
			if (dialog.open) status.textContent = document.fullscreenElement === frame
				? 'Press Esc to exit full screen.'
				: 'Full screen unavailable. The diagram still fills this tab.';
		}
	});
}

export function enhanceDiagrams(dialog) {
	const barTemplate = document.getElementById('ops-diagram-bar');
	const surface = dialog.querySelector('.ops-surface');
	const title = dialog.querySelector('strong');
	if (!barTemplate || typeof dialog.showModal !== 'function') return;
	enableFullscreen(dialog);

	for (const pre of document.querySelectorAll('.ops-article .sl-markdown-content pre.mermaid')) {
		const label = heading(pre);
		const bar = barTemplate.content.firstElementChild.cloneNode(true);
		const expand = bar.querySelector('button');
		const card = document.createElement('div');
		card.className = 'ops-diagram';
		expand.setAttribute('aria-label', 'Expand diagram — ' + label);
		let disconnect;
		let active = false;

		function update() {
			const svg = pre.querySelector(':scope > svg');
			const size = diagramSize(svg);
			if (!size || svg.classList.contains('error') || svg.querySelector('.error-icon')) {
				if (active) dialog.close();
				if (card.isConnected && !active) card.replaceWith(pre);
				return;
			}
			const gantt = svg.matches('.gantt, [aria-roledescription="gantt"]');
			if (gantt) labelYears(svg);
			const kind = gantt ? 'Gantt chart' :
				svg.classList.contains('flowchart') ? 'Flowchart' : 'Diagram';
			bar.querySelector('[data-kind]').textContent = kind;
			if (!svg.hasAttribute('aria-label') && !svg.hasAttribute('aria-labelledby')) {
				svg.setAttribute('aria-label', label + ' — ' + kind);
			}
			if (!card.isConnected) {
				pre.before(card);
				card.append(bar, pre);
			}
			if (active && dialog.open) {
				disconnect();
				disconnect = connectControls(dialog, size);
			}
		}

		function open(target) {
			const size = diagramSize(pre.querySelector(':scope > svg'));
			if (!size || dialog.open || active) return;
			title.textContent = label;
			dialog.showModal();
			active = true;
			// Keep the article in place and preserve Mermaid's IDs, markers and links.
			card.style.height = card.getBoundingClientRect().height + 'px';
			surface.append(pre);
			disconnect = connectControls(dialog, size, target);
			dialog.addEventListener('close', () => {
				disconnect();
				card.append(pre);
				card.style.removeProperty('height');
				active = false;
				expand.focus({ preventScroll: true });
				update();
			}, { once: true });
		}

		expand.addEventListener('click', () => open());
		pre.addEventListener('click', event => {
			if (active || event.target.closest('a') || window.getSelection()?.isCollapsed === false) return;
			const svg = pre.querySelector(':scope > svg');
			if (!svg || !card.isConnected) return;
			const rect = svg.getBoundingClientRect();
			open({
				x: (event.clientX - rect.left) / rect.width,
				y: (event.clientY - rect.top) / rect.height,
			});
		});

		// astro-mermaid renders asynchronously and replaces the SVG on theme changes.
		const observer = new MutationObserver(update);
		observer.observe(pre, { childList: true });
		update();
	}
}

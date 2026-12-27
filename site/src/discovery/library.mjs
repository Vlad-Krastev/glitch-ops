export const storageKey = 'glitchops.reading.v1';
export const recentLimit = 8;

// Persist only paths from the current wiki. Ignore old, malformed or removed entries.
export function readLibrary(raw, catalog) {
	let stored;
	try {
		stored = JSON.parse(raw ?? 'null');
	} catch {
		stored = null;
	}
	const known = values => Array.isArray(values) ? [...new Set(values.filter(path => catalog.has(path)))] : [];
	return {
		saved: known(stored?.saved),
		recent: known(stored?.recent).slice(0, recentLimit),
		remember: stored?.remember !== false,
	};
}

export function changeLibrary(state, action, path) {
	switch (action) {
		case 'visit':
			if (!path || !state.remember || state.recent[0] === path) return state;
			return { ...state, recent: [path, ...state.recent.filter(item => item !== path)].slice(0, recentLimit) };
		case 'save':
			if (!path || state.saved.includes(path)) return state;
			return { ...state, saved: [path, ...state.saved] };
		case 'remove':
			return { ...state, saved: state.saved.filter(item => item !== path) };
		case 'clear':
			return { ...state, recent: [] };
		case 'remember':
			return { ...state, remember: !state.remember };
		default:
			return state;
	}
}

export function createLibrary(catalog, getStorage = () => window.localStorage) {
	let available = true;
	let state = readLibrary(null, catalog);
	function refresh() {
		if (available) {
			try {
				state = readLibrary(getStorage().getItem(storageKey), catalog);
			} catch {
				available = false;
			}
		}
		return state;
	}
	return {
		refresh,
		get available() { return available; },
		change(action, path) {
			const previous = refresh();
			state = changeLibrary(previous, action, catalog.has(path) ? path : undefined);
			if (available && state !== previous) {
				try {
					getStorage().setItem(storageKey, JSON.stringify(state));
				} catch {
					available = false;
				}
			}
			return state;
		},
	};
}

/**
 * A click or tap outside of what is open closes it, and so does Escape. That Escape goes no further, so a paused run
 * stays paused. Returns how to stop listening.
 */
export function whenLeft(inside: (el: Element) => boolean, close: () => void) {
	const away = (e: PointerEvent) => {
		if (!inside(e.target as Element)) close();
	};
	const escape = (e: KeyboardEvent) => {
		if (e.key !== 'Escape') return;
		e.stopPropagation();
		close();
	};
	window.addEventListener('pointerdown', away);
	window.addEventListener('keydown', escape, { capture: true });
	return () => {
		window.removeEventListener('pointerdown', away);
		window.removeEventListener('keydown', escape, { capture: true });
	};
}

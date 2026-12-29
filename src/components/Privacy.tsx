import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';

/**
 * Privacy opens over the game as one step in the browser's history. Going back, with the phone's Back,
 * Escape or the page's own button, closes it, and the game is still there exactly as it was left.
 */
export function PrivacyLink() {
	const [open, setOpen] = useState(false);
	const [ready, setReady] = useState(false);
	const dialogRef = useRef<HTMLDialogElement>(null);

	useEffect(() => {
		const close = () => {
			setOpen(false);
			setReady(false);
		};
		window.addEventListener('popstate', close);
		return () => window.removeEventListener('popstate', close);
	}, []);

	useEffect(() => {
		const d = dialogRef.current;
		if (open && !d?.open) d?.showModal();
		if (!open && d?.open) d.close();
	}, [open]);

	const show = (e: MouseEvent) => {
		if (e.ctrlKey || e.metaKey || e.shiftKey) return; // the browser opens its own tab or window
		e.preventDefault();
		history.pushState(null, '');
		setOpen(true);
	};

	return (
		<>
			<a href="/privacy.html" onClick={show}>
				Privacy
			</a>
			{createPortal(
				<dialog ref={dialogRef} className={ready ? 'privacy ready' : 'privacy'} aria-label="Privacy" onClose={() => open && history.back()}>
					{open && <iframe src="/privacy.html" title="Privacy" onLoad={() => setReady(true)} />}
				</dialog>,
				document.body,
			)}
		</>
	);
}

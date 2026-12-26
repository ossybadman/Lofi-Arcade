import { useQueryClient } from '@tanstack/react-query';
import { useId, useState, type FormEvent } from 'react';
import { ARCADE_NAME, NAME_RULE, isName } from '../../shared/names';
import { nameKey, pickName, useName } from '../lib/names';

/** A name the way the arcade always writes it: ossy@lofiarcade, with the arcade's part quieter. */
export function Handle({ name }: { name: string }) {
	return (
		<>
			{name}
			<span className="at">@{ARCADE_NAME}</span>
		</>
	);
}

/** The top of the account menu: the player's name, or the field where they pick one. */
export function PlayerName({ player }: { player: string }) {
	const name = useName(player).data;
	const [changing, setChanging] = useState(false);
	if (name === undefined) return null; // still loading, or Sui could not be reached
	if (!name || changing) return <NameForm player={player} name={name} onDone={() => setChanging(false)} />;
	return (
		<div className="player-name">
			<h2>
				<Handle name={name} />
			</h2>
			<button onClick={() => setChanging(true)}>Change</button>
		</div>
	);
}

function NameForm({ player, name, onDone }: { player: string; name: string | null; onDone: () => void }) {
	const queryClient = useQueryClient();
	const id = useId();
	const [typed, setTyped] = useState(name ?? '');
	const [saving, setSaving] = useState(false);
	const [problem, setProblem] = useState('');

	const save = async (e: FormEvent) => {
		e.preventDefault();
		if (typed === name) return onDone();
		if (!isName(typed)) return setProblem(NAME_RULE);
		setSaving(true);
		setProblem('');
		try {
			queryClient.setQueryData(nameKey(player), await pickName(player, typed));
			onDone();
		} catch (err) {
			console.error('Could not save the name', err);
			// the server's own words when it has answered, as it knows what the player can put right
			const { status, message } = err as Error & { status?: number };
			setProblem(status ? message : 'That did not work. Try again in a moment.');
			setSaving(false);
		}
	};

	return (
		<form className="name-form" onSubmit={save} noValidate>
			<label htmlFor={id}>Pick your name</label>
			<div className="name-field">
				<input
					id={id}
					value={typed}
					onChange={(e) => {
						setTyped(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''));
						setProblem('');
					}}
					placeholder="yourname"
					maxLength={15}
					autoFocus={!!name}
					autoComplete="off"
					autoCapitalize="none"
					autoCorrect="off"
					spellCheck={false}
					enterKeyHint="done"
					aria-invalid={!!problem}
					aria-describedby={`${id}-problem`}
				/>
				<span className="at">@{ARCADE_NAME}</span>
			</div>
			<button disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
			<p id={`${id}-problem`} role="alert">
				{problem}
			</p>
		</form>
	);
}

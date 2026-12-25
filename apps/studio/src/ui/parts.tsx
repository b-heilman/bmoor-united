import {useEffect, useState} from 'react';

import {Button, Message} from '@bmoor/viz';

import {describeError} from './api.ts';

export interface PageProps {
	error: unknown;
	setError: (error: unknown) => void;
}

export function ErrorMessage({error}: {error: unknown}) {
	if (!error) {
		return null;
	} else {
		const {message, details} = describeError(error);

		return (
			<Message kind="error">
				{message}
				{details && <pre>{details}</pre>}
			</Message>
		);
	}
}

// asks once more, in the same place
export function RemoveButton(props: {
	label: string;
	isDisabled?: boolean;
	onRemove: () => void;
}) {
	const [isAsking, setAsking] = useState(false);

	useEffect(() => {
		if (isAsking) {
			const timer = setTimeout(() => setAsking(false), 4000);

			return () => clearTimeout(timer);
		} else {
			return undefined;
		}
	}, [isAsking]);

	return (
		<Button
			kind="danger"
			isDisabled={props.isDisabled}
			onClick={() => {
				if (isAsking) {
					props.onRemove();
				}

				setAsking(!isAsking);
			}}
		>
			{isAsking ? 'Click again to remove' : props.label}
		</Button>
	);
}

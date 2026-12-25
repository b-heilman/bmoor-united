import {useId} from 'react';

interface FieldProps {
	label: string;
	isBare?: boolean; // no visible label, for inside of a table
	isDisabled?: boolean;
}

export interface TextFieldProps extends FieldProps {
	value: string;
	onChange: (value: string) => void;
	placeholder?: string;
	error?: string;
	rows?: number; // more than one line
}

export interface SelectOption {
	value: string;
	label?: string;
}

export interface SelectFieldProps extends FieldProps {
	value: string;
	options: (string | SelectOption)[];
	onChange: (value: string) => void;
	empty?: string; // what to call having no value, without it there has to be one
}

export interface CheckFieldProps extends FieldProps {
	value: boolean;
	onChange: (value: boolean) => void;
}

function getClass(kind: string, isBare: boolean): string {
	return 'viz viz-field viz-field-' + kind + (isBare ? ' is-bare' : '');
}

export function TextField(props: TextFieldProps) {
	const id = useId();
	const settings = {
		id,
		value: props.value,
		placeholder: props.placeholder,
		disabled: props.isDisabled,
		spellCheck: false,
		'aria-invalid': !!props.error,
		'aria-describedby': props.error ? id + 'error' : undefined,
	};

	let input = null;
	if (props.rows) {
		input = (
			<textarea
				{...settings}
				rows={props.rows}
				onChange={(event) => props.onChange(event.target.value)}
			/>
		);
	} else {
		input = (
			<input
				{...settings}
				type="text"
				onChange={(event) => props.onChange(event.target.value)}
			/>
		);
	}

	return (
		<div className={getClass('text', props.isBare)}>
			<label htmlFor={id}>{props.label}</label>
			{input}
			{props.error && (
				<span id={id + 'error'} className="viz-error">
					{props.error}
				</span>
			)}
		</div>
	);
}

export function SelectField(props: SelectFieldProps) {
	const id = useId();
	const options = props.options.map((option) => {
		if (typeof option === 'string') {
			return {value: option, label: option};
		} else {
			return {value: option.value, label: option.label || option.value};
		}
	});
	const value = props.value || '';

	// a value that isn't an option anymore should still be visible
	if (value && !options.some((option) => option.value === value)) {
		options.push({value, label: value + ' (unknown)'});
	}

	return (
		<div className={getClass('select', props.isBare)}>
			<label htmlFor={id}>{props.label}</label>
			<select
				id={id}
				value={value}
				disabled={props.isDisabled}
				onChange={(event) => props.onChange(event.target.value)}
			>
				{(props.empty || !value) && (
					<option value="">{props.empty || 'Pick one'}</option>
				)}
				{options.map((option) => (
					<option key={option.value} value={option.value}>
						{option.label}
					</option>
				))}
			</select>
		</div>
	);
}

export function CheckField(props: CheckFieldProps) {
	const id = useId();

	return (
		<div className={getClass('check', props.isBare)}>
			<input
				id={id}
				type="checkbox"
				checked={!!props.value}
				disabled={props.isDisabled}
				onChange={(event) => props.onChange(event.target.checked)}
			/>
			<label htmlFor={id}>{props.label}</label>
		</div>
	);
}

import type {ReactNode} from 'react';

import {toStyle} from './style.ts';

export interface ButtonProps {
	children: ReactNode;
	onClick: () => void;
	kind?: 'normal' | 'primary' | 'danger' | 'quiet';
	label?: string; // for when the content is only a symbol
	isDisabled?: boolean;
}

export interface PanelProps {
	children: ReactNode;
	title?: string;
	actions?: ReactNode;
	hasPadding?: boolean; // on by default, a canvas wants it off
}

export interface SplitProps {
	children: ReactNode;
	side: ReactNode;
	sideWidth?: string;
}

export interface TabsProps {
	label: string;
	tabs: {ref: string; label: string}[];
	value: string;
	onChange: (ref: string) => void;
}

export interface MessageProps {
	children: ReactNode;
	kind?: 'info' | 'warning' | 'error';
}

const icons = {
	info: 'i',
	warning: '!',
	error: '×',
};

export function Button(props: ButtonProps) {
	return (
		<button
			type="button"
			className={'viz viz-button is-' + (props.kind || 'normal')}
			aria-label={props.label}
			disabled={props.isDisabled}
			onClick={props.onClick}
		>
			{props.children}
		</button>
	);
}

export function Panel(props: PanelProps) {
	const isTight = props.hasPadding === false;

	return (
		<section className="viz viz-panel">
			{(props.title || props.actions) && (
				<header>
					<h2>{props.title}</h2>
					<div className="viz-actions">{props.actions}</div>
				</header>
			)}
			<div className={'viz-panel-body' + (isTight ? ' is-tight' : '')}>
				{props.children}
			</div>
		</section>
	);
}

// the main content with something beside it, under each other on a small screen
export function Split(props: SplitProps) {
	return (
		<div
			className="viz viz-split"
			style={toStyle({'--viz-side': props.sideWidth || '360px'})}
		>
			<div>{props.children}</div>
			<div>{props.side}</div>
		</div>
	);
}

export function Tabs(props: TabsProps) {
	return (
		<nav className="viz viz-tabs" aria-label={props.label}>
			{props.tabs.map((tab) => (
				<button
					key={tab.ref}
					type="button"
					aria-current={tab.ref === props.value ? 'page' : undefined}
					onClick={() => props.onChange(tab.ref)}
				>
					{tab.label}
				</button>
			))}
		</nav>
	);
}

export function Message(props: MessageProps) {
	const kind = props.kind || 'info';

	return (
		<div
			className={'viz viz-message is-' + kind}
			role={kind === 'error' ? 'alert' : 'status'}
		>
			<span aria-hidden="true">{icons[kind]}</span>
			<div>{props.children}</div>
		</div>
	);
}

import type {ReactNode} from 'react';

export interface TableColumn<RowT> {
	ref: string;
	label: string;
	render: (row: RowT) => ReactNode;
	isNumber?: boolean;
}

export interface TableProps<RowT> {
	label: string;
	columns: TableColumn<RowT>[];
	rows: RowT[];
	getKey: (row: RowT) => string;
	selected?: string;
	onSelect?: (key: string) => void;
	empty?: string; // what to say without rows
}

export function Table<RowT>(props: TableProps<RowT>) {
	const canSelect = !!props.onSelect;

	return (
		<div className="viz viz-table">
			<table aria-label={props.label}>
				<thead>
					<tr>
						{props.columns.map((column) => (
							<th
								key={column.ref}
								scope="col"
								className={column.isNumber ? 'is-number' : undefined}
							>
								{column.label}
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{props.rows.map((row) => {
						const key = props.getKey(row);

						return (
							<tr
								key={key}
								className={canSelect ? 'can-select' : undefined}
								aria-selected={
									canSelect ? key === props.selected : undefined
								}
								tabIndex={canSelect ? 0 : undefined}
								onClick={() => {
									if (canSelect) {
										props.onSelect(key);
									}
								}}
								onKeyDown={(event) => {
									if (canSelect && event.key === 'Enter') {
										props.onSelect(key);
									}
								}}
							>
								{props.columns.map((column) => (
									<td
										key={column.ref}
										className={column.isNumber ? 'is-number' : undefined}
									>
										{column.render(row)}
									</td>
								))}
							</tr>
						);
					})}
				</tbody>
			</table>
			{!props.rows.length && (
				<p className="viz-empty">{props.empty || 'Nothing here yet'}</p>
			)}
		</div>
	);
}

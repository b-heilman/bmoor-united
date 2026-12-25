import {useMemo} from 'react';

import type {FeatureReference, NodeType} from '@bmoor/graph';
import type {
	GraphComputeJSON,
	IntervalReference,
} from '@bmoor/graph-compute';
import {toStyle} from '@bmoor/viz';

import {
	buildFeatureGrid,
	formatValue,
	getIntervals,
	getShade,
} from './diagram.ts';

export interface FeatureTableProps {
	data: GraphComputeJSON;
	feature: FeatureReference;
	type?: NodeType; // only these
	selected?: string;
	interval?: IntervalReference;
	onPick?: (node: string, interval: IntervalReference) => void;
}

// nodes down, intervals across.  Darker is more, but the number is always there
export function FeatureTable(props: FeatureTableProps) {
	const {data, feature, type} = props;
	const intervals = getIntervals(data).filter(
		({ref}) => ref in data.sections,
	);
	const grid = useMemo(
		() => buildFeatureGrid(data, feature, type),
		[data, feature, type],
	);

	if (!grid.rows.length) {
		return <p className="viz viz-empty">Nothing has this feature</p>;
	} else {
		return (
			<div className="viz viz-table viz-features">
				<table aria-label={feature + ' over time'}>
					<thead>
						<tr>
							<th scope="col">Node</th>
							{intervals.map((interval) => (
								<th
									key={interval.ref}
									scope="col"
									className="is-number"
									aria-current={
										interval.ref === props.interval ? 'true' : undefined
									}
								>
									{interval.label}
								</th>
							))}
						</tr>
					</thead>
					<tbody>
						{grid.rows.map((row) => (
							<tr key={row.ref} aria-selected={row.ref === props.selected}>
								<th scope="row">{row.ref}</th>
								{intervals.map((interval, i) => {
									const values = row.values[i];
									const shade = getShade(grid, values);

									return (
										<td
											key={interval.ref}
											className={
												'is-number' + (shade === null ? '' : ' is-shaded')
											}
											style={toStyle({'--viz-shade': shade + '%'})}
										>
											<button
												type="button"
												title={`${row.ref}, ${interval.label}`}
												onClick={() => {
													if (props.onPick) {
														props.onPick(row.ref, interval.ref);
													}
												}}
											>
												{values.map(formatValue).join(', ') || '–'}
											</button>
										</td>
									);
								})}
							</tr>
						))}
					</tbody>
				</table>
				{Number.isFinite(grid.min) && grid.min !== grid.max && (
					<div className="viz-scale">
						<span>{formatValue(grid.min)}</span>
						<i />
						<span>{formatValue(grid.max)}</span>
					</div>
				)}
			</div>
		);
	}
}

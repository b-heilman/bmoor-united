import {ComputeUnknownInterval} from '@bmoor/compute';
import {Context} from '@bmoor/context';
import {NodeReference, load as loadSection} from '@bmoor/graph';
import {OrderedMap} from '@bmoor/index';

import type {GraphComputeDatumInterface} from './datum.interface.ts';
import {GraphComputeDatum} from './datum.ts';
import type {
	GraphComputeInterface,
	GraphComputeJSON,
	GraphComputeSelector,
} from './graph.interface.ts';
import {GraphComputeSection} from './graph/section.ts';
import type {
	IntervalInterface,
	IntervalReference,
} from './interval.interface.ts';
import {Interval} from './interval.ts';

export class GraphCompute implements GraphComputeInterface<
	GraphComputeDatumInterface<GraphComputeSelector>,
	GraphComputeSelector
> {
	sections: OrderedMap<
		IntervalReference,
		GraphComputeSection<
			GraphComputeDatumInterface<GraphComputeSelector>,
			GraphComputeSelector
		>
	>;
	intervals: Map<IntervalReference, IntervalInterface>;

	constructor() {
		this.sections = new OrderedMap<
			IntervalReference,
			GraphComputeSection<
				GraphComputeDatumInterface<GraphComputeSelector>,
				GraphComputeSelector
			>
		>();
		this.intervals = new Map<IntervalReference, IntervalInterface>();
	}

	hasInterval(intervalRef: IntervalReference) {
		return this.intervals.has(intervalRef);
	}

	addInterval(interval: IntervalInterface) {
		this.intervals.set(interval.ref, interval);
	}

	getInterval(intervalRef: IntervalReference): IntervalInterface {
		const rtn = this.intervals.get(intervalRef);

		if (!rtn) {
			throw new ComputeUnknownInterval('unknown interval: ' + intervalRef);
		}

		return rtn;
	}

	hasSection(interval: IntervalInterface) {
		return this.sections.has(interval.ref);
	}

	addSection(
		section: GraphComputeSection<
			GraphComputeDatumInterface<GraphComputeSelector>,
			GraphComputeSelector
		>,
	) {
		if (!this.hasInterval(section.interval.ref)) {
			this.addInterval(section.interval);
		}

		this.sections.set(section.interval.ref, section);

		// range and offset walk the tags, so rows can't be allowed to decide the order
		this.sections.setTagOrder(
			Array.from(this.sections.index.keys()).sort(
				(a, b) => this.getInterval(a).order - this.getInterval(b).order,
			),
		);
	}

	getSection(interval: IntervalInterface) {
		let section = this.sections.get(interval.ref);

		if (!section) {
			section = new GraphComputeSection<
				GraphComputeDatumInterface<GraphComputeSelector>,
				GraphComputeSelector
			>((node) => new GraphComputeDatum(node, section, this));

			section.setInterval(interval, this);

			this.addSection(section);
		}

		return section;
	}

	getDatum(
		ref: NodeReference,
		interval: IntervalInterface | IntervalReference,
	): GraphComputeDatumInterface<GraphComputeSelector> {
		if (typeof interval === 'string') {
			interval = this.getInterval(interval);
		}

		return this.getSection(interval).getDatum(ref);
	}

	//getGraphSeries(start: Interval, stop: Interval): Graph[] {
	//	return Array.from(
	//		this.sections.getBetween(start.ref, stop.ref).values(),
	//	);
	//}

	// runs a select as if the base was in another section
	selectSection(
		section: GraphComputeSection<
			GraphComputeDatumInterface<GraphComputeSelector>,
			GraphComputeSelector
		>,
		base: GraphComputeDatumInterface<GraphComputeSelector>,
		selector: GraphComputeSelector,
	): GraphComputeDatumInterface<GraphComputeSelector>[] {
		// a copy, the selector gets reused for other datums
		const select = Object.assign({}, selector, {
			across: null,
			interval: null,
		});

		if (!base) {
			return section.select(null, select);
		} else if (section.getNode(base.getReference())) {
			return section.select(section.getDatum(base.getReference()), select);
		} else if (select.root) {
			return section.select(section.getDatum(section.root.ref), select);
		} else {
			// nothing to start from, they weren't around for this interval
			return [];
		}
	}

	select(
		base: GraphComputeDatumInterface<GraphComputeSelector>,
		selector: GraphComputeSelector,
	): GraphComputeDatumInterface<GraphComputeSelector>[] {
		if (selector.across) {
			return this.sections.tags.flatMap((ref) =>
				this.selectSection(this.sections.get(ref), base, selector),
			);
		} else if (selector.interval) {
			const interval =
				typeof selector.interval === 'string'
					? this.getInterval(selector.interval)
					: selector.interval;

			return this.selectSection(this.getSection(interval), base, selector);
		} else {
			return <GraphComputeDatumInterface<GraphComputeSelector>[]>(
				base.select(selector)
			);
		}
	}

	range(
		base: GraphComputeDatumInterface<GraphComputeSelector>,
		range: number,
		strict = false,
	): GraphComputeDatumInterface<GraphComputeSelector>[] {
		const ref = base.getReference();
		const rtn = [];

		if (strict) {
			const offset = base.graph.interval.ref;
			const begin = this.sections.getTagOffset(offset, 1 - range, true);

			for (const section of this.sections
				.getBetween(offset, begin)
				.values()) {
				if (section.getNode(ref)) {
					rtn.push(section.getDatum(ref));
				}
			}
		} else {
			// nodes can skip intervals, so go back until there's enough of them
			let cur = base.graph.interval.ref;

			while (cur && rtn.length < range) {
				const section = this.sections.get(cur);

				if (section.getNode(ref)) {
					rtn.push(section.getDatum(ref));
				}

				cur = this.sections.getPrevTag(cur);
			}
		}

		if (strict && rtn.length !== range) {
			throw new Error(
				`not able to range (${base.getReference()}, ${base.graph.interval.ref}, ${range}, ${rtn.length})`,
			);
		}

		return rtn;
	}

	offset(
		base: GraphComputeDatumInterface<GraphComputeSelector>,
		offset: number,
		strict = false,
	): GraphComputeDatumInterface<GraphComputeSelector> {
		const newIntervalRef = this.sections.getTagOffset(
			base.graph.interval.ref,
			-offset,
			!strict,
		);

		const ref = base.getReference();

		if (strict) {
			const section = this.sections.get(newIntervalRef);

			if (!section || !section.getNode(ref)) {
				throw new Error(
					`not able to offset (${ref}, ${base.graph.interval.ref}, ${offset}, ${newIntervalRef})`,
				);
			}

			return section.getDatum(ref);
		} else {
			// nodes can skip intervals, so use the last one they were in before that
			let cur = newIntervalRef;
			while (cur && !this.sections.get(cur).getNode(ref)) {
				cur = this.sections.getPrevTag(cur);
			}

			if (!cur) {
				// nothing that far back, the earliest they have is the best I can do
				cur = newIntervalRef;
				while (!this.sections.get(cur).getNode(ref)) {
					cur = this.sections.getNextTag(cur);
				}
			}

			return this.sections.get(cur).getDatum(ref);
		}
	}
	/*
	intervalSelect(
		datum: GraphDatum,
		interval: Interval,
		strict = false,
	): GraphDatum {
		let graph = this.sections.get(interval.ref);
		let node = graph.getNode(datum.node.ref);

		if (strict && !node) {
			throw new Error(
				'strict: could not interval select ' +
					datum.node.ref +
					' in interval ' +
					interval.ref,
			);
		} else {
			let cur = this.sections.getPrevTag(interval.ref);
			while (cur && !node) {
				graph = this.sections.get(cur);
				node = graph.getNode(datum.node.ref);

				cur = this.sections.getPrevTag(cur);
			}

			if (!node) {
				throw new Error(
					'relaxed: could not interval select ' +
						datum.node.ref +
						' in interval ' +
						interval.ref,
				);
			}
		}

		return new GraphDatum(node, graph);
	}
	*/

	toJSON(): GraphComputeJSON {
		const intervals = [];
		const sections = {};

		for (const intervalRef of this.sections.tags) {
			const interval = this.intervals.get(intervalRef);
			const graph = this.sections.get(intervalRef);

			intervals.push(interval.toJSON());
			sections[intervalRef] = graph.toJSON();
		}

		return {
			intervals,
			sections,
		};
	}
}

export function dump(graph: GraphCompute): GraphComputeJSON {
	return graph.toJSON();
}

export function load(
	ctx: Context,
	schema: GraphComputeJSON,
): GraphCompute {
	const graph = new GraphCompute();

	const intervals = [];
	for (const input of schema.intervals) {
		intervals.push(new Interval(input.ref, input.order, input.label));
	}

	for (const interval of intervals) {
		graph.addInterval(interval);
	}

	for (const interval of intervals) {
		const graphInput = schema.sections[interval.ref];
		const section: GraphComputeSection<
			GraphComputeDatumInterface<GraphComputeSelector>,
			GraphComputeSelector
		> = loadSection(
			ctx,
			graphInput,
			(root) =>
				new GraphComputeSection<
					GraphComputeDatumInterface<GraphComputeSelector>,
					GraphComputeSelector
				>((node) => new GraphComputeDatum(node, section, graph), root),
		);

		section.setInterval(graph.getInterval(interval.ref), graph);

		graph.addSection(section);
	}

	return graph;
}

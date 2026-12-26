'use strict';

const layout = require( './map-layout.json' );
const { buildGraph, rankSuggestions } = require( './graph.js' );

module.exports = {
	SimMap: require( './SimMap.vue' ),
	rankSuggestions,

	/**
	 * @param {Object[]} sims Each with `id`, `name` and `file`.
	 * @param {Array[]} connections Pairs of simulation IDs.
	 * @return {{nodes: Object[], edges: Object[]}}
	 */
	buildGraph: ( sims, connections ) => buildGraph( sims, connections, layout )
};

'use strict';

/**
 * Positions for the simulation network diagram.
 *
 * Simulations carry no coordinates of their own, so positions are derived from
 * the links between them using a Fruchterman-Reingold force simulation. Starting
 * positions come from a hash of each simulation's name rather than a random
 * number generator, so the same data always draws the same diagram.
 */

/** Keep nodes and their labels clear of the edge of the viewBox. */
const PADDING = 24;

/**
 * FNV-1a hash of a string, normalised to 0..1.
 *
 * @param {string} text
 * @return {number}
 */
/* eslint-disable no-bitwise -- a hash is bit twiddling by definition */
function hashUnit( text ) {
	let hash = 2166136261;

	for ( let i = 0; i < text.length; i++ ) {
		hash ^= text.charCodeAt( i );
		hash = Math.imul( hash, 16777619 );
	}

	return ( hash >>> 0 ) / 4294967295;
}
/* eslint-enable no-bitwise */

/**
 * Lay simulations out inside a box.
 *
 * @param {Object[]} sims
 * @param {Array[]} connections Pairs of simulation IDs.
 * @param {number} width
 * @param {number} height
 * @return {Object} Simulation ID to `{ x, y }`.
 */
function computeLayout( sims, connections, width, height ) {
	const positions = {};
	const count = sims.length;

	if ( !count ) {
		return positions;
	}

	// Spread the nodes around a circle to begin with, nudged outwards by a hash
	// of the name. A perfect circle leaves the simulation with no asymmetry to
	// pull apart, and it settles far more slowly.
	sims.forEach( ( sim, index ) => {
		const angle = ( index / count ) * Math.PI * 2;
		const radius = ( 0.25 + 0.2 * hashUnit( sim.name ) ) * Math.min( width, height );

		positions[ sim.id ] = {
			x: width / 2 + Math.cos( angle ) * radius,
			y: height / 2 + Math.sin( angle ) * radius
		};
	} );

	// Repulsion is O(n^2) per pass, so spend fewer passes on bigger graphs.
	const iterations = Math.max( 60, Math.min( 300, Math.round( 6000 / count ) ) );
	const ideal = Math.sqrt( ( width * height ) / count );
	const cooling = Math.min( width, height ) / 10 / ( iterations + 1 );
	let temperature = Math.min( width, height ) / 10;

	for ( let pass = 0; pass < iterations; pass++ ) {
		const displacement = {};
		sims.forEach( ( sim ) => {
			displacement[ sim.id ] = { x: 0, y: 0 };
		} );

		// Every node pushes every other node away.
		for ( let i = 0; i < count; i++ ) {
			for ( let j = i + 1; j < count; j++ ) {
				const a = sims[ i ].id;
				const b = sims[ j ].id;
				const dx = positions[ a ].x - positions[ b ].x;
				const dy = positions[ a ].y - positions[ b ].y;
				const distance = Math.sqrt( dx * dx + dy * dy ) || 0.01;
				const force = ( ideal * ideal ) / distance;

				displacement[ a ].x += ( dx / distance ) * force;
				displacement[ a ].y += ( dy / distance ) * force;
				displacement[ b ].x -= ( dx / distance ) * force;
				displacement[ b ].y -= ( dy / distance ) * force;
			}
		}

		// Linked nodes pull towards each other.
		connections.forEach( ( pair ) => {
			const [ a, b ] = pair;
			if ( !positions[ a ] || !positions[ b ] ) {
				return;
			}

			const dx = positions[ a ].x - positions[ b ].x;
			const dy = positions[ a ].y - positions[ b ].y;
			const distance = Math.sqrt( dx * dx + dy * dy ) || 0.01;
			const force = ( distance * distance ) / ideal;

			displacement[ a ].x -= ( dx / distance ) * force;
			displacement[ a ].y -= ( dy / distance ) * force;
			displacement[ b ].x += ( dx / distance ) * force;
			displacement[ b ].y += ( dy / distance ) * force;
		} );

		// Move each node, but never further than the current temperature.
		const limit = temperature;
		sims.forEach( ( sim ) => {
			const move = displacement[ sim.id ];
			const length = Math.sqrt( move.x * move.x + move.y * move.y ) || 0.01;
			const position = positions[ sim.id ];

			position.x += ( move.x / length ) * Math.min( length, limit );
			position.y += ( move.y / length ) * Math.min( length, limit );
			position.x = Math.max( PADDING, Math.min( width - PADDING, position.x ) );
			position.y = Math.max( PADDING, Math.min( height - PADDING, position.y ) );
		} );

		temperature -= cooling;
	}

	return positions;
}

module.exports = { computeLayout };

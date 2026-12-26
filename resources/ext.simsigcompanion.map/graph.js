'use strict';

/**
 * Turns simulations, links and map-layout.json into something drawable.
 *
 * Positions are keyed by the simulation's dataset filename. Anything without a
 * position is left off the map, along with its links.
 */

/** Longest name that fits a box on one line with room to spare. */
const ONE_LINE = 13;

/**
 * Break a long name over two lines, as evenly as possible.
 *
 * @param {string} name
 * @return {string[]}
 */
function splitName( name ) {
	if ( name.length <= ONE_LINE ) {
		return [ name ];
	}

	const words = name.split( ' ' );
	let best = [ name ];
	let shortest = name.length;

	for ( let i = 1; i < words.length; i++ ) {
		const lines = [ words.slice( 0, i ).join( ' ' ), words.slice( i ).join( ' ' ) ];
		const longest = Math.max( lines[ 0 ].length, lines[ 1 ].length );

		if ( longest < shortest ) {
			shortest = longest;
			best = lines;
		}
	}

	return best;
}

/**
 * @param {Object[]} sims Each with `id`, `name` and `file`.
 * @param {Array[]} connections Pairs of simulation IDs.
 * @param {Object} layout Contents of map-layout.json.
 * @return {{nodes: Object[], edges: Object[]}}
 */
function buildGraph( sims, connections, layout ) {
	const byId = new Map();

	sims.forEach( ( sim ) => {
		if ( !Object.prototype.hasOwnProperty.call( layout.sims, sim.file ) ) {
			return;
		}

		const { x, y } = layout.sims[ sim.file ];
		byId.set( sim.id, {
			id: sim.id,
			name: sim.name,
			file: sim.file,
			x,
			y,
			lines: splitName( sim.name ),
			links: []
		} );
	} );

	const edges = [];
	connections.forEach( ( pair ) => {
		const a = byId.get( pair[ 0 ] );
		const b = byId.get( pair[ 1 ] );
		if ( !a || !b ) {
			return;
		}

		a.links.push( b.id );
		b.links.push( a.id );

		// The database orders each pair by ID, so a bend may be listed either way.
		const bend = layout.bends[ a.file + '>' + b.file ] ||
			( layout.bends[ b.file + '>' + a.file ] || [] ).slice().reverse();

		edges.push( {
			key: a.id + '-' + b.id,
			a: a.id,
			b: b.id,
			path: 'M' + [ [ a.x, a.y ], ...bend, [ b.x, b.y ] ]
				.map( ( point ) => point.join( ' ' ) ).join( 'L' )
		} );
	} );

	// Top to bottom, so tabbing through the map follows what is on screen.
	const nodes = [ ...byId.values() ].sort( ( a, b ) => a.y - b.y || a.x - b.x );

	return { nodes, edges };
}

/**
 * Simulations not held yet, by how many held ones they link to.
 *
 * @param {Object[]} nodes From buildGraph().
 * @param {Set<number>} heldIds Simulations that are owned or free.
 * @return {Object[]} `{ id, name, count }`, best first.
 */
function rankSuggestions( nodes, heldIds ) {
	return nodes
		.filter( ( node ) => !heldIds.has( node.id ) )
		.map( ( node ) => ( {
			id: node.id,
			name: node.name,
			count: node.links.filter( ( id ) => heldIds.has( id ) ).length
		} ) )
		.filter( ( item ) => item.count )
		.sort( ( a, b ) => b.count - a.count || a.name.localeCompare( b.name ) );
}

/**
 * @param {Object[]} nodes From buildGraph().
 * @param {string} text
 * @param {boolean} loose Accept a partial name.
 * @return {Object|null}
 */
function findNode( nodes, text, loose ) {
	const wanted = text.trim().toLowerCase();
	if ( !wanted ) {
		return null;
	}

	const match = ( test ) => nodes.find( ( node ) => test( node.name.toLowerCase() ) );

	return match( ( name ) => name === wanted ) ||
		( loose && (
			match( ( name ) => name.startsWith( wanted ) ) ||
			match( ( name ) => name.includes( wanted ) )
		) ) ||
		null;
}

module.exports = { buildGraph, rankSuggestions, findNode };

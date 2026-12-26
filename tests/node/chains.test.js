'use strict';

const test = require( 'node:test' );
const assert = require( 'node:assert' );
const { chainLimit, suggestChains } =
	require( '../../resources/ext.simsigcompanion.gamebuilder/chains.js' );

/**
 * @param {string} regions One character per simulation; IDs count from 1.
 * @return {Object} Simulations keyed by ID.
 */
function makeSims( regions ) {
	const sims = {};
	[ ...regions ].forEach( ( region, i ) => {
		sims[ i + 1 ] = { id: i + 1, name: 'Sim ' + ( i + 1 ), region, boxes: 1 };
	} );
	return sims;
}

const idsOf = ( sims ) => Object.keys( sims ).map( Number );
const membersOf = ( chains ) => chains.map( ( c ) => c.members.slice().sort( ( a, b ) => a - b ) );

/**
 * Every simulation is suggested, no chain is too long, and all chains link up.
 *
 * @param {Object[]} chains
 * @param {number[]} ids
 * @param {Array[]} links
 * @param {number} limit
 */
function assertSound( chains, ids, links, limit ) {
	assert.deepStrictEqual(
		[ ...new Set( chains.flatMap( ( c ) => c.members ) ) ].sort( ( a, b ) => a - b ), ids
	);
	chains.forEach( ( { host, clients, members } ) => {
		assert.ok( members.length >= 2 && members.length <= limit, members.join() );
		assert.deepStrictEqual( [ host, ...clients ].sort(), members.slice().sort() );
		const reached = new Set( [ members[ 0 ] ] );
		members.forEach( () => links.forEach( ( [ a, b ] ) => {
			const inChain = members.includes( a ) && members.includes( b );
			if ( inChain && ( reached.has( a ) || reached.has( b ) ) ) {
				reached.add( a ).add( b );
			}
		} ) );
		assert.strictEqual( reached.size, members.length );
	} );
}

test( 'one simulation per player, but never fewer than three', () => {
	assert.deepStrictEqual( [ 0, 1, 3, 4, 8 ].map( chainLimit ), [ 3, 3, 3, 4, 8 ] );
} );

test( 'a long chain is split without leaving anything out', () => {
	const sims = makeSims( 'AAAAAAA' );
	const links = [ [ 1, 2 ], [ 2, 3 ], [ 3, 4 ], [ 4, 5 ], [ 5, 6 ], [ 6, 7 ] ];
	const chains = suggestChains( idsOf( sims ), links, sims, 3 );
	assertSound( chains, idsOf( sims ), links, 3 );
} );

test( 'chains keep to one region where they can', () => {
	const sims = makeSims( 'AABB' );
	const links = [ [ 1, 2 ], [ 2, 3 ], [ 3, 4 ] ];
	const chains = suggestChains( idsOf( sims ), links, sims, 4 );
	assert.deepStrictEqual( membersOf( chains ), [ [ 1, 2 ], [ 3, 4 ] ] );
	assert.deepStrictEqual( chains.map( ( c ) => c.region ), [ 'A', 'B' ] );
} );

test( 'a simulation alone in its region joins a neighbouring chain', () => {
	const sims = makeSims( 'AAB' );
	const links = [ [ 1, 2 ], [ 2, 3 ] ];
	assert.deepStrictEqual(
		membersOf( suggestChains( idsOf( sims ), links, sims, 3 ) ), [ [ 1, 2, 3 ] ]
	);
} );

test( 'a chain is filed under the region most of it is in', () => {
	const sims = makeSims( 'ABBB' );
	const links = [ [ 1, 2 ], [ 2, 3 ], [ 3, 4 ] ];
	const chain = suggestChains( idsOf( sims ), links, sims, 3 )
		.find( ( c ) => c.members.includes( 1 ) );
	assert.strictEqual( chain.region, 'B' );
} );

test( 'spokes around one hub each get a suggestion within the limit', () => {
	const sims = makeSims( 'AAAAAA' );
	const links = [ [ 1, 2 ], [ 1, 3 ], [ 1, 4 ], [ 1, 5 ], [ 1, 6 ] ];
	assertSound( suggestChains( idsOf( sims ), links, sims, 3 ), idsOf( sims ), links, 3 );
} );

test( 'simulations with no links or no region are handled', () => {
	const sims = makeSims( 'AAA' );
	sims[ 1 ].region = sims[ 2 ].region = '';
	const chains = suggestChains( [ 1, 2, 3 ], [ [ 1, 2 ] ], sims, 3 );
	assert.deepStrictEqual( membersOf( chains ), [ [ 1, 2 ] ] );
	assert.deepStrictEqual( suggestChains( [], [], {}, 3 ), [] );
} );

'use strict';

const test = require( 'node:test' );
const assert = require( 'node:assert' );
const layout = require( '../../resources/ext.simsigcompanion.map/map-layout.json' );
const { buildGraph, rankSuggestions, findNode } =
	require( '../../resources/ext.simsigcompanion.map/graph.js' );

const small = {
	sims: { a: { x: 0, y: 0 }, b: { x: 10, y: 0 }, c: { x: 0, y: 10 } },
	bends: { 'b>a': [ [ 7, 1 ], [ 3, 1 ] ] }
};
const sims = [
	{ id: 1, name: 'Crewe', file: 'a' },
	{ id: 2, name: 'Rugby SCC North', file: 'b' },
	{ id: 3, name: 'North Crewe', file: 'c' },
	{ id: 4, name: 'Portsmouth', file: 'portsmouth' },
	{ id: 5, name: 'Odd', file: 'constructor' }
];
const links = [ [ 1, 2 ], [ 1, 3 ], [ 1, 4 ], [ 3, 99 ] ];

test( 'layout file is consistent', () => {
	const places = Object.values( layout.sims ).map( ( p ) => p.x + ',' + p.y );
	assert.ok( places.length > 0 );
	assert.strictEqual( new Set( places ).size, places.length );

	Object.keys( layout.bends ).forEach( ( key ) => {
		const ends = key.split( '>' );
		assert.strictEqual( ends.length, 2 );
		ends.forEach( ( file ) => assert.ok( layout.sims[ file ], file ) );
	} );
} );

test( 'simulations without a position are skipped with their links', () => {
	const { nodes, edges } = buildGraph( sims, links, small );
	assert.deepStrictEqual( nodes.map( ( n ) => n.id ), [ 1, 2, 3 ] );
	assert.deepStrictEqual( edges.map( ( e ) => e.key ), [ '1-2', '1-3' ] );
	assert.deepStrictEqual( nodes[ 0 ].links, [ 2, 3 ] );
	assert.deepStrictEqual( nodes[ 1 ].lines, [ 'Rugby', 'SCC North' ] );
} );

test( 'bends follow the direction of the link', () => {
	const path = ( pair ) => buildGraph( sims, [ pair ], small ).edges[ 0 ].path;
	assert.strictEqual( path( [ 1, 2 ] ), 'M0 0L3 1L7 1L10 0' );
	assert.strictEqual( path( [ 2, 1 ] ), 'M10 0L7 1L3 1L0 0' );
} );

test( 'suggestions are ranked by links to held simulations', () => {
	const nodes = [
		{ id: 1, name: 'Held', links: [ 2, 3, 4 ] },
		{ id: 2, name: 'Zed', links: [ 1, 5 ] },
		{ id: 3, name: 'Beta', links: [ 1 ] },
		{ id: 4, name: 'Alpha', links: [ 1 ] },
		{ id: 5, name: 'Free', links: [ 2 ] },
		{ id: 6, name: 'Alone', links: [] }
	];
	assert.deepStrictEqual(
		rankSuggestions( nodes, new Set( [ 1, 5 ] ) ).map( ( s ) => [ s.name, s.count ] ),
		[ [ 'Zed', 2 ], [ 'Alpha', 1 ], [ 'Beta', 1 ] ]
	);
} );

test( 'search prefers exact, then prefix, then partial names', () => {
	const { nodes } = buildGraph( sims, links, small );
	assert.strictEqual( findNode( nodes, ' crewe ', false ).id, 1 );
	assert.strictEqual( findNode( nodes, 'nor', false ), null );
	assert.strictEqual( findNode( nodes, 'nor', true ).id, 3 );
	assert.strictEqual( findNode( nodes, 'scc n', true ).id, 2 );
	assert.strictEqual( findNode( nodes, ' ', true ), null );
} );

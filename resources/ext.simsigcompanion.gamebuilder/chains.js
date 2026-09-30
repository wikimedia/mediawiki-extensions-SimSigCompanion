'use strict';

/**
 * Chain maths for Special:SimSigGameBuilder.
 *
 * A chain is a group of connected simulations a set of players can actually run
 * together. Ownership on its own is not enough: a simulation can only be used if
 * at least one of the selected players who owns it is also able to host, so
 * ownership and hostability are always resolved together.
 */

/**
 * Work out what the selected players can collectively bring to a session.
 *
 * A player who cannot host still contributes the simulations they own, as long
 * as a co-owner who can host is also selected.
 *
 * @param {Object[]} players Every selectable player.
 * @param {Set<number>} selectedIds IDs of the players currently selected.
 * @return {Object} Resolved `selected`, `ownSets`, `owned`, `hostable` and `unhostable`.
 */
function resolveOwnership( players, selectedIds ) {
	const selected = players.filter( ( player ) => selectedIds.has( player.id ) );
	const ownSets = new Map( selected.map( ( player ) => [ player.id, new Set( player.owns ) ] ) );

	const owned = new Set();
	selected.forEach( ( player ) => {
		player.owns.forEach( ( simId ) => owned.add( simId ) );
	} );

	const hostable = new Set();
	const unhostable = [];

	owned.forEach( ( simId ) => {
		const canBeHosted = selected.some(
			( player ) => player.canHost && ownSets.get( player.id ).has( simId )
		);

		if ( canBeHosted ) {
			hostable.add( simId );
		} else {
			unhostable.push( simId );
		}
	} );

	return { selected, ownSets, owned, hostable, unhostable };
}

/**
 * Build an adjacency map covering only the given simulations.
 *
 * @param {number[]|Set<number>} simIds
 * @param {Array[]} connections Pairs of simulation IDs.
 * @return {Map<number, number[]>}
 */
function buildAdjacency( simIds, connections ) {
	const included = simIds instanceof Set ? simIds : new Set( simIds );
	const adjacency = new Map();

	included.forEach( ( simId ) => adjacency.set( simId, [] ) );

	connections.forEach( ( pair ) => {
		const [ a, b ] = pair;
		if ( included.has( a ) && included.has( b ) ) {
			adjacency.get( a ).push( b );
			adjacency.get( b ).push( a );
		}
	} );

	return adjacency;
}

/**
 * Group hostable simulations into chains.
 *
 * Each chain is a connected group of two or more simulations. The busiest
 * simulation in the group is nominated as host — most connections first, then
 * most workstations, then alphabetically, so the same input always produces the
 * same host rather than whichever one the traversal happened to reach first.
 * Anything with no connected neighbour is returned separately.
 *
 * @param {number[]} hostableIds Simulations at least one selected owner can host.
 * @param {Array[]} connections Pairs of simulation IDs.
 * @param {Object} simsById Simulations keyed by ID.
 * @return {{chains: Object[], standalone: number[]}}
 */
function computeChains( hostableIds, connections, simsById ) {
	const adjacency = buildAdjacency( hostableIds, connections );
	const seen = new Set();
	const chains = [];
	const standalone = [];

	hostableIds.forEach( ( startId ) => {
		if ( seen.has( startId ) ) {
			return;
		}

		const stack = [ startId ];
		const members = [];
		seen.add( startId );

		while ( stack.length ) {
			const current = stack.pop();
			members.push( current );

			adjacency.get( current ).forEach( ( neighbour ) => {
				if ( !seen.has( neighbour ) ) {
					seen.add( neighbour );
					stack.push( neighbour );
				}
			} );
		}

		if ( members.length < 2 ) {
			standalone.push( startId );
			return;
		}

		const ranked = members.slice().sort( ( a, b ) => (
			adjacency.get( b ).length - adjacency.get( a ).length ||
			simsById[ b ].boxes - simsById[ a ].boxes ||
			simsById[ a ].name.localeCompare( simsById[ b ].name )
		) );

		chains.push( {
			host: ranked[ 0 ],
			clients: ranked.slice( 1 ),
			members: members
		} );
	} );

	return { chains, standalone };
}

module.exports = { resolveOwnership, buildAdjacency, computeChains };

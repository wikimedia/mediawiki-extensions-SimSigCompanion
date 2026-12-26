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
 * Choose which simulation in a chain should be host.
 *
 * The busiest one is nominated: most connections within the chain first, then
 * most workstations, then alphabetically, so the same input always produces the
 * same host rather than whichever one the traversal happened to reach first.
 *
 * @param {number[]} members
 * @param {Array[]} connections Pairs of simulation IDs.
 * @param {Object} simsById Simulations keyed by ID.
 * @return {{host: number, clients: number[], members: number[]}}
 */
function nominateHost( members, connections, simsById ) {
	const adjacency = buildAdjacency( members, connections );
	const ranked = members.slice().sort( ( a, b ) => (
		adjacency.get( b ).length - adjacency.get( a ).length ||
		simsById[ b ].boxes - simsById[ a ].boxes ||
		simsById[ a ].name.localeCompare( simsById[ b ].name )
	) );

	return { host: ranked[ 0 ], clients: ranked.slice( 1 ), members };
}

/**
 * Group hostable simulations into chains.
 *
 * Each chain is a connected group of two or more simulations. Anything with no
 * connected neighbour is returned separately.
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

		chains.push( nominateHost( members, connections, simsById ) );
	} );

	return { chains, standalone };
}

/**
 * How many simulations a group can sensibly run at once.
 *
 * @param {number} playerCount
 * @return {number} One each, but enough for a small chain when few are playing.
 */
function chainLimit( playerCount ) {
	return Math.max( 3, playerCount );
}

/**
 * Break everything the players could link up into chains they could staff.
 *
 * Chains keep to one region where possible. Every simulation that links to
 * another appears at least once. These are alternatives rather than a plan for
 * one session, so a well-connected simulation may appear more than once when its
 * neighbours would otherwise be left out.
 *
 * @param {number[]} hostableIds Simulations at least one selected owner can host.
 * @param {Array[]} connections Pairs of simulation IDs.
 * @param {Object} simsById Simulations keyed by ID.
 * @param {number} limit Most simulations in one chain; at least 2.
 * @return {Object[]} Each with `region`, `host`, `clients` and `members`.
 */
function suggestChains( hostableIds, connections, simsById, limit ) {
	const adjacency = buildAdjacency( hostableIds, connections );
	const regionOf = ( simId ) => simsById[ simId ].region;
	const byName = ( a, b ) => simsById[ a ].name.localeCompare( simsById[ b ].name );
	const linksTo = ( simId, accept ) => adjacency.get( simId ).filter( accept ).length;

	const unused = new Set(
		hostableIds.filter( ( simId ) => adjacency.get( simId ).length ).sort( byName )
	);
	const groups = [];

	/**
	 * Add neighbours one at a time, preferring those with the most links into the
	 * chain, then those with the fewest other places to go.
	 *
	 * @param {number} seed
	 * @param {Function} accept Whether a simulation may be added.
	 * @return {number[]}
	 */
	const grow = ( seed, accept ) => {
		const members = [ seed ];
		const isMember = ( simId ) => members.includes( simId );
		const isLocal = ( simId ) => regionOf( simId ) === regionOf( seed );

		while ( members.length < limit ) {
			const candidates = [ ...new Set( members.flatMap( ( id ) => adjacency.get( id ) ) ) ]
				.filter( ( simId ) => !isMember( simId ) && accept( simId ) )
				.sort( ( a, b ) => (
					isLocal( b ) - isLocal( a ) ||
					linksTo( b, isMember ) - linksTo( a, isMember ) ||
					linksTo( a, accept ) - linksTo( b, accept ) ||
					byName( a, b )
				) );

			if ( !candidates.length ) {
				break;
			}
			members.push( candidates[ 0 ] );
		}

		return members;
	};

	// Start from the most cut-off simulation each time, so that dead ends are
	// used up before the busy junctions that lead to them.
	const localLinks = ( simId ) => linksTo(
		simId, ( other ) => unused.has( other ) && regionOf( other ) === regionOf( simId )
	);
	for ( ;; ) {
		const seed = [ ...unused ]
			.filter( localLinks )
			.sort( ( a, b ) => localLinks( a ) - localLinks( b ) || byName( a, b ) )[ 0 ];
		if ( seed === undefined ) {
			break;
		}

		const members = grow(
			seed, ( simId ) => unused.has( simId ) && regionOf( simId ) === regionOf( seed )
		);
		members.forEach( ( simId ) => unused.delete( simId ) );
		groups.push( { region: regionOf( seed ), members } );
	}

	// Whatever is left has no free neighbour in its region. Add it to a chain with
	// room, or else suggest a chain that reuses its neighbours.
	unused.forEach( ( simId ) => {
		const isLocal = ( group ) => group.region === regionOf( simId );
		const host = groups
			.filter( ( group ) => (
				group.members.length < limit &&
				linksTo( simId, ( other ) => group.members.includes( other ) )
			) )
			.sort( ( a, b ) => (
				isLocal( b ) - isLocal( a ) || a.members.length - b.members.length
			) )[ 0 ];

		if ( host ) {
			host.members.push( simId );
		} else {
			groups.push( { region: regionOf( simId ), members: grow( simId, () => true ) } );
		}
	} );

	// File each chain under the region most of it is in; the seed's if it is a tie.
	const mainRegion = ( members ) => {
		const regions = members.map( regionOf );
		const count = ( region ) => regions.filter( ( other ) => other === region ).length;
		return regions.reduce(
			( best, region ) => count( region ) > count( best ) ? region : best
		);
	};

	return groups
		.map( ( { members } ) => Object.assign(
			{ region: mainRegion( members ) }, nominateHost( members, connections, simsById )
		) )
		.sort( ( a, b ) => (
			// Simulations with no region recorded go last.
			!a.region - !b.region ||
			a.region.localeCompare( b.region ) ||
			b.members.length - a.members.length ||
			byName( a.host, b.host )
		) );
}

module.exports = {
	resolveOwnership,
	buildAdjacency,
	computeChains,
	chainLimit,
	suggestChains
};

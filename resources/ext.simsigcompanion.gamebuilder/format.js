'use strict';

/**
 * Shared text formatting for the game builder.
 */

/** Separates the facts on a row's secondary line, e.g. "ECML · owned by Alice". */
const META_SEPARATOR = ' · ';

/**
 * Describe who, among the selected players, owns a simulation.
 *
 * @param {string[]|undefined} names Usernames, or nothing if no selected player owns it.
 * @return {string}
 */
function formatOwners( names ) {
	if ( !names || !names.length ) {
		return mw.msg( 'simsiggamebuilder-owners-none' );
	}

	return mw.msg( 'simsiggamebuilder-ownedby', mw.language.listToText( names ) );
}

module.exports = { formatOwners, META_SEPARATOR };

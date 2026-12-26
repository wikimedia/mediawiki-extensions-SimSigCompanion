<?php

namespace MediaWiki\Extension\SimSigCompanion;

use Wikimedia\Rdbms\IReadableDatabase;

/**
 * Reads the links between simulations for the pages that draw the chaining map.
 */
trait SimLinksTrait {

	/**
	 * Links between adjacent simulations, as pairs of simulation IDs.
	 *
	 * @param IReadableDatabase $dbr
	 *
	 * @return int[][]
	 */
	private function getSimLinks( IReadableDatabase $dbr ): array {
		$res = $dbr->newSelectQueryBuilder()
			->select( [ 'sc_sim_a', 'sc_sim_b' ] )
			->from( 'simsig_connections' )
			->caller( __METHOD__ )
			->fetchResultSet();

		$links = [];
		foreach ( $res as $row ) {
			$links[] = [ (int)$row->sc_sim_a, (int)$row->sc_sim_b ];
		}

		return $links;
	}
}

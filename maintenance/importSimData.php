<?php

namespace MediaWiki\Extension\SimSigCompanion;

use MediaWiki\Maintenance\Maintenance;
use Wikimedia\Rdbms\IDatabase;

$IP = getenv( 'MW_INSTALL_PATH' );
if ( $IP === false ) {
	$IP = __DIR__ . '/../../../';
}
require_once "$IP/maintenance/Maintenance.php";

/**
 * Import simulations, and the links between them, from a directory of JSON files.
 *
 * One file per simulation, named after it. The filename without the extension is
 * the simulation's identifier, and is what other files' neighbours refer to:
 *
 *   {
 *       "name": "Ashford IECC",
 *       "panels": [
 *           {
 *               "id": "wks1",
 *               "name": "Workstation 1 (Orpington & Sevenoaks)",
 *               "neighbours": [
 *                   { "simId": "victoriaeast", "panelId": "panel10a" },
 *                   { "simId": "ashford", "panelId": "wks2" }
 *               ]
 *           }
 *       ]
 *   }
 *
 * Neighbours are recorded per panel, and a panel's neighbour is often another
 * panel of the same simulation. Those are internal and ignored; only neighbours
 * naming a different simulation become links. Links are undirected and stored
 * once per pair, so the same link declared from both ends is not duplicated.
 *
 * Only fields the files actually contain are written. Whether a simulation is
 * playable, free, or which region it belongs to is not described by this data,
 * so those columns are left to whatever they already hold — a re-import never
 * resets them.
 */
class ImportSimData extends Maintenance {

	/**
	 * Values used only when a simulation is first created.
	 *
	 * These columns are NOT NULL and, on installs predating the defaults in
	 * simsig_sims.sql, carry no default of their own, so a new row has to supply
	 * them. They are deliberately absent from the update clause: an existing
	 * simulation keeps whatever it already has.
	 */
	private const NEW_ROW_DEFAULTS = [
		'ss_sim' => 0,
		'ss_free' => 0,
	];

	public function __construct() {
		parent::__construct();
		$this->addDescription( 'Import SimSig simulations and their links from a directory of JSON files.' );
		$this->addOption(
			'data-dir',
			'Directory to read simulation JSON files from. Defaults to the extension\'s data directory.',
			false,
			true
		);
	}

	public function execute() {
		$dataDir = $this->getOption( 'data-dir', __DIR__ . '/../data' );
		$resolved = realpath( $dataDir );

		if ( $resolved === false || !is_dir( $resolved ) ) {
			$this->fatalError( "Data directory not found: $dataDir" );
		}

		$files = glob( $resolved . '/*.json' );
		if ( !$files ) {
			$this->output( "No JSON files found in $resolved\n" );
			return;
		}

		$dbw = $this->getPrimaryDB();
		$count = 0;
		$links = [];
		$sawPanels = false;

		foreach ( $files as $file ) {
			$simId = basename( $file, '.json' );
			$data = json_decode( file_get_contents( $file ), true );

			if ( !is_array( $data ) ) {
				$this->output( "Skipping $file: not valid JSON.\n" );
				continue;
			}

			if ( !isset( $data['name'] ) ) {
				$this->output( "Skipping $file: 'name' field not found.\n" );
				continue;
			}

			// Build the update from what this file actually says. A column whose
			// field is absent is deliberately left out, so re-importing cannot
			// overwrite something the data has no opinion about.
			$fields = [ 'ss_name' => $data['name'] ];

			if ( isset( $data['panels'] ) && is_array( $data['panels'] ) ) {
				$sawPanels = true;
				$fields['ss_boxes'] = count( $data['panels'] );

				foreach ( $this->neighbouringSimIds( $data['panels'], $simId ) as $neighbour ) {
					$links[] = [ $simId, $neighbour ];
				}
			}

			// Honour these if the data ever starts carrying them, but never
			// invent a value for them.
			foreach ( [ 'sim' => 'ss_sim', 'free' => 'ss_free', 'region' => 'ss_region' ] as $key => $column ) {
				if ( array_key_exists( $key, $data ) ) {
					$fields[$column] = $key === 'region' ? $data[$key] : (bool)$data[$key];
				}
			}

			// The row passed to upsert() is only used when inserting, so it also
			// carries the new-row defaults. The update clause stays as $fields,
			// which is what keeps a re-import from resetting anything the data
			// does not describe.
			$dbw->upsert(
				'simsig_sims',
				[ 'ss_filename' => $simId ] + $fields + self::NEW_ROW_DEFAULTS,
				[ 'ss_filename' ],
				$fields,
				__METHOD__
			);

			$count++;
		}

		$this->output( "Imported $count simulations.\n" );

		// Only touch the link table when the files actually describe panels, so
		// running a data set without them cannot silently wipe the links.
		if ( $sawPanels ) {
			$this->importConnections( $dbw, $links );
		} else {
			$this->output( "No panel data found; leaving simulation links untouched.\n" );
		}
	}

	/**
	 * The distinct other simulations a set of panels borders.
	 *
	 * A panel's neighbour list is mostly other panels of the same simulation;
	 * those describe the internal layout and are not links between simulations.
	 *
	 * @param array[] $panels
	 * @param string $simId The simulation the panels belong to.
	 *
	 * @return string[]
	 */
	private function neighbouringSimIds( array $panels, string $simId ): array {
		$neighbours = [];

		foreach ( $panels as $panel ) {
			if ( !isset( $panel['neighbours'] ) || !is_array( $panel['neighbours'] ) ) {
				continue;
			}

			foreach ( $panel['neighbours'] as $neighbour ) {
				if ( !isset( $neighbour['simId'] ) || $neighbour['simId'] === $simId ) {
					continue;
				}

				$neighbours[$neighbour['simId']] = true;
			}
		}

		return array_keys( $neighbours );
	}

	/**
	 * Rebuild the link table from the pairs declared in the data files.
	 *
	 * @param IDatabase $dbw
	 * @param array[] $links Pairs of simulation identifiers.
	 *
	 * @return void
	 */
	private function importConnections( IDatabase $dbw, array $links ) {
		$res = $dbw->newSelectQueryBuilder()
			->select( [ 'ss_id', 'ss_filename' ] )
			->from( 'simsig_sims' )
			->caller( __METHOD__ )
			->fetchResultSet();

		$idsByFilename = [];
		foreach ( $res as $row ) {
			$idsByFilename[$row->ss_filename] = (int)$row->ss_id;
		}

		$pairs = [];
		$unknown = [];

		foreach ( $links as $link ) {
			[ $from, $to ] = $link;

			if ( !isset( $idsByFilename[$to] ) ) {
				$unknown[$to] = true;
				continue;
			}

			$a = $idsByFilename[$from];
			$b = $idsByFilename[$to];

			// Links are undirected, so keep one row per pair in a fixed order.
			// The data declares each link from both ends; this collapses them.
			$low = min( $a, $b );
			$high = max( $a, $b );
			$pairs["$low-$high"] = [ 'sc_sim_a' => $low, 'sc_sim_b' => $high ];
		}

		// The table is derived entirely from the data files, so rebuild it rather
		// than leaving behind links the files no longer describe.
		$dbw->newDeleteQueryBuilder()
			->deleteFrom( 'simsig_connections' )
			->where( IDatabase::ALL_ROWS )
			->caller( __METHOD__ )
			->execute();

		if ( $pairs ) {
			$dbw->newInsertQueryBuilder()
				->insertInto( 'simsig_connections' )
				->rows( array_values( $pairs ) )
				->caller( __METHOD__ )
				->execute();
		}

		$this->output( 'Imported ' . count( $pairs ) . " simulation links.\n" );

		foreach ( array_keys( $unknown ) as $name ) {
			$this->output( "Warning: unknown simulation '$name' referenced as a neighbour.\n" );
		}
	}
}

$maintClass = ImportSimData::class;
require_once RUN_MAINTENANCE_IF_MAIN;

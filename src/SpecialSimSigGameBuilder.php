<?php

namespace MediaWiki\Extension\SimSigCompanion;

use MediaWiki\Html\Html;
use MediaWiki\SpecialPage\SpecialPage;
use MediaWiki\User\Options\UserOptionsLookup;
use MediaWiki\User\UserIdentityLookup;
use Wikimedia\Rdbms\IConnectionProvider;

/**
 * Works out which simulations a group of players can run together.
 *
 * A SimSig multiplayer session is built as a chain: somebody hosts one
 * simulation and the simulations next to it are attached to that session. Two
 * things have to line up for a simulation to be usable — somebody in the group
 * has to own it, and at least one of those owners has to be able to host. The
 * second half is easy to forget, so both are resolved here and handed to the
 * client, which does the interactive part.
 */
class SpecialSimSigGameBuilder extends SpecialPage {

	use SimLinksTrait;

	private IConnectionProvider $dbProvider;
	private UserIdentityLookup $userIdentityLookup;
	private UserOptionsLookup $userOptionsLookup;

	public function __construct(
		IConnectionProvider $dbProvider,
		UserIdentityLookup $userIdentityLookup,
		UserOptionsLookup $userOptionsLookup
	) {
		parent::__construct( 'SimSigGameBuilder' );

		$this->dbProvider = $dbProvider;
		$this->userIdentityLookup = $userIdentityLookup;
		$this->userOptionsLookup = $userOptionsLookup;
	}

	/** @inheritDoc */
	public function getGroupName() {
		return 'other';
	}

	/**
	 * @param string|null $subPage
	 *
	 * @return void
	 */
	public function execute( $subPage ) {
		$this->setHeaders();
		$this->outputHeader();

		$output = $this->getOutput();

		$sims = $this->getSims();

		$freeSimIds = [];
		foreach ( $sims as $sim ) {
			if ( $sim['free'] ) {
				$freeSimIds[] = $sim['id'];
			}
		}

		$output->addJsConfigVars( 'wgSimSigGameBuilder', [
			'sims' => $sims,
			'connections' => $this->getSimLinks( $this->dbProvider->getReplicaDatabase() ),
			'players' => $this->getPlayers( $freeSimIds ),
		] );

		$output->addModules( 'ext.simsigcompanion.gamebuilder' );

		// Everything here is driven by selecting players and watching the chains
		// change, so there is no meaningful server-rendered version. Point people
		// at the static listings instead of leaving them with an empty box.
		$output->addHTML( Html::rawElement(
			'div',
			[ 'id' => 'ext-simsigcompanion-gamebuilder' ],
			Html::rawElement(
				'noscript',
				[],
				$this->msg( 'simsiggamebuilder-nojs' )->parseAsBlock()
			)
		) );
	}

	/**
	 * Every playable simulation, with the extra detail the builder needs.
	 *
	 * @return array[]
	 */
	private function getSims(): array {
		$dbr = $this->dbProvider->getReplicaDatabase();

		$res = $dbr->newSelectQueryBuilder()
			->select( [ 'ss_id', 'ss_filename', 'ss_name', 'ss_region', 'ss_boxes', 'ss_free' ] )
			->from( 'simsig_sims' )
			->where( [ 'ss_sim' => 1 ] )
			->orderBy( 'ss_name' )
			->caller( __METHOD__ )
			->fetchResultSet();

		$sims = [];
		foreach ( $res as $row ) {
			$sims[] = [
				'id' => (int)$row->ss_id,
				'file' => $row->ss_filename,
				'name' => $row->ss_name,
				'region' => (string)( $row->ss_region ?? '' ),
				'boxes' => (int)$row->ss_boxes,
				'free' => (bool)$row->ss_free,
			];
		}

		return $sims;
	}

	/**
	 * Everyone who has recorded any simulation ownership, plus the viewer.
	 *
	 * Free simulations are folded into everybody's collection. Special:MySimSig
	 * never stores a row for them because they need no licence, but they are
	 * still perfectly good links in a chain, so leaving them out would break
	 * chains that are only joined up by a free simulation.
	 *
	 * @param int[] $freeSimIds
	 *
	 * @return array[]
	 */
	private function getPlayers( array $freeSimIds ): array {
		$dbr = $this->dbProvider->getReplicaDatabase();

		$res = $dbr->newSelectQueryBuilder()
			->select( [ 'ss_owner_id', 'ss_sim_id' ] )
			->from( 'simsig_ownership' )
			->caller( __METHOD__ )
			->fetchResultSet();

		$owned = [];
		foreach ( $res as $row ) {
			$owned[(int)$row->ss_owner_id][] = (int)$row->ss_sim_id;
		}

		$userIds = array_keys( $owned );

		// The viewer is nearly always one of the players, so offer them even if
		// they have not filled in Special:MySimSig yet.
		$viewer = $this->getUser();
		if ( $viewer->isRegistered() ) {
			$userIds[] = $viewer->getId();
		}

		$userIds = array_values( array_unique( $userIds ) );
		if ( !$userIds ) {
			return [];
		}

		$identities = $this->userIdentityLookup->newSelectQueryBuilder()
			->whereUserIds( $userIds )
			->orderByName()
			->caller( __METHOD__ )
			->fetchUserIdentities();

		$players = [];
		foreach ( $identities as $identity ) {
			$userId = $identity->getId();

			$players[] = [
				'id' => $userId,
				'name' => $identity->getName(),
				'canHost' => (bool)$this->userOptionsLookup->getOption(
					$identity,
					'simsigcompanion-canhost'
				),
				'owns' => array_values( array_unique(
					array_merge( $owned[$userId] ?? [], $freeSimIds )
				) ),
			];
		}

		return $players;
	}
}

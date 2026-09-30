<?php

namespace MediaWiki\Extension\SimSigCompanion;

use MediaWiki\Installer\DatabaseUpdater;
use MediaWiki\User\User;

class Hooks {

	/**
	 * Apply the default schema for database tables and indexes.
	 *
	 * @param DatabaseUpdater $updater
	 *
	 * @return void
	 */
	public static function onLoadExtensionSchemaUpdates( DatabaseUpdater $updater ) {
		// Create basic schema
		$updater->addExtensionTable(
			'simsig_sims',
			__DIR__ . '/../sql/simsig_sims.sql'
		);
		$updater->addExtensionTable(
			'simsig_ownership',
			__DIR__ . '/../sql/simsig_ownership.sql'
		);
		$updater->addExtensionTable(
			'simsig_connections',
			__DIR__ . '/../sql/simsig_connections.sql'
		);

		// Detail the game builder needs but plain ownership tracking does not.
		$updater->addExtensionField(
			'simsig_sims',
			'ss_region',
			__DIR__ . '/../sql/patch-simsig_sims-ss_region.sql'
		);
		$updater->addExtensionField(
			'simsig_sims',
			'ss_boxes',
			__DIR__ . '/../sql/patch-simsig_sims-ss_boxes.sql'
		);

		// Installs that were undertaken pre-the addition of defaults
		// i.e testing sites run into issues (re-) inserting simulation
		// data due to it currently being a manually constructed column
		$updater->modifyExtensionField(
			'simsig_sims',
			'ss_sim',
			__DIR__ . '/../sql/patch-simsig_sims-ss_sim-default.sql'
		);
		$updater->modifyExtensionField(
			'simsig_sims',
			'ss_free',
			__DIR__ . '/../sql/patch-simsig_sims-ss_free-default.sql'
		);

		$updater->addExtensionIndex(
			'simsig_sims',
			'ss_filename',
			__DIR__ . '/../sql/index-simsig_ss_filename.sql'
		);
		$updater->addExtensionIndex(
			'simsig_connections',
			'sc_sim_b',
			__DIR__ . '/../sql/index-simsig_sc_sim_b.sql'
		);
	}

	/**
	 * Let people say whether they are able to host a multiplayer session.
	 *
	 * Hosting needs a machine that will accept inbound connections, which not
	 * everyone has. A chain is only playable if at least one owner of it can
	 * host, so Special:SimSigGameBuilder needs to know this per player.
	 *
	 * @param User $user
	 * @param array &$preferences
	 *
	 * @return void
	 */
	public static function onGetPreferences( User $user, array &$preferences ) {
		$preferences['simsigcompanion-canhost'] = [
			'type' => 'toggle',
			'label-message' => 'simsigcompanion-prefs-canhost',
			'help-message' => 'simsigcompanion-prefs-canhost-help',
			'section' => 'misc/simsigcompanion',
		];
	}
}

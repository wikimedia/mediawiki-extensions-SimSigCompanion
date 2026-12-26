<?php

namespace MediaWiki\Extension\SimSigCompanion;

use MediaWiki\Html\TemplateParser;
use MediaWiki\Logging\ManualLogEntry;
use MediaWiki\MediaWikiServices;
use MediaWiki\Output\OutputPage;
use MediaWiki\Request\WebRequest;
use MediaWiki\SpecialPage\SpecialPage;
use MediaWiki\User\User;

class SpecialMySimSig extends SpecialPage {

	use SimLinksTrait;

	private TemplateParser $templateParser;

	/** @inheritDoc */
	public function getRestriction(): string {
		return 'mysimsig';
	}

	public function __construct() {
		parent::__construct( 'MySimSig' );

		$this->templateParser = new TemplateParser( __DIR__ . '/../templates' );
	}

	/**
	 * @param string $par
	 *
	 * @return void
	 */
	public function execute( $par ) {
		$request = $this->getRequest();
		$output = $this->getOutput();
		$user = $this->getUser();

		$this->setHeaders();

		$output->addModuleStyles( 'ext.simsigcompanion.mysimsig.styles' );

		if ( !$this->userCanExecute( $user ) ) {
			$this->getOutput()->showErrorPage(
				'mysimsig-error-notloggedin-title', 'mysimsig-error-notloggedin-text' );
			return;
		}

		// Handle form submission
		if ( $request->wasPosted() &&
			$this->getContext()->getCsrfTokenSet()->matchToken( $request->getVal( 'wpEditToken' ) ) ) {
			$this->handleFormSubmission( $request, $user );
		}

		// Display the form
		$this->displaySimTable( $output, $user );
	}

	/**
	 * Get data from our tables and combine it, passing all relevant data to our Mustache template.
	 *
	 * @param OutputPage $output
	 * @param User $user
	 *
	 * @return void
	 */
	private function displaySimTable( $output, $user ) {
		$dbr = MediaWikiServices::getInstance()->getDBLoadBalancer()->getConnection( DB_REPLICA );
		$userId = $user->getId();

		$data = $dbr->newSelectQueryBuilder()
			->table( 'simsig_sims' )
			->select( '*' )
			->where( 'ss_sim = 1' )
			->orderBy( 'ss_name' )
			->caller( __METHOD__ )->fetchResultSet();

		$simOwnershipData = [];
		$mapSims = [];
		foreach ( $data as $row ) {
			$simOwnershipData[$row->ss_id] = [
				'simId' => $row->ss_id,
				'simName' => $row->ss_name,
				'simFree' => (bool)$row->ss_free,
				'simOwned' => false,
			];
			$mapSims[] = [
				'id' => (int)$row->ss_id,
				'file' => $row->ss_filename,
				'name' => $row->ss_name,
				'free' => (bool)$row->ss_free,
			];
		}

		// Get current user's ownership records
		if ( $userId ) {
			$ownedRows = $dbr->newSelectQueryBuilder()
				->table( 'simsig_ownership' )
				->select( 'ss_sim_id' )
				->where( [ 'ss_owner_id' => $userId ] )
				->caller( __METHOD__ )->fetchResultSet();

			foreach ( $ownedRows as $row ) {
				$simOwnershipData[$row->ss_sim_id]['simOwned'] = true;
			}
		}

		$myssdata = [
			'mysimsig-header' => $this->msg( 'mysimsig-pageheader' )->text(),
			'mysimsig-formURL' => $this->getPageTitle()->getLocalURL(),
			'mysimsig-table-header-simulations' => $this->msg( 'mysimsig-table-header-simulations' )->text(),
			'mysimsig-table-header-owned' => $this->msg( 'mysimsig-table-header-owned' )->text(),
			'mysimsig-data' => array_values( $simOwnershipData ),
			'mysimsig-edittoken' => $user->getEditToken(),
			'mysimsig-button-submit' => $this->msg( 'mysimsig-form-submit' )->text(),
			'mysimsig-error-nosims' => $this->msg( 'mysimsig-error-nosims' )->text()
		];

		// Mustache/Codex template
		$spTemplate = $this->templateParser->processTemplate(
			'MySimSigPage',
			$myssdata,
		);
		$output->addHTML( $spTemplate );

		if ( $mapSims ) {
			$output->addJsConfigVars( 'wgMySimSigMap', [
				'sims' => $mapSims,
				'connections' => $this->getSimLinks( $dbr ),
			] );
			$output->addModules( 'ext.simsigcompanion.mysimsig' );
		}
	}

	/**
	 * Take form input and update the data back to the database accordingly.
	 * Displays an interface message on the page if successful.
	 *
	 * @param WebRequest $request
	 * @param User $user
	 *
	 * @return void
	 */
	private function handleFormSubmission( $request, $user ) {
		$dbw = MediaWikiServices::getInstance()->getDBLoadBalancer()->getConnection( DB_PRIMARY );
		$userId = $user->getId();

		// This is probably redundant, but, user_id 0 inserted into the DB is problematic
		if ( $userId === 0 ) {
			$this->getOutput()->showErrorPage(
				'mysimsig-error-notloggedin-title', 'mysimsig-error-notloggedin-text' );
			return;
		}

		// Get all sims
		$sims = $dbw->newSelectQueryBuilder()
			->table( 'simsig_sims' )
			->fields( [ 'ss_id', 'ss_filename', 'ss_name', 'ss_free' ] )
			->where( [ 'ss_sim' => true ] )
			->orderBy( 'ss_name' )
			->caller( __METHOD__ )
			->fetchResultSet();

		$previouslyOwned = $dbw->newSelectQueryBuilder()
			->select( 'ss_sim_id' )
			->from( 'simsig_ownership' )
			->where( [ 'ss_owner_id' => $userId ] )
			->caller( __METHOD__ )
			->fetchFieldValues();

		// Delete existing ownership records for this user
		$dbw->newDeleteQueryBuilder()
			->table( 'simsig_ownership' )
			->where( [ 'ss_owner_id' => $userId ] )
			->caller( __METHOD__ )
			->execute();

		// Insert new ownership records based on checked boxes
		$toInsert = [];
		$added = [];
		$removed = [];
		foreach ( $sims as $sim ) {
			$simId = $sim->ss_id;
			$isOwned = $request->getBool( 'owned_' . $simId );
			$wasOwned = in_array( $simId, $previouslyOwned );

			// Free simulations are never submitted, so they have no changes to log.
			if ( !$sim->ss_free && $isOwned !== $wasOwned ) {
				if ( $isOwned ) {
					$added[$sim->ss_filename] = $sim->ss_name;
				} else {
					$removed[$sim->ss_filename] = $sim->ss_name;
				}
			}

			if ( $isOwned ) {
				$toInsert[] = [
					'ss_owner_id' => $userId,
					'ss_sim_id' => $simId
				];
			}
		}

		if ( $toInsert ) {
			$dbw->insert(
				'simsig_ownership',
				$toInsert,
				__METHOD__
			);
		}

		$this->logChanges( $user, $added, $removed );

		$this->getOutput()->msg( 'mysimsig-updated' );
	}

	/**
	 * Record a change of ownership on Special:Log.
	 *
	 * The log shows the names. The filenames are kept alongside them so that a
	 * simulation can still be identified after it has been renamed.
	 *
	 * @param User $user
	 * @param string[] $added Names of simulations now owned, keyed by filename.
	 * @param string[] $removed Names of simulations no longer owned, keyed by filename.
	 *
	 * @return void
	 */
	private function logChanges( User $user, array $added, array $removed ) {
		if ( !$added && !$removed ) {
			return;
		}

		if ( !$removed ) {
			$action = 'add';
			$parameters = [ '4:list:added' => $added ];
		} elseif ( !$added ) {
			$action = 'remove';
			$parameters = [ '4:list:removed' => $removed ];
		} else {
			$action = 'change';
			$parameters = [ '4:list:added' => $added, '5:list:removed' => $removed ];
		}

		$logEntry = new ManualLogEntry( 'simsig', $action );
		$logEntry->setPerformer( $user );
		$logEntry->setTarget( $this->getPageTitle() );
		$logEntry->setParameters( $parameters );
		$logid = $logEntry->insert();
		$logEntry->publish( $logid );
	}
}

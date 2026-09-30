--
-- Add the number of signalling workstations ("boxes") a simulation contains.
-- Used to break ties when picking which simulation in a chain should be host.
--

ALTER TABLE /*_*/simsig_sims
	ADD ss_boxes int unsigned NOT NULL DEFAULT 1;

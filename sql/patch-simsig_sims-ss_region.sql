--
-- Add the region a simulation belongs to, used to group the simulation list.
--

ALTER TABLE /*_*/simsig_sims
	ADD ss_region varchar(255) DEFAULT NULL;

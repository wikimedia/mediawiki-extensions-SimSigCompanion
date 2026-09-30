--
-- Table structure for table `simsig_connections`
--
-- An undirected "these two simulations are adjacent" link. Each pair is stored
-- exactly once with sc_sim_a < sc_sim_b, so the same link can never be recorded
-- twice in opposite directions.
--

CREATE TABLE IF NOT EXISTS /*_*/simsig_connections (
	sc_sim_a int unsigned NOT NULL,
	sc_sim_b int unsigned NOT NULL,
	PRIMARY KEY (sc_sim_a, sc_sim_b)
) /*$wgDBTableOptions*/;

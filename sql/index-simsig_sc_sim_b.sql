--
-- Index for table `simsig_connections`
--
-- The primary key already covers lookups by sc_sim_a. Links are undirected, so
-- we need to walk them from the other end just as cheaply.
--

CREATE INDEX IF NOT EXISTS /*i*/sc_sim_b ON /*_*/simsig_connections (sc_sim_b);

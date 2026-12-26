<template>
	<div class="ext-simsig-gamebuilder">
		<p class="ext-simsig-gamebuilder__intro">
			{{ $i18n( 'simsiggamebuilder-intro' ).text() }}
		</p>

		<cdx-message v-if="!sims.length" type="warning">
			{{ $i18n( 'simsiggamebuilder-nosims' ).text() }}
		</cdx-message>

		<cdx-message v-else-if="!players.length" type="notice">
			<span v-i18n-html:simsiggamebuilder-noplayers></span>
		</cdx-message>

		<template v-else>
			<player-picker
				:players="players"
				:selected-ids="selectedIds"
				@toggle="togglePlayer"
			></player-picker>

			<cdx-tabs v-model:active="activeTab" :framed="true">
				<cdx-tab
					name="guided"
					:label="$i18n( 'simsiggamebuilder-tab-guided' ).text()"
				>
					<guided-builder
						:sims-by-id="simsById"
						:connections="connections"
						:hostable-ids="hostableIds"
						:owners-by-sim="ownersBySim"
						:has-players="selectedIds.length > 0"
					></guided-builder>
				</cdx-tab>

				<cdx-tab
					name="suggested"
					:label="$i18n( 'simsiggamebuilder-tab-suggested' ).text()"
				>
					<suggested-chains
						:sims="sims"
						:sims-by-id="simsById"
						:suggestions="suggestions"
						:chain-limit="simLimit"
						:player-count="selectedIds.length"
						:standalone="standalone"
						:unhostable="unhostable"
						:owned-ids="ownedIds"
						:owners-by-sim="ownersBySim"
						:chain-index="chainIndexBySim"
						:colour-by-sim="colourBySim"
					></suggested-chains>
				</cdx-tab>

				<cdx-tab
					name="map"
					:label="$i18n( 'simsiggamebuilder-tab-map' ).text()"
				>
					<chain-map
						:sims="sims"
						:connections="connections"
						:owners-by-sim="ownersBySim"
						:unhostable="unhostable"
						:chain-index="chainIndexBySim"
						:colour-by-sim="colourBySim"
					></chain-map>
				</cdx-tab>
			</cdx-tabs>
		</template>
	</div>
</template>

<script>
const { computed, defineComponent, ref } = require( 'vue' );
const { CdxMessage, CdxTab, CdxTabs } = require( './codex.js' );
const { chainLimit, computeChains, resolveOwnership, suggestChains } = require( './chains.js' );
const PlayerPicker = require( './components/PlayerPicker.vue' );
const GuidedBuilder = require( './components/GuidedBuilder.vue' );
const SuggestedChains = require( './components/SuggestedChains.vue' );
const ChainMap = require( './components/ChainMap.vue' );

/**
 * Region colours, for simulations that are part of a chain.
 *
 * These encode which region a simulation belongs to, in the same way a series
 * colour does on a chart, so they are deliberately distinct hues rather than
 * Codex theme tokens. They are mid-tone enough to stay legible on both light
 * and dark backgrounds.
 */
const REGION_COLOURS = [
	'#d4602f', '#3f7fd0', '#2f9d58', '#b07d1e', '#8a54a8', '#12907a', '#b8447c', '#6d7787'
];

module.exports = exports = defineComponent( {
	name: 'GameBuilder',

	components: {
		CdxMessage,
		CdxTab,
		CdxTabs,
		PlayerPicker,
		GuidedBuilder,
		SuggestedChains,
		ChainMap
	},

	setup() {
		const config = mw.config.get( 'wgSimSigGameBuilder' ) || {};
		const sims = config.sims || [];
		const connections = config.connections || [];
		const players = config.players || [];

		const simsById = {};
		sims.forEach( ( sim ) => {
			simsById[ sim.id ] = sim;
		} );

		// The viewer is nearly always one of the players, so start them selected.
		const viewerId = mw.config.get( 'wgUserId' );
		const selectedIds = ref(
			players.some( ( player ) => player.id === viewerId ) ? [ viewerId ] : []
		);

		const activeTab = ref( 'guided' );

		/**
		 * @param {number} playerId
		 */
		function togglePlayer( playerId ) {
			const index = selectedIds.value.indexOf( playerId );

			if ( index === -1 ) {
				selectedIds.value.push( playerId );
			} else {
				selectedIds.value.splice( index, 1 );
			}
		}

		const byName = ( a, b ) => simsById[ a ].name.localeCompare( simsById[ b ].name );

		const ownership = computed(
			() => resolveOwnership( players, new Set( selectedIds.value ) )
		);

		const ownedIds = computed( () => [ ...ownership.value.owned ].sort( byName ) );
		const hostableIds = computed( () => [ ...ownership.value.hostable ].sort( byName ) );
		const unhostable = computed( () => ownership.value.unhostable.slice().sort( byName ) );

		const grouped = computed(
			() => computeChains( hostableIds.value, connections, simsById )
		);
		const chains = computed( () => grouped.value.chains );

		const simLimit = computed( () => chainLimit( selectedIds.value.length ) );
		const suggestions = computed(
			() => suggestChains( hostableIds.value, connections, simsById, simLimit.value )
		);

		// Fixed per region, so colours do not move around as players are picked.
		const regions = [ ...new Set( sims.map( ( sim ) => sim.region ) ) ]
			.filter( Boolean )
			.sort();
		regions.push( '' );
		const colourBySim = {};
		sims.forEach( ( sim ) => {
			colourBySim[ sim.id ] =
				REGION_COLOURS[ regions.indexOf( sim.region ) % REGION_COLOURS.length ];
		} );
		const standalone = computed( () => grouped.value.standalone.slice().sort( byName ) );

		const chainIndexBySim = computed( () => {
			const index = {};

			chains.value.forEach( ( chain, position ) => {
				chain.members.forEach( ( simId ) => {
					index[ simId ] = position;
				} );
			} );

			return index;
		} );

		// Only selected players count as owners here. The question being answered
		// is who in this group brings a simulation, not who owns it wiki-wide.
		const ownersBySim = computed( () => {
			const owners = {};

			ownership.value.selected.forEach( ( player ) => {
				player.owns.forEach( ( simId ) => {
					if ( !owners[ simId ] ) {
						owners[ simId ] = [];
					}
					owners[ simId ].push( player.name );
				} );
			} );

			return owners;
		} );

		return {
			sims,
			connections,
			players,
			simsById,
			selectedIds,
			activeTab,
			togglePlayer,
			ownedIds,
			hostableIds,
			unhostable,
			simLimit,
			suggestions,
			standalone,
			chainIndexBySim,
			ownersBySim,
			colourBySim
		};
	}
} );
</script>

<style lang="less">
@import 'mediawiki.skin.variables.less';

.ext-simsig-gamebuilder {
	&__intro {
		color: @color-subtle;
		max-width: 60em;
	}

	// Tab panels sit directly against the frame, which is too tight for the
	// dense content in each one.
	.cdx-tabs__content > .cdx-tab {
		padding-top: @spacing-100;
	}
}

// Spacing below uses margins rather than flexbox gap, which some browsers in
// MediaWiki's modern support range (Safari before 14.1) do not implement.
.ext-simsig-row {
	display: flex;
	justify-content: space-between;
	align-items: center;
	width: 100%;
	box-sizing: border-box;
	padding: @spacing-50 @spacing-75;
	border: @border-base;
	border-radius: @border-radius-base;
	background-color: @background-color-base;
	text-align: start;
	font-family: inherit;
	font-size: @font-size-medium;
	color: @color-base;

	&--add {
		border-style: dashed;
	}

	&--pick,
	&--add {
		cursor: @cursor-base--hover;

		&:hover {
			border-color: @border-color-progressive--hover;
			background-color: @background-color-interactive-subtle;
		}

		&:focus {
			outline: @outline-base--focus;
			border-color: @border-color-progressive--focus;
			box-shadow: @box-shadow-inset-small @box-shadow-color-progressive--focus;
		}
	}

	&--host {
		background-color: @background-color-progressive-subtle;
	}

	> * + * {
		margin-inline-start: @spacing-50;
	}

	&__main {
		display: flex;
		flex-direction: column;
		min-width: 0;

		> * + * {
			margin-top: @spacing-25;
		}
	}

	&__name {
		display: flex;
		align-items: center;
		font-weight: @font-weight-bold;
		overflow-wrap: break-word;

		// The name itself is a bare text node, so space it from the icon side.
		> .cdx-icon {
			margin-inline-end: @spacing-25;
		}
	}

	&__meta {
		color: @color-subtle;
		font-size: @font-size-small;
	}
}

.ext-simsig-badge {
	flex: none;
	padding: @spacing-12 @spacing-35;
	border-radius: @border-radius-base;
	font-size: @font-size-x-small;
	font-weight: @font-weight-bold;
	text-transform: uppercase;
	letter-spacing: 0.03em;
	line-height: @line-height-xx-small;

	&--host {
		background-color: @background-color-progressive;
		color: @color-inverted-fixed;
	}

	&--client {
		border: @border-base;
		color: @color-subtle;
	}

	&--add {
		border: @border-base;
		color: @color-subtle;
	}
}
</style>

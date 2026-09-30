<template>
	<div class="ext-simsig-suggested">
		<div class="ext-simsig-suggested__sims">
			<h3 class="ext-simsig-suggested__heading">
				{{ $i18n( 'simsiggamebuilder-sims-heading' ).text() }}
			</h3>

			<div
				v-for="region in regions"
				:key="region.key"
				class="ext-simsig-suggested__region"
			>
				<h4 class="ext-simsig-suggested__regionname">
					{{ region.name }}
				</h4>
				<ul class="ext-simsig-suggested__simlist">
					<li
						v-for="sim in region.sims"
						:key="sim.id"
						class="ext-simsig-suggested__sim"
						:class="'ext-simsig-suggested__sim--' + sim.state"
					>
						<span class="ext-simsig-suggested__simname">{{ sim.name }}</span>
						<span
							class="ext-simsig-suggested__simowners"
							:style="sim.colour ? { color: sim.colour } : null"
						>{{ sim.owners }}</span>
					</li>
				</ul>
			</div>
		</div>

		<div class="ext-simsig-suggested__chains">
			<h3 class="ext-simsig-suggested__heading">
				{{ $i18n( 'simsiggamebuilder-chains-heading', chains.length ).text() }}
			</h3>

			<cdx-message
				v-if="!hasPlayers"
				type="notice"
				:inline="true">
				{{ $i18n( 'simsiggamebuilder-players-none' ).text() }}
			</cdx-message>

			<cdx-message v-else-if="!chains.length" type="notice">
				{{ $i18n( 'simsiggamebuilder-chains-empty' ).text() }}
			</cdx-message>

			<div
				v-for="card in chainCards"
				:key="card.label"
				class="ext-simsig-chaincard"
			>
				<div
					class="ext-simsig-chaincard__head"
					:style="{ borderInlineStartColor: card.colour }"
				>
					<span
						class="ext-simsig-chaincard__label"
						:style="{ color: card.colour }"
					>{{ card.label }}</span>
					<span class="ext-simsig-chaincard__count">{{ card.count }}</span>
				</div>

				<ol class="ext-simsig-chaincard__body">
					<li class="ext-simsig-chaincard__row">
						<span
							class="ext-simsig-badge ext-simsig-badge--host"
							:style="{ backgroundColor: card.colour }"
						>{{ $i18n( 'simsiggamebuilder-role-host' ).text() }}</span>
						<span class="ext-simsig-chaincard__name">{{ card.hostName }}</span>
					</li>
					<li
						v-for="client in card.clients"
						:key="client"
						class="ext-simsig-chaincard__row ext-simsig-chaincard__row--client"
					>
						<span
							class="ext-simsig-badge ext-simsig-badge--client"
						>{{ $i18n( 'simsiggamebuilder-role-client' ).text() }}</span>
						<span class="ext-simsig-chaincard__name">{{ client }}</span>
					</li>
				</ol>
			</div>

			<template v-if="standaloneNames.length">
				<h4 class="ext-simsig-suggested__subheading">
					{{ $i18n( 'simsiggamebuilder-standalone-heading' ).text() }}
				</h4>
				<div class="ext-simsig-suggested__chips">
					<cdx-info-chip
						v-for="name in standaloneNames"
						:key="name"
						status="warning"
					>
						{{ name }}
					</cdx-info-chip>
				</div>
			</template>

			<template v-if="unhostableNames.length">
				<h4 class="ext-simsig-suggested__subheading">
					{{ $i18n( 'simsiggamebuilder-unhostable-heading' ).text() }}
				</h4>
				<p class="ext-simsig-suggested__help">
					{{ $i18n( 'simsiggamebuilder-unhostable-help' ).text() }}
				</p>
				<div class="ext-simsig-suggested__chips">
					<cdx-info-chip
						v-for="name in unhostableNames"
						:key="name"
						status="error"
					>
						{{ name }}
					</cdx-info-chip>
				</div>
			</template>
		</div>
	</div>
</template>

<script>
const { computed, defineComponent } = require( 'vue' );
const { CdxInfoChip, CdxMessage } = require( '../codex.js' );
const { formatOwners } = require( '../format.js' );

module.exports = exports = defineComponent( {
	name: 'SuggestedChains',

	components: {
		CdxInfoChip,
		CdxMessage
	},

	props: {
		sims: {
			type: Array,
			required: true
		},
		simsById: {
			type: Object,
			required: true
		},
		chains: {
			type: Array,
			required: true
		},
		standalone: {
			type: Array,
			required: true
		},
		unhostable: {
			type: Array,
			required: true
		},
		ownedIds: {
			type: Array,
			required: true
		},
		ownersBySim: {
			type: Object,
			required: true
		},
		chainIndex: {
			type: Object,
			required: true
		},
		chainColours: {
			type: Array,
			required: true
		},
		hasPlayers: {
			type: Boolean,
			required: true
		}
	},

	setup( props ) {
		const nameOf = ( simId ) => props.simsById[ simId ].name;

		const chainCards = computed( () => props.chains.map( ( chain, index ) => ( {
			colour: props.chainColours[ index % props.chainColours.length ],
			label: mw.msg( 'simsiggamebuilder-chain-label', index + 1 ),
			count: mw.msg( 'simsiggamebuilder-chain-count', chain.members.length ),
			hostName: nameOf( chain.host ),
			clients: chain.clients.map( nameOf )
		} ) ) );

		const standaloneNames = computed( () => props.standalone.map( nameOf ) );
		const unhostableNames = computed( () => props.unhostable.map( nameOf ) );

		const regions = computed( () => {
			const owned = new Set( props.ownedIds );
			const standaloneSet = new Set( props.standalone );
			const unhostableSet = new Set( props.unhostable );
			const groups = new Map();

			props.sims.forEach( ( sim ) => {
				const key = sim.region || '';
				if ( !groups.has( key ) ) {
					groups.set( key, [] );
				}

				const inChain = props.chainIndex[ sim.id ] !== undefined;
				let state = 'unowned';

				if ( inChain ) {
					state = 'chain';
				} else if ( unhostableSet.has( sim.id ) ) {
					state = 'unhostable';
				} else if ( standaloneSet.has( sim.id ) ) {
					state = 'standalone';
				}

				groups.get( key ).push( {
					id: sim.id,
					name: sim.name,
					state: state,
					owners: owned.has( sim.id ) ? formatOwners( props.ownersBySim[ sim.id ] ) : '',
					colour: inChain ?
						props.chainColours[
							props.chainIndex[ sim.id ] % props.chainColours.length
						] :
						null
				} );
			} );

			return [ ...groups.entries() ]
				.map( ( entry ) => {
					const [ key, sims ] = entry;

					return {
						key: key || '\u0000unassigned',
						name: key || mw.msg( 'simsiggamebuilder-region-unassigned' ),
						hasRegion: key !== '',
						sims: sims
					};
				} )
				.sort( ( a, b ) => {
					// Simulations with no region recorded go last, whatever the
					// placeholder happens to be called in this language.
					if ( a.hasRegion !== b.hasRegion ) {
						return a.hasRegion ? -1 : 1;
					}
					return a.name.localeCompare( b.name );
				} );
		} );

		return { chainCards, standaloneNames, unhostableNames, regions };
	}
} );
</script>

<style lang="less">
@import 'mediawiki.skin.variables.less';

// Spacing uses margins rather than flexbox gap, which some browsers in
// MediaWiki's modern support range (Safari before 14.1) do not implement.
.ext-simsig-suggested {
	display: flex;
	flex-wrap: wrap;
	align-items: flex-start;

	// The simulations column comes first, so it carries the space between the
	// two columns when they sit side by side, and below itself when they wrap.
	&__sims {
		flex: 1 1 280px;
		min-width: 0;
		margin-inline-end: @spacing-150;
		margin-bottom: @spacing-150;
	}

	&__chains {
		flex: 2 1 380px;
		min-width: 0;
	}

	&__heading {
		margin-top: 0;
		font-size: @font-size-small;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: @color-subtle;
	}

	&__subheading {
		margin: @spacing-100 0 @spacing-50;
		font-size: @font-size-small;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: @color-subtle;
	}

	&__help {
		margin: 0 0 @spacing-50;
		color: @color-subtle;
		font-size: @font-size-small;
	}

	&__region {
		margin-bottom: @spacing-75;
	}

	&__regionname {
		margin: 0 0 @spacing-25;
		font-size: @font-size-x-small;
		font-weight: @font-weight-bold;
		color: @color-subtle;
	}

	&__simlist {
		list-style: none;
		margin: 0;
		padding: 0;
	}

	&__sim {
		display: flex;
		justify-content: space-between;
		padding: @spacing-12 0;
		font-size: @font-size-small;

		// Simulations nobody selected owns are still listed, so the region reads
		// as a complete picture, but they are pushed well into the background.
		&--unowned {
			opacity: 0.45;
		}
	}

	&__simname {
		min-width: 0;
		overflow-wrap: break-word;
	}

	&__simowners {
		flex: none;
		margin-inline-start: @spacing-50;
		color: @color-subtle;
		font-size: @font-size-x-small;
		text-align: end;
	}

	&__chips {
		display: flex;
		flex-wrap: wrap;

		> * {
			margin-inline-end: @spacing-35;
			margin-bottom: @spacing-35;
		}
	}
}

.ext-simsig-chaincard {
	border: @border-base;
	border-radius: @border-radius-base;
	overflow: hidden;
	margin-bottom: @spacing-75;

	&__head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: @spacing-35 @spacing-75;
		border-bottom: @border-base;
		border-inline-start: @border-width-thick @border-style-base transparent;
		background-color: @background-color-interactive-subtle;
	}

	&__label {
		font-weight: @font-weight-bold;
		font-size: @font-size-small;
	}

	&__count {
		margin-inline-start: @spacing-50;
		color: @color-subtle;
		font-size: @font-size-small;
	}

	&__body {
		list-style: none;
		margin: 0;
		padding: @spacing-50 @spacing-75;
	}

	&__row {
		display: flex;
		align-items: flex-start;
		margin: 0 0 @spacing-35;

		> * + * {
			margin-inline-start: @spacing-50;
		}

		&--client {
			padding-inline-start: @spacing-35;
		}

		&:last-child {
			margin-bottom: 0;
		}
	}

	&__name {
		min-width: 0;
		overflow-wrap: break-word;
	}
}
</style>

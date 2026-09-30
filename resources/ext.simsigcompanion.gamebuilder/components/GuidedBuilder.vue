<template>
	<div class="ext-simsig-guided">
		<div class="ext-simsig-guided__head">
			<div>
				<h3 class="ext-simsig-guided__title">
					{{ $i18n( 'simsiggamebuilder-guided-title' ).text() }}
				</h3>
				<p class="ext-simsig-guided__subtitle">
					{{ $i18n( 'simsiggamebuilder-guided-subtitle' ).text() }}
				</p>
			</div>
			<div class="ext-simsig-guided__dots" aria-hidden="true">
				<span
					v-for="dot in 3"
					:key="dot"
					class="ext-simsig-guided__dot"
					:class="{ 'ext-simsig-guided__dot--on': dot === stepNumber }"
				></span>
			</div>
		</div>

		<!-- Step 1 lives in the player picker above this panel. -->
		<div v-if="!hasPlayers" class="ext-simsig-guided__body">
			<h4 class="ext-simsig-guided__step">
				{{ $i18n( 'simsiggamebuilder-step-players' ).text() }}
			</h4>
			<cdx-message type="notice" :inline="true">
				{{ $i18n( 'simsiggamebuilder-players-none' ).text() }}
			</cdx-message>
		</div>

		<div v-else-if="!chainMembers.length" class="ext-simsig-guided__body">
			<h4 class="ext-simsig-guided__step">
				{{ $i18n( 'simsiggamebuilder-step-start' ).text() }}
			</h4>

			<cdx-message v-if="!startCandidates.length" type="warning">
				{{ $i18n( 'simsiggamebuilder-step-start-empty' ).text() }}
			</cdx-message>

			<ul v-else class="ext-simsig-guided__rows">
				<li v-for="candidate in startCandidates" :key="candidate.id">
					<button
						type="button"
						class="ext-simsig-row ext-simsig-row--pick"
						@click="startChain( candidate.id )"
					>
						<span class="ext-simsig-row__main">
							<span class="ext-simsig-row__name">{{ candidate.name }}</span>
							<span class="ext-simsig-row__meta">{{ candidate.meta }}</span>
						</span>
						<span class="ext-simsig-badge ext-simsig-badge--host">
							{{ $i18n( 'simsiggamebuilder-role-host' ).text() }}
						</span>
					</button>
				</li>
			</ul>
		</div>

		<div v-else class="ext-simsig-guided__body">
			<div class="ext-simsig-guided__stephead">
				<h4 class="ext-simsig-guided__step">
					{{ $i18n( 'simsiggamebuilder-step-build', chainMembers.length ).text() }}
				</h4>
				<cdx-button weight="quiet" @click="resetChain">
					<cdx-icon :icon="cdxIconUndo"></cdx-icon>
					{{ $i18n( 'simsiggamebuilder-step-build-restart' ).text() }}
				</cdx-button>
			</div>

			<ol class="ext-simsig-guided__rows ext-simsig-guided__rows--chain">
				<li v-for="member in chainRows" :key="member.id">
					<div
						class="ext-simsig-row"
						:class="{ 'ext-simsig-row--host': member.isHost }"
					>
						<span class="ext-simsig-row__main">
							<span
								class="ext-simsig-badge"
								:class="member.isHost ?
									'ext-simsig-badge--host' : 'ext-simsig-badge--client'"
							>{{ member.role }}</span>
							<span class="ext-simsig-row__name">{{ member.name }}</span>
						</span>
						<span class="ext-simsig-row__meta">{{ member.owners }}</span>
					</div>
				</li>
			</ol>

			<h5 class="ext-simsig-guided__connects">
				{{ $i18n( 'simsiggamebuilder-step-build-connects' ).text() }}
			</h5>

			<cdx-message
				v-if="!frontier.length"
				type="success"
				:inline="true">
				{{ $i18n( 'simsiggamebuilder-step-build-complete' ).text() }}
			</cdx-message>

			<ul v-else class="ext-simsig-guided__rows">
				<li v-for="option in frontier" :key="option.id">
					<button
						type="button"
						class="ext-simsig-row ext-simsig-row--add"
						@click="addToChain( option.id )"
					>
						<span class="ext-simsig-row__main">
							<span class="ext-simsig-row__name">
								<cdx-icon :icon="cdxIconAdd" size="small"></cdx-icon>
								{{ option.name }}
							</span>
							<span class="ext-simsig-row__meta">{{ option.meta }}</span>
						</span>
						<span class="ext-simsig-badge ext-simsig-badge--add">
							{{ $i18n( 'simsiggamebuilder-step-build-add' ).text() }}
						</span>
					</button>
				</li>
			</ul>

			<cdx-button class="ext-simsig-guided__back" @click="removeLast">
				<cdx-icon :icon="cdxIconArrowPrevious"></cdx-icon>
				{{ $i18n( 'simsiggamebuilder-step-build-removelast' ).text() }}
			</cdx-button>
		</div>
	</div>
</template>

<script>
const { computed, defineComponent, ref, watch } = require( 'vue' );
const { CdxButton, CdxIcon, CdxMessage } = require( '../codex.js' );
const { cdxIconAdd, cdxIconArrowPrevious, cdxIconUndo } = require( '../icons.json' );
const { buildAdjacency } = require( '../chains.js' );
const { formatOwners, META_SEPARATOR } = require( '../format.js' );

module.exports = exports = defineComponent( {
	name: 'GuidedBuilder',

	components: {
		CdxButton,
		CdxIcon,
		CdxMessage
	},

	props: {
		simsById: {
			type: Object,
			required: true
		},
		connections: {
			type: Array,
			required: true
		},
		hostableIds: {
			type: Array,
			required: true
		},
		ownersBySim: {
			type: Object,
			required: true
		},
		hasPlayers: {
			type: Boolean,
			required: true
		}
	},

	setup( props ) {
		// The chain in build order: the first entry is the host, everything after
		// it was attached to something already in the list.
		const chainMembers = ref( [] );

		// Adjacency over every simulation, not just the owned ones: a chain grows
		// along real links, and whether the far end is usable is a separate check.
		const adjacency = computed(
			() => buildAdjacency( Object.keys( props.simsById ).map( Number ), props.connections )
		);

		const stepNumber = computed( () => {
			if ( !props.hasPlayers ) {
				return 1;
			}
			return chainMembers.value.length ? 3 : 2;
		} );

		function resetChain() {
			chainMembers.value = [];
		}

		/**
		 * @param {number} simId
		 */
		function startChain( simId ) {
			chainMembers.value = [ simId ];
		}

		/**
		 * @param {number} simId
		 */
		function addToChain( simId ) {
			chainMembers.value.push( simId );
		}

		function removeLast() {
			chainMembers.value.pop();
		}

		// Changing who is playing can pull a simulation out from under the chain.
		// Everything after the first entry that stopped being usable is dropped:
		// each of those was attached to something earlier, so cutting from there
		// leaves the rest still joined up.
		function pruneChain() {
			if ( !chainMembers.value.length ) {
				return;
			}

			const hostable = new Set( props.hostableIds );

			const firstInvalid = chainMembers.value.findIndex(
				( simId ) => !hostable.has( simId )
			);

			if ( firstInvalid !== -1 ) {
				chainMembers.value = chainMembers.value.slice( 0, firstInvalid );
			}
		}

		watch( () => props.hostableIds, pruneChain );

		const startCandidates = computed( () => props.hostableIds.map( ( simId ) => ( {
			id: simId,
			name: props.simsById[ simId ].name,
			meta: metaFor( simId )
		} ) ) );

		/**
		 * @param {number} simId
		 * @return {string}
		 */
		function metaFor( simId ) {
			const sim = props.simsById[ simId ];
			const owners = formatOwners( props.ownersBySim[ simId ] );

			return sim.region ? sim.region + META_SEPARATOR + owners : owners;
		}

		const chainRows = computed( () => chainMembers.value.map( ( simId, index ) => ( {
			id: simId,
			name: props.simsById[ simId ].name,
			isHost: index === 0,
			role: index === 0 ?
				mw.msg( 'simsiggamebuilder-role-host' ) :
				mw.msg( 'simsiggamebuilder-role-client' ),
			owners: formatOwners( props.ownersBySim[ simId ] )
		} ) ) );

		// Anything linked to the chain that somebody selected can host. Owning a
		// simulation is not enough: every simulation in a chain has to be hosted
		// by one of its owners, so one owned only by players who cannot host is
		// no more usable than one nobody owns.
		const frontier = computed( () => {
			const members = new Set( chainMembers.value );
			const hostable = new Set( props.hostableIds );
			const reachable = new Map();

			chainMembers.value.forEach( ( memberId ) => {
				( adjacency.value.get( memberId ) || [] ).forEach( ( neighbourId ) => {
					if ( members.has( neighbourId ) || !hostable.has( neighbourId ) ) {
						return;
					}
					if ( !reachable.has( neighbourId ) ) {
						reachable.set( neighbourId, memberId );
					}
				} );
			} );

			return [ ...reachable.entries() ]
				.map( ( entry ) => {
					const [ simId, viaId ] = entry;

					return {
						id: simId,
						name: props.simsById[ simId ].name,
						meta: mw.msg(
							'simsiggamebuilder-step-build-via',
							props.simsById[ viaId ].name
						) + META_SEPARATOR + formatOwners( props.ownersBySim[ simId ] )
					};
				} )
				.sort( ( a, b ) => a.name.localeCompare( b.name ) );
		} );

		return {
			chainMembers,
			stepNumber,
			startCandidates,
			chainRows,
			frontier,
			startChain,
			addToChain,
			removeLast,
			resetChain,
			cdxIconAdd,
			cdxIconArrowPrevious,
			cdxIconUndo
		};
	}
} );
</script>

<style lang="less">
@import 'mediawiki.skin.variables.less';

.ext-simsig-guided {
	border: @border-base;
	border-radius: @border-radius-base;

	&__head {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		padding: @spacing-75 @spacing-100;
		border-bottom: @border-base;

		> * + * {
			margin-inline-start: @spacing-50;
		}
	}

	&__title {
		margin: 0;
		font-size: @font-size-medium;
	}

	&__subtitle {
		margin: @spacing-25 0 0;
		color: @color-subtle;
		font-size: @font-size-small;
	}

	&__dots {
		display: flex;
		flex: none;
		padding-top: @spacing-25;

		> * + * {
			margin-inline-start: @spacing-25;
		}
	}

	&__dot {
		width: @spacing-25;
		height: @spacing-25;
		border-radius: @border-radius-circle;
		background-color: @background-color-interactive;

		&--on {
			background-color: @background-color-progressive;
		}
	}

	&__body {
		padding: @spacing-100;
	}

	&__step {
		margin: 0 0 @spacing-75;
		font-size: @font-size-small;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: @color-subtle;
	}

	&__stephead {
		display: flex;
		justify-content: space-between;
		align-items: baseline;

		> * + * {
			margin-inline-start: @spacing-50;
		}

		.ext-simsig-guided__step {
			margin-bottom: @spacing-75;
		}
	}

	&__connects {
		margin: @spacing-100 0 @spacing-50;
		font-size: @font-size-small;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: @color-subtle;
	}

	&__rows {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;

		li {
			margin: 0;
		}

		li + li {
			margin-top: @spacing-35;
		}
	}

	&__back {
		margin-top: @spacing-100;
	}
}

// The chain rows put the role badge beside the name rather than above it.
.ext-simsig-guided__rows--chain .ext-simsig-row__main {
	flex-direction: row;
	align-items: center;

	> * + * {
		margin-top: 0;
		margin-inline-start: @spacing-50;
	}
}
</style>

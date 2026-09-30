<template>
	<div class="ext-simsig-map">
		<h3 class="ext-simsig-map__heading">
			{{ $i18n( 'simsiggamebuilder-map-heading' ).text() }}
		</h3>

		<cdx-message v-if="!connections.length" type="notice">
			{{ $i18n( 'simsiggamebuilder-map-empty' ).text() }}
		</cdx-message>

		<cdx-message v-else-if="tooLarge" type="notice">
			{{ $i18n( 'simsiggamebuilder-map-toolarge', mapSimLimit ).text() }}
		</cdx-message>

		<template v-else>
			<svg
				class="ext-simsig-map__svg"
				:viewBox="`0 0 ${ viewWidth } ${ viewHeight }`"
				role="img"
				:aria-label="$i18n( 'simsiggamebuilder-map-heading' ).text()"
				preserveAspectRatio="xMidYMid meet"
			>
				<line
					v-for="edge in edges"
					:key="edge.key"
					class="ext-simsig-map__edge"
					:class="'ext-simsig-map__edge--' + edge.state"
					:x1="edge.x1"
					:y1="edge.y1"
					:x2="edge.x2"
					:y2="edge.y2"
					:stroke="edge.colour"
				/>
				<g
					v-for="node in nodes"
					:key="node.id"
					class="ext-simsig-map__node"
					:class="'ext-simsig-map__node--' + node.state"
				>
					<circle
						class="ext-simsig-map__dot"
						:cx="node.x"
						:cy="node.y"
						:r="node.radius"
						:fill="node.colour"
					/>
					<text
						v-if="node.showLabel"
						class="ext-simsig-map__label"
						:x="node.x + node.radius + 4"
						:y="node.y + 4"
						font-size="11"
					>{{ node.name }}</text>
				</g>
			</svg>

			<ul class="ext-simsig-map__legend">
				<li
					v-for="item in legend"
					:key="item.key"
					class="ext-simsig-map__legenditem"
				>
					<span
						class="ext-simsig-map__swatch"
						:class="'ext-simsig-map__swatch--' + item.key"
					></span>
					{{ item.label }}
				</li>
			</ul>
		</template>
	</div>
</template>

<script>
const { computed, defineComponent, ref, watch } = require( 'vue' );
const { CdxMessage } = require( '../codex.js' );
const { computeLayout } = require( '../layout.js' );

/** Coordinate space the layout is solved in; the SVG scales to fit. */
const VIEW_WIDTH = 900;
const VIEW_HEIGHT = 620;

/** Past this many simulations every label overlaps, so only owned ones get one. */
const LABEL_ALL_LIMIT = 80;

module.exports = exports = defineComponent( {
	name: 'ChainMap',

	components: {
		CdxMessage
	},

	props: {
		active: {
			type: Boolean,
			required: true
		},
		sims: {
			type: Array,
			required: true
		},
		connections: {
			type: Array,
			required: true
		},
		ownedIds: {
			type: Array,
			required: true
		},
		hostableIds: {
			type: Array,
			required: true
		},
		unhostable: {
			type: Array,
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
		mapSimLimit: {
			type: Number,
			required: true
		}
	},

	setup( props ) {
		const positions = ref( {} );
		const tooLarge = computed( () => props.sims.length > props.mapSimLimit );

		// Solving the layout is the expensive part and depends only on the
		// simulations and their links, never on who is playing, so do it once and
		// only when somebody actually opens this tab.
		function ensureLayout() {
			if (
				Object.keys( positions.value ).length ||
				tooLarge.value ||
				!props.sims.length ||
				!props.connections.length
			) {
				return;
			}

			positions.value = computeLayout(
				props.sims, props.connections, VIEW_WIDTH, VIEW_HEIGHT
			);
		}

		watch( () => props.active, ( isActive ) => {
			if ( isActive ) {
				ensureLayout();
			}
		}, { immediate: true } );

		const colourForChain = ( simId ) => {
			const index = props.chainIndex[ simId ];

			return index === undefined ?
				null :
				props.chainColours[ index % props.chainColours.length ];
		};

		const stateFor = ( simId, owned, hostable, unhostableSet ) => {
			if ( props.chainIndex[ simId ] !== undefined ) {
				return 'chain';
			}
			if ( unhostableSet.has( simId ) ) {
				return 'unhostable';
			}
			if ( hostable.has( simId ) ) {
				return 'standalone';
			}
			return owned.has( simId ) ? 'standalone' : 'unowned';
		};

		const nodes = computed( () => {
			const owned = new Set( props.ownedIds );
			const hostable = new Set( props.hostableIds );
			const unhostableSet = new Set( props.unhostable );
			const labelAll = props.sims.length <= LABEL_ALL_LIMIT;

			return props.sims
				.filter( ( sim ) => positions.value[ sim.id ] )
				.map( ( sim ) => {
					const position = positions.value[ sim.id ];
					const state = stateFor( sim.id, owned, hostable, unhostableSet );
					const isOwned = owned.has( sim.id );

					return {
						id: sim.id,
						name: sim.name,
						x: position.x,
						y: position.y,
						state: state,
						radius: isOwned ? 7 : 4,
						colour: colourForChain( sim.id ),
						showLabel: labelAll || isOwned
					};
				} );
		} );

		const edges = computed( () => {
			const owned = new Set( props.ownedIds );

			return props.connections
				.filter( ( pair ) => positions.value[ pair[ 0 ] ] && positions.value[ pair[ 1 ] ] )
				.map( ( pair ) => {
					const [ a, b ] = pair;
					const from = positions.value[ a ];
					const to = positions.value[ b ];
					const chainA = props.chainIndex[ a ];
					const sameChain = chainA !== undefined && chainA === props.chainIndex[ b ];

					let state = 'idle';
					if ( sameChain ) {
						state = 'chain';
					} else if ( owned.has( a ) && owned.has( b ) ) {
						state = 'owned';
					}

					return {
						key: a + '-' + b,
						x1: from.x,
						y1: from.y,
						x2: to.x,
						y2: to.y,
						state: state,
						colour: sameChain ? colourForChain( a ) : null
					};
				} );
		} );

		const legend = computed( () => [
			{ key: 'chain', label: mw.msg( 'simsiggamebuilder-map-legend-chain' ) },
			{ key: 'standalone', label: mw.msg( 'simsiggamebuilder-map-legend-standalone' ) },
			{ key: 'unhostable', label: mw.msg( 'simsiggamebuilder-map-legend-unhostable' ) },
			{ key: 'unowned', label: mw.msg( 'simsiggamebuilder-map-legend-unowned' ) }
		] );

		return {
			viewWidth: VIEW_WIDTH,
			viewHeight: VIEW_HEIGHT,
			tooLarge,
			nodes,
			edges,
			legend
		};
	}
} );
</script>

<style lang="less">
@import 'mediawiki.skin.variables.less';

.ext-simsig-map {
	&__heading {
		margin-top: 0;
		font-size: @font-size-small;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: @color-subtle;
	}

	&__svg {
		display: block;
		width: 100%;
		height: auto;
		border: @border-base;
		border-radius: @border-radius-base;
		background-color: @background-color-base;
	}

	&__edge {
		stroke-width: 1;
		stroke: @color-placeholder;
		opacity: 0.35;

		&--owned {
			stroke-width: 1.5;
			opacity: 0.7;
		}

		&--chain {
			stroke-width: 3;
			opacity: 1;
		}
	}

	&__dot {
		stroke-width: 2;
		stroke: @color-placeholder;
		fill: @background-color-interactive;
	}

	// Sized by a font-size attribute on the element so it stays in SVG user
	// units and scales with the viewBox rather than the page font size.
	&__label {
		fill: @color-subtle;
	}

	&__node {
		&--chain .ext-simsig-map__label {
			fill: @color-base;
			font-weight: @font-weight-bold;
		}

		&--chain .ext-simsig-map__dot {
			stroke: @color-base;
		}

		&--standalone .ext-simsig-map__dot {
			stroke: @color-warning;
			stroke-dasharray: 3 2;
			fill: @background-color-warning-subtle;
		}

		&--unhostable .ext-simsig-map__dot {
			stroke: @color-error;
			stroke-dasharray: 4 3;
			fill: @background-color-error-subtle;
		}

		&--unowned .ext-simsig-map__label {
			fill: @color-placeholder;
		}
	}

	// Spacing uses margins rather than flexbox gap, which some browsers in
	// MediaWiki's modern support range (Safari before 14.1) do not implement.
	&__legend {
		list-style: none;
		display: flex;
		flex-wrap: wrap;
		margin: @spacing-50 0 0;
		padding: 0;
		font-size: @font-size-small;
		color: @color-subtle;
	}

	&__legenditem {
		display: flex;
		align-items: center;
		margin: 0;
		margin-inline-end: @spacing-100;
		margin-bottom: @spacing-50;
	}

	&__swatch {
		margin-inline-end: @spacing-35;
		width: @spacing-50;
		height: @spacing-50;
		border-radius: @border-radius-circle;
		border: @border-width-base @border-style-base @color-placeholder;
		background-color: @background-color-interactive;

		&--chain {
			border-color: @color-base;
			background-color: @background-color-progressive-subtle;
		}

		&--standalone {
			border-color: @color-warning;
			background-color: @background-color-warning-subtle;
		}

		&--unhostable {
			border-color: @color-error;
			background-color: @background-color-error-subtle;
		}
	}
}
</style>

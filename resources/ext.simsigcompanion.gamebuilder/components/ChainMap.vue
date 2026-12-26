<template>
	<div>
		<h3 class="ext-simsig-chainmap__heading">
			{{ $i18n( 'simsiggamebuilder-map-heading' ).text() }}
		</h3>

		<cdx-message v-if="!connections.length" type="notice">
			{{ $i18n( 'simsiggamebuilder-map-empty' ).text() }}
		</cdx-message>

		<sim-map
			v-else
			:nodes="graph.nodes"
			:edges="graph.edges"
			:info="info"
			:legend="legend"
			:edge-info="edgeInfo"
			:selected="selected"
			@pick="pick"
			@go-to="selected = $event"
		>
			<template #overview>
				<p>{{ $i18n( 'simsiggamebuilder-map-overview' ).text() }}</p>
			</template>
		</sim-map>
	</div>
</template>

<script>
const { computed, defineComponent, ref } = require( 'vue' );
const { CdxMessage } = require( '../codex.js' );
const { SimMap, buildGraph } = require( 'ext.simsigcompanion.map' );
const { formatOwners, META_SEPARATOR } = require( '../format.js' );

module.exports = exports = defineComponent( {
	name: 'ChainMap',

	components: {
		CdxMessage,
		SimMap
	},

	props: {
		sims: {
			type: Array,
			required: true
		},
		connections: {
			type: Array,
			required: true
		},
		ownersBySim: {
			type: Object,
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
		colourBySim: {
			type: Object,
			required: true
		}
	},

	setup( props ) {
		const graph = buildGraph( props.sims, props.connections );
		const selected = ref( null );

		const legend = [
			{ state: 'chain', label: mw.msg( 'simsiggamebuilder-map-legend-chain' ) },
			{ state: 'standalone', label: mw.msg( 'simsiggamebuilder-map-legend-standalone' ) },
			{ state: 'unhostable', label: mw.msg( 'simsiggamebuilder-map-legend-unhostable' ) },
			{ state: 'unowned', label: mw.msg( 'simsiggamebuilder-map-legend-unowned' ) }
		];

		const colourFor = ( simId ) => props.chainIndex[ simId ] === undefined ?
			null :
			props.colourBySim[ simId ];

		const info = computed( () => {
			const unhostable = new Set( props.unhostable );
			const result = {};

			graph.nodes.forEach( ( node ) => {
				const owners = props.ownersBySim[ node.id ];
				let state = 'unowned';
				if ( props.chainIndex[ node.id ] !== undefined ) {
					state = 'chain';
				} else if ( unhostable.has( node.id ) ) {
					state = 'unhostable';
				} else if ( owners ) {
					state = 'standalone';
				}

				result[ node.id ] = {
					state,
					colour: colourFor( node.id ),
					label: legend.find( ( item ) => item.state === state ).label +
						( owners ? META_SEPARATOR + formatOwners( owners ) : '' )
				};
			} );

			return result;
		} );

		const edgeInfo = ( a, b ) => {
			const chain = props.chainIndex[ a ];

			if ( chain === undefined || chain !== props.chainIndex[ b ] ) {
				return null;
			}

			// Links between regions keep the default colour.
			return {
				state: 'chain',
				colour: colourFor( a ) === colourFor( b ) ? colourFor( a ) : null
			};
		};

		const pick = ( simId ) => {
			selected.value = simId === selected.value ? null : simId;
		};

		return { graph, selected, legend, info, edgeInfo, pick };
	}
} );
</script>

<style lang="less">
@import 'mediawiki.skin.variables.less';

.ext-simsig-chainmap__heading {
	margin-top: 0;
	font-size: @font-size-small;
	text-transform: uppercase;
	letter-spacing: 0.06em;
	color: @color-subtle;
}
</style>

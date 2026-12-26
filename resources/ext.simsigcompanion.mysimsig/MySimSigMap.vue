<template>
	<div class="ext-simsig-mymap">
		<cdx-toggle-button-group
			:model-value="mode"
			:buttons="modes"
			:aria-label="$i18n( 'mysimsig-view-label' ).text()"
			@update:model-value="setMode"
		></cdx-toggle-button-group>

		<sim-map
			v-if="mode === 'map'"
			class="ext-simsig-mymap__map"
			:nodes="graph.nodes"
			:edges="graph.edges"
			:info="info"
			:legend="legend"
			:selected="selected"
			@pick="pick"
			@go-to="selected = $event"
		>
			<template #toolbar>
				<cdx-toggle-switch v-model="marking">
					{{ $i18n( 'mysimsig-map-marking' ).text() }}
				</cdx-toggle-switch>
			</template>

			<template #actions="{ simId }">
				<cdx-button
					v-if="!simsById[ simId ].free"
					action="progressive"
					@click="toggle( simId )"
				>
					{{ owned.has( simId ) ?
						$i18n( 'mysimsig-map-markunowned' ).text() :
						$i18n( 'mysimsig-map-markowned' ).text() }}
				</cdx-button>
			</template>

			<template #overview="{ goTo }">
				<p>
					<strong>
						{{ $i18n( 'mysimsig-map-count', ownedCount, paidCount ).text() }}
					</strong>
				</p>
				<p>{{ $i18n( 'mysimsig-map-help' ).text() }}</p>

				<template v-if="suggestions.length">
					<h4 class="ext-simsig-map__subtitle">
						{{ $i18n( 'mysimsig-map-suggestions' ).text() }}
					</h4>
					<ul class="ext-simsig-map__list">
						<li v-for="item in suggestions" :key="item.id">
							<button
								type="button"
								class="ext-simsig-map__row"
								@click="goTo( item.id )"
							>
								<strong>{{ item.name }}</strong>
								<span
									v-i18n-html:mysimsig-map-suggestion-links="[ item.count ]"
								></span>
							</button>
						</li>
					</ul>
				</template>
			</template>
		</sim-map>
	</div>
</template>

<script>
const { computed, defineComponent, onBeforeUnmount, ref } = require( 'vue' );
const { CdxButton, CdxToggleButtonGroup, CdxToggleSwitch } = require( './codex.js' );
const { SimMap, buildGraph, rankSuggestions } = require( 'ext.simsigcompanion.map' );

const MAX_SUGGESTIONS = 8;

/**
 * A map view of the ownership form.
 *
 * The form's checkboxes stay the only record of what is owned. The map reads
 * and flips them, so saving works the same from either view and simulations that
 * are not on the map are still submitted.
 */
module.exports = exports = defineComponent( {
	name: 'MySimSigMap',

	components: {
		CdxButton,
		CdxToggleButtonGroup,
		CdxToggleSwitch,
		SimMap
	},

	props: {
		form: {
			type: HTMLFormElement,
			required: true
		}
	},

	setup( props ) {
		const { sims, connections } = mw.config.get( 'wgMySimSigMap' );
		const graph = buildGraph( sims, connections );
		const table = props.form.querySelector( 'table' );

		const simsById = {};
		sims.forEach( ( sim ) => {
			simsById[ sim.id ] = sim;
		} );
		const paid = sims.filter( ( sim ) => !sim.free );

		const checkboxFor = ( simId ) => props.form.elements[ 'owned_' + simId ];
		const readOwned = () => new Set(
			paid.map( ( sim ) => sim.id ).filter( ( simId ) => checkboxFor( simId ).checked )
		);

		const owned = ref( readOwned() );
		const sync = () => {
			owned.value = readOwned();
		};
		props.form.addEventListener( 'change', sync );
		onBeforeUnmount( () => props.form.removeEventListener( 'change', sync ) );

		const mode = ref( 'list' );
		const modes = [
			{ value: 'list', label: mw.msg( 'mysimsig-view-list' ) },
			{ value: 'map', label: mw.msg( 'mysimsig-view-map' ) }
		];
		const setMode = ( value ) => {
			// The browser may have restored the form after this was set up.
			sync();
			mode.value = value;
			table.style.display = value === 'map' ? 'none' : '';
		};

		const labels = {
			owned: mw.msg( 'mysimsig-map-owned' ),
			free: mw.msg( 'mysimsig-map-free' ),
			unowned: mw.msg( 'mysimsig-map-unowned' )
		};
		const legend = Object.keys( labels )
			.map( ( state ) => ( { state, label: labels[ state ] } ) );

		const info = computed( () => {
			const result = {};
			graph.nodes.forEach( ( node ) => {
				let state = owned.value.has( node.id ) ? 'owned' : 'unowned';
				if ( simsById[ node.id ].free ) {
					state = 'free';
				}
				result[ node.id ] = { state, label: labels[ state ] };
			} );
			return result;
		} );

		const suggestions = computed( () => {
			const held = new Set( owned.value );
			sims.filter( ( sim ) => sim.free ).forEach( ( sim ) => held.add( sim.id ) );
			return rankSuggestions( graph.nodes, held ).slice( 0, MAX_SUGGESTIONS );
		} );

		const toggle = ( simId ) => {
			const checkbox = checkboxFor( simId );
			checkbox.checked = !checkbox.checked;
			sync();
		};

		const selected = ref( null );
		const marking = ref( false );
		const pick = ( simId ) => {
			if ( marking.value && simId !== null ) {
				if ( !simsById[ simId ].free ) {
					toggle( simId );
				}
				return;
			}
			selected.value = simId === selected.value ? null : simId;
		};

		return {
			graph,
			simsById,
			owned,
			ownedCount: computed( () => owned.value.size ),
			paidCount: paid.length,
			mode,
			modes,
			setMode,
			legend,
			info,
			suggestions,
			toggle,
			selected,
			marking,
			pick
		};
	}
} );
</script>

<style lang="less">
@import 'mediawiki.skin.variables.less';

.ext-simsig-mymap {
	margin: @spacing-75 0;

	&__map {
		margin-top: @spacing-75;
	}
}
</style>

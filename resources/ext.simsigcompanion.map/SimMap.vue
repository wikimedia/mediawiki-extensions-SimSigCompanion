<template>
	<div class="ext-simsig-map">
		<cdx-message v-if="!nodes.length" type="notice">
			{{ $i18n( 'simsigmap-empty' ).text() }}
		</cdx-message>

		<template v-else>
			<div class="ext-simsig-map__toolbar">
				<cdx-text-input
					v-model="search"
					class="ext-simsig-map__search"
					input-type="search"
					list="ext-simsig-map-names"
					autocomplete="off"
					:aria-label="$i18n( 'simsigmap-find' ).text()"
					:placeholder="$i18n( 'simsigmap-find' ).text()"
					@update:model-value="find( false )"
					@keydown.enter.prevent="find( true )"
				></cdx-text-input>
				<datalist id="ext-simsig-map-names">
					<option
						v-for="name in names"
						:key="name"
						:value="name"
					></option>
				</datalist>

				<slot name="toolbar"></slot>

				<div class="ext-simsig-map__zoom">
					<cdx-button
						:aria-label="$i18n( 'simsigmap-zoomout' ).text()"
						@click="zoomBy( 1 / ZOOM_STEP )"
					>
						<cdx-icon :icon="cdxIconSubtract"></cdx-icon>
					</cdx-button>
					<cdx-button
						:aria-label="$i18n( 'simsigmap-zoomin' ).text()"
						@click="zoomBy( ZOOM_STEP )"
					>
						<cdx-icon :icon="cdxIconAdd"></cdx-icon>
					</cdx-button>
					<cdx-button @click="showAll">
						{{ $i18n( 'simsigmap-whole' ).text() }}
					</cdx-button>
				</div>
			</div>

			<div class="ext-simsig-map__body">
				<svg
					ref="svg"
					class="ext-simsig-map__svg"
					:class="{
						'ext-simsig-map__svg--picked': selectedNode,
						'ext-simsig-map__svg--dragging': dragging
					}"
					v-bind="svgAttributes"
					role="group"
					:aria-label="$i18n( 'simsigmap-label' ).text()"
					@wheel="onWheel"
					@pointerdown="onPointerDown"
					@pointermove="onPointerMove"
					@pointerup="onPointerUp"
					@pointercancel="onPointerUp"
					@keydown.esc="$emit( 'pick', null )"
				>
					<path
						v-for="edge in drawnEdges"
						:key="edge.key"
						class="ext-simsig-map__edge"
						:class="edge.classes"
						:d="edge.path"
						:style="{ stroke: edge.colour }"
					/>
					<g
						v-for="node in drawnNodes"
						:key="node.id"
						class="ext-simsig-map__node"
						:class="node.classes"
						:transform="`translate( ${ node.x } ${ node.y } )`"
						:data-sim-id="node.id"
						tabindex="0"
						role="button"
						:aria-label="node.label"
						:aria-pressed="node.id === selected ? 'true' : 'false'"
						@keydown.enter.prevent="$emit( 'pick', node.id )"
						@keydown.space.prevent="$emit( 'pick', node.id )"
						@focus="onFocus( $event, node )"
					>
						<rect
							class="ext-simsig-map__box"
							:x="-BOX_WIDTH / 2"
							:y="-BOX_HEIGHT / 2"
							:width="BOX_WIDTH"
							:height="BOX_HEIGHT"
							rx="3"
							:style="{ stroke: node.colour }"
						/>
						<text
							v-for="( line, index ) in node.lines"
							:key="index"
							class="ext-simsig-map__name"
							:y="( index - ( node.lines.length - 1 ) / 2 ) * LINE_HEIGHT"
							font-size="18"
						>{{ line }}</text>
					</g>
				</svg>

				<div class="ext-simsig-map__panel" aria-live="polite">
					<template v-if="selectedNode">
						<h4 class="ext-simsig-map__title">
							{{ selectedNode.name }}
						</h4>
						<p>{{ info[ selectedNode.id ].label }}</p>

						<div class="ext-simsig-map__actions">
							<slot name="actions" :sim-id="selectedNode.id"></slot>
							<cdx-button @click="$emit( 'pick', null )">
								{{ $i18n( 'simsigmap-clear' ).text() }}
							</cdx-button>
						</div>

						<p v-if="!neighbours.length">
							{{ $i18n( 'simsigmap-noconnections' ).text() }}
						</p>
						<template v-else>
							<h5 class="ext-simsig-map__subtitle">
								{{ $i18n( 'simsigmap-connects', neighbours.length ).text() }}
							</h5>
							<ul class="ext-simsig-map__list">
								<li v-for="node in neighbours" :key="node.id">
									<button
										type="button"
										class="ext-simsig-map__row"
										@click="goTo( node.id )"
									>
										<strong>{{ node.name }}</strong>
										<span>{{ info[ node.id ].label }}</span>
									</button>
								</li>
							</ul>
						</template>
					</template>

					<slot
						v-else
						name="overview"
						:go-to="goTo"
					></slot>
				</div>
			</div>

			<ul class="ext-simsig-map__legend">
				<li
					v-for="item in legend"
					:key="item.state"
					class="ext-simsig-map__legenditem"
				>
					<svg
						class="ext-simsig-map__swatch"
						:class="'ext-simsig-map__node--' + item.state"
						viewBox="-84 -42 168 84"
						aria-hidden="true"
					>
						<rect
							class="ext-simsig-map__box"
							x="-76"
							y="-34"
							width="152"
							height="68"
						/>
					</svg>
					{{ item.label }}
				</li>
			</ul>
			<p class="ext-simsig-map__hint">
				{{ $i18n( 'simsigmap-hint' ).text() }}
			</p>
		</template>
	</div>
</template>

<script>
const { computed, defineComponent, onBeforeUnmount, onMounted, reactive, ref } = require( 'vue' );
const { CdxButton, CdxIcon, CdxMessage, CdxTextInput } = require( './codex.js' );
const { cdxIconAdd, cdxIconSubtract } = require( './icons.json' );
const { findNode } = require( './graph.js' );

/** Sizes in the same units as map-layout.json. */
const BOX_WIDTH = 152;
const BOX_HEIGHT = 60;
const LINE_HEIGHT = 21;
const MARGIN = 60;

const ZOOM_STEP = 1.35;

/** Screen pixels per map unit. */
const MAX_SCALE = 2.5;
const READABLE_SCALE = 0.65;

/** A pointer that moves further than this is dragging, not clicking. */
const CLICK_DISTANCE = 6;

module.exports = exports = defineComponent( {
	name: 'SimMap',

	components: {
		CdxButton,
		CdxIcon,
		CdxMessage,
		CdxTextInput
	},

	props: {
		/** From buildGraph(). */
		nodes: {
			type: Array,
			required: true
		},
		/** From buildGraph(). */
		edges: {
			type: Array,
			required: true
		},
		/** Simulation ID to `{ state, label, colour }`. */
		info: {
			type: Object,
			required: true
		},
		/** `{ state, label }` for each state in use. */
		legend: {
			type: Array,
			required: true
		},
		/** Given both simulation IDs, returns `{ state, colour }` or null. */
		edgeInfo: {
			type: Function,
			default: () => null
		},
		selected: {
			type: Number,
			default: null
		}
	},

	emits: [
		/** A simulation ID was picked on the map, or null to clear. */
		'pick',
		/** A simulation ID was reached from search or a list. */
		'go-to'
	],

	setup( props, { emit } ) {
		const svg = ref( null );
		const search = ref( '' );
		const dragging = ref( false );
		const pointers = new Map();

		const nodesById = computed(
			() => new Map( props.nodes.map( ( node ) => [ node.id, node ] ) )
		);
		const names = computed( () => props.nodes.map( ( node ) => node.name ).sort() );
		const selectedNode = computed( () => nodesById.value.get( props.selected ) || null );
		const neighbours = computed( () => selectedNode.value ?
			selectedNode.value.links
				.map( ( id ) => nodesById.value.get( id ) )
				.sort( ( a, b ) => a.name.localeCompare( b.name ) ) :
			[]
		);

		const drawnNodes = computed( () => {
			const near = new Set( selectedNode.value ? selectedNode.value.links : [] );

			return props.nodes.map( ( node ) => {
				const { state, label, colour } = props.info[ node.id ];

				return {
					id: node.id,
					x: node.x,
					y: node.y,
					lines: node.lines,
					colour: colour || null,
					label: mw.msg( 'simsigmap-nodelabel', node.name, label, node.links.length ),
					// The following classes are used here:
					// * ext-simsig-map__node--owned
					// * ext-simsig-map__node--free
					// * ext-simsig-map__node--unowned
					// * ext-simsig-map__node--chain
					// * ext-simsig-map__node--standalone
					// * ext-simsig-map__node--unhostable
					classes: {
						[ 'ext-simsig-map__node--' + state ]: true,
						'ext-simsig-map__node--near': near.has( node.id ),
						'ext-simsig-map__node--selected': node.id === props.selected
					}
				};
			} );
		} );

		const drawnEdges = computed( () => props.edges.map( ( edge ) => {
			const { state, colour } = props.edgeInfo( edge.a, edge.b ) || {};

			return {
				key: edge.key,
				path: edge.path,
				colour: colour || null,
				// The following classes are used here:
				// * ext-simsig-map__edge--chain
				// * ext-simsig-map__edge--near
				classes: {
					[ 'ext-simsig-map__edge--' + state ]: !!state,
					'ext-simsig-map__edge--near':
						props.selected !== null &&
						( edge.a === props.selected || edge.b === props.selected )
				}
			};
		} ) );

		// The visible part of the map, in map units. The browser fits this inside
		// the element, so it needs no measuring unless somebody zooms or drags.
		const bounds = computed( () => {
			const xs = props.nodes.map( ( node ) => node.x );
			const ys = props.nodes.map( ( node ) => node.y );
			const x = Math.min( ...xs ) - BOX_WIDTH / 2 - MARGIN;
			const y = Math.min( ...ys ) - BOX_HEIGHT / 2 - MARGIN;

			return {
				x,
				y,
				w: Math.max( ...xs ) + BOX_WIDTH / 2 + MARGIN - x,
				h: Math.max( ...ys ) + BOX_HEIGHT / 2 + MARGIN - y
			};
		} );
		const view = reactive( props.nodes.length ?
			Object.assign( {}, bounds.value ) :
			{ x: 0, y: 0, w: 1, h: 1 }
		);

		// MediaWiki's template parser lowercases bound attribute names, and SVG
		// ignores "viewbox", so this cannot be written as :viewBox in the template.
		const svgAttributes = computed( () => ( {
			viewBox: [ view.x, view.y, view.w, view.h ].join( ' ' )
		} ) );

		function showAll() {
			Object.assign( view, bounds.value );
		}

		/**
		 * @return {number} Screen pixels per map unit, or 0 while hidden.
		 */
		function getScale() {
			const box = svg.value.getBoundingClientRect();
			return Math.min( box.width / view.w, box.height / view.h );
		}

		/**
		 * @param {number} clientX
		 * @param {number} clientY
		 * @return {Object} The same point in map units.
		 */
		function toMap( clientX, clientY ) {
			const box = svg.value.getBoundingClientRect();
			const scale = getScale();

			return {
				x: view.x + view.w / 2 + ( clientX - box.left - box.width / 2 ) / scale,
				y: view.y + view.h / 2 + ( clientY - box.top - box.height / 2 ) / scale
			};
		}

		/**
		 * @param {number} factor
		 * @param {Object} [about] Map point to keep still; the centre by default.
		 */
		function zoomBy( factor, about ) {
			const scale = getScale();
			if ( !scale ) {
				return;
			}

			const box = svg.value.getBoundingClientRect();
			const smallest = Math.min(
				box.width / bounds.value.w, box.height / bounds.value.h
			) / 2;
			const wanted = Math.min( MAX_SCALE, Math.max( smallest, scale * factor ) );
			const ratio = scale / wanted;
			const point = about || { x: view.x + view.w / 2, y: view.y + view.h / 2 };

			view.x = point.x - ( point.x - view.x ) * ratio;
			view.y = point.y - ( point.y - view.y ) * ratio;
			view.w *= ratio;
			view.h *= ratio;
		}

		/**
		 * @param {number} x
		 * @param {number} y
		 */
		function centreOn( x, y ) {
			const scale = getScale();
			if ( scale && scale < READABLE_SCALE ) {
				zoomBy( READABLE_SCALE / scale );
			}
			view.x = x - view.w / 2;
			view.y = y - view.h / 2;
		}

		/**
		 * Select a simulation from outside the map and bring it into view.
		 *
		 * @param {number} id
		 */
		function goTo( id ) {
			const node = nodesById.value.get( id );
			emit( 'go-to', id );
			centreOn( node.x, node.y );
		}

		/**
		 * @param {boolean} loose Accept a partial name.
		 */
		function find( loose ) {
			const node = findNode( props.nodes, search.value, loose );
			if ( node ) {
				goTo( node.id );
			}
		}

		/**
		 * Keep keyboard users' place on screen.
		 *
		 * @param {FocusEvent} event
		 * @param {Object} node
		 */
		function onFocus( event, node ) {
			// Focus from a click or tap needs no help, and moving would misplace it.
			if ( pointers.size ) {
				return;
			}

			const area = svg.value.getBoundingClientRect();
			const box = event.target.getBoundingClientRect();
			if (
				box.left < area.left || box.right > area.right ||
				box.top < area.top || box.bottom > area.bottom
			) {
				centreOn( node.x, node.y );
			}
		}

		// Plain scrolling is left alone so the map does not trap the page. A
		// trackpad pinch arrives as a wheel event with ctrlKey set.
		function onWheel( event ) {
			if ( !event.ctrlKey && !event.metaKey ) {
				return;
			}
			event.preventDefault();
			zoomBy(
				Math.exp( -event.deltaY * ( event.deltaMode ? 0.05 : 0.005 ) ),
				toMap( event.clientX, event.clientY )
			);
		}

		let travelled = 0;
		let pressedId = null;

		function onPointerDown( event ) {
			if ( event.button ) {
				return;
			}
			if ( !pointers.size ) {
				const target = event.target.closest( '[data-sim-id]' );
				travelled = 0;
				pressedId = target ? Number( target.dataset.simId ) : null;
			}
			pointers.set( event.pointerId, { x: event.clientX, y: event.clientY } );
			svg.value.setPointerCapture( event.pointerId );
		}

		function onPointerMove( event ) {
			const from = pointers.get( event.pointerId );
			if ( !from ) {
				return;
			}

			const to = { x: event.clientX, y: event.clientY };
			const other = [ ...pointers ]
				.filter( ( entry ) => entry[ 0 ] !== event.pointerId )
				.map( ( entry ) => entry[ 1 ] )[ 0 ];
			const scale = getScale();
			// With two fingers down, the point between them moves half as far.
			const share = other ? 0.5 : 1;

			pointers.set( event.pointerId, to );
			travelled += other ?
				CLICK_DISTANCE + 1 :
				Math.abs( to.x - from.x ) + Math.abs( to.y - from.y );

			if ( travelled <= CLICK_DISTANCE ) {
				return;
			}

			dragging.value = true;
			view.x -= ( to.x - from.x ) * share / scale;
			view.y -= ( to.y - from.y ) * share / scale;

			if ( other ) {
				const before = Math.hypot( from.x - other.x, from.y - other.y ) || 1;
				const after = Math.hypot( to.x - other.x, to.y - other.y ) || 1;
				zoomBy(
					after / before,
					toMap( ( to.x + other.x ) / 2, ( to.y + other.y ) / 2 )
				);
			}
		}

		function onPointerUp( event ) {
			if ( !pointers.delete( event.pointerId ) || pointers.size ) {
				return;
			}
			dragging.value = false;
			if ( event.type === 'pointerup' && travelled <= CLICK_DISTANCE ) {
				emit( 'pick', pressedId );
			}
		}

		// On a small screen the whole map is too small to read, so start closer in.
		// The map may be in a hidden tab at first, so wait until it is seen.
		let observer = null;
		onMounted( () => {
			if ( !svg.value ) {
				return;
			}
			observer = new IntersectionObserver( ( entries ) => {
				const scale = getScale();
				if ( !scale || !entries.some( ( entry ) => entry.isIntersecting ) ) {
					return;
				}
				observer.disconnect();
				if ( scale < READABLE_SCALE / 2 ) {
					zoomBy( READABLE_SCALE / scale );
				}
			} );
			observer.observe( svg.value );
		} );
		onBeforeUnmount( () => {
			if ( observer ) {
				observer.disconnect();
			}
		} );

		return {
			BOX_WIDTH,
			BOX_HEIGHT,
			LINE_HEIGHT,
			ZOOM_STEP,
			cdxIconAdd,
			cdxIconSubtract,
			svg,
			search,
			dragging,
			names,
			selectedNode,
			neighbours,
			drawnNodes,
			drawnEdges,
			svgAttributes,
			showAll,
			zoomBy,
			goTo,
			find,
			onFocus,
			onWheel,
			onPointerDown,
			onPointerMove,
			onPointerUp
		};
	}
} );
</script>

<style lang="less">
@import 'mediawiki.skin.variables.less';

// Spacing uses margins rather than flexbox gap, which some browsers in
// MediaWiki's modern support range (Safari before 14.1) do not implement.
.ext-simsig-map {
	&__toolbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		margin-inline-end: -@spacing-100;

		> * {
			margin-bottom: @spacing-50;
			margin-inline-end: @spacing-100;
		}
	}

	&__search.cdx-text-input {
		min-width: 0;
		width: 16em;
	}

	&__zoom {
		display: flex;
		margin-inline-start: auto;

		> * + * {
			margin-inline-start: @spacing-25;
		}
	}

	&__body {
		display: flex;
		border: @border-base;
		border-radius: @border-radius-base;
	}

	&__svg {
		flex: 1 1 0;
		min-width: 0;
		height: 75vh;
		min-height: 20em;
		background-color: @background-color-base;
		cursor: grab;
		touch-action: none;
		user-select: none;

		&--dragging {
			cursor: grabbing;
		}
	}

	&__panel {
		box-sizing: border-box;
		flex: 0 0 18em;
		height: 75vh;
		min-height: 20em;
		overflow-y: auto;
		padding: @spacing-75;
		border-inline-start: @border-base;
		background-color: @background-color-interactive-subtle;
	}

	&__title,
	&__subtitle {
		margin: 0;
		padding: 0;
		font-size: @font-size-large;
	}

	&__subtitle {
		margin-top: @spacing-100;
		font-size: @font-size-medium;
	}

	&__actions > * {
		margin-bottom: @spacing-50;
		margin-inline-end: @spacing-50;
	}

	&__list {
		list-style: none;
		margin: @spacing-50 0 0;
		padding: 0;

		li {
			margin: 0;
			border-top: @border-subtle;
		}
	}

	&__row {
		display: block;
		width: 100%;
		padding: @spacing-50 0;
		border: 0;
		background: none;
		color: @color-base;
		font: inherit;
		text-align: start;
		cursor: @cursor-base--hover;

		&:hover strong {
			text-decoration: underline;
		}

		&:focus-visible {
			outline: @border-width-thick @border-style-base @border-color-progressive--focus;
		}

		span {
			display: block;
			color: @color-subtle;
			font-size: @font-size-small;
		}
	}

	&__edge {
		fill: none;
		stroke: @border-color-interactive;
		stroke-width: 4;
		stroke-linejoin: round;

		&--chain {
			stroke-width: 8;
		}
	}

	&__box {
		fill: @background-color-base;
		stroke: @border-color-interactive;
		stroke-width: 2.5;
	}

	&__name {
		fill: @color-base;
		font-weight: @font-weight-bold;
		text-anchor: middle;
		dominant-baseline: central;
	}

	&__node {
		cursor: @cursor-base--hover;

		&--owned .ext-simsig-map__box {
			fill: @background-color-progressive;
			stroke: @background-color-progressive;
		}

		&--owned .ext-simsig-map__name {
			fill: @color-inverted-fixed;
		}

		&--free .ext-simsig-map__box {
			fill: @background-color-success-subtle;
			stroke: @border-color-success;
		}

		&--chain .ext-simsig-map__box {
			stroke: @color-base;
			stroke-width: 8;
		}

		&--standalone .ext-simsig-map__box {
			fill: @background-color-warning-subtle;
			stroke: @border-color-warning;
			stroke-width: 4;
			stroke-dasharray: 12 6;
		}

		&--unhostable .ext-simsig-map__box {
			fill: @background-color-error-subtle;
			stroke: @border-color-error;
			stroke-width: 4;
			stroke-dasharray: 4 6;
		}
	}

	&__svg--picked {
		.ext-simsig-map__edge,
		.ext-simsig-map__node {
			opacity: 0.35;
		}

		.ext-simsig-map__edge--near,
		.ext-simsig-map__node--near,
		.ext-simsig-map__node--selected {
			opacity: 1;
		}

		.ext-simsig-map__node:focus-visible {
			opacity: 1;
		}

		.ext-simsig-map__edge--near {
			stroke-width: 9;
		}

		.ext-simsig-map__node--selected .ext-simsig-map__box {
			fill: @color-base;
		}

		.ext-simsig-map__node--selected .ext-simsig-map__name {
			fill: @background-color-base;
		}
	}

	&__node:focus-visible {
		outline: 0;
	}

	&__node:focus-visible .ext-simsig-map__box {
		stroke: @color-base;
		stroke-width: 10;
		stroke-dasharray: none;
	}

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
	}

	&__swatch {
		width: 2em;
		height: 1em;
		margin-inline-end: @spacing-35;
	}

	&__hint {
		margin: @spacing-25 0 0;
		font-size: @font-size-small;
		color: @color-subtle;
	}

	@media ( max-width: @max-width-breakpoint-mobile ) {
		&__body {
			flex-direction: column;
		}

		&__svg {
			flex: none;
			width: 100%;
			height: 55vh;
		}

		&__panel {
			flex: none;
			height: auto;
			min-height: 0;
			border-inline-start: 0;
			border-top: @border-base;
		}
	}
}
</style>

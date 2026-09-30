<template>
	<div class="ext-simsig-players">
		<h3 class="ext-simsig-players__heading">
			{{ $i18n( 'simsiggamebuilder-players-heading' ).text() }}
		</h3>

		<div class="ext-simsig-players__list">
			<cdx-toggle-button
				v-for="player in decorated"
				:key="player.id"
				:model-value="player.selected"
				class="ext-simsig-players__player"
				@update:model-value="$emit( 'toggle', player.id )"
			>
				<span
					class="ext-simsig-players__dot"
					:style="{ backgroundColor: player.colour }"
				></span>
				{{ player.name }}
				<cdx-info-chip
					v-if="!player.canHost"
					status="warning"
					:title="player.noHostTooltip"
				>
					{{ $i18n( 'simsiggamebuilder-players-nohost' ).text() }}
				</cdx-info-chip>
			</cdx-toggle-button>
		</div>

		<cdx-message
			v-if="!selectedIds.length"
			type="notice"
			:inline="true">
			{{ $i18n( 'simsiggamebuilder-players-none' ).text() }}
		</cdx-message>
	</div>
</template>

<script>
const { computed, defineComponent } = require( 'vue' );
const { CdxInfoChip, CdxMessage, CdxToggleButton } = require( '../codex.js' );

/**
 * Identity colours for the dot next to each player's name. Purely to make the
 * list quicker to scan — nothing depends on which colour anyone gets.
 */
const PLAYER_COLOURS = [
	'#d4602f', '#3f7fd0', '#2f9d58', '#b07d1e',
	'#8a54a8', '#12907a', '#c2456b', '#5a6b8c'
];

module.exports = exports = defineComponent( {
	name: 'PlayerPicker',

	components: {
		CdxInfoChip,
		CdxMessage,
		CdxToggleButton
	},

	props: {
		players: {
			type: Array,
			required: true
		},
		selectedIds: {
			type: Array,
			required: true
		}
	},

	emits: [ 'toggle' ],

	setup( props ) {
		const selected = computed( () => new Set( props.selectedIds ) );

		const decorated = computed( () => props.players.map( ( player, index ) => Object.assign(
			{},
			player,
			{
				selected: selected.value.has( player.id ),
				colour: PLAYER_COLOURS[ index % PLAYER_COLOURS.length ],
				noHostTooltip: mw.msg(
					'simsiggamebuilder-players-nohost-tooltip',
					player.name
				)
			}
		) ) );

		return { decorated };
	}
} );
</script>

<style lang="less">
@import 'mediawiki.skin.variables.less';

.ext-simsig-players {
	margin-bottom: @spacing-100;

	&__heading {
		font-size: @font-size-medium;
		margin-bottom: @spacing-50;
	}

	// Spacing uses margins rather than flexbox gap, which some browsers in
	// MediaWiki's modern support range (Safari before 14.1) do not implement.
	// Each button carries its own trailing and bottom margin so wrapped lines
	// stay spaced too.
	&__list {
		display: flex;
		flex-wrap: wrap;
	}

	&__player {
		// The button holds a dot, a name and sometimes a chip, so let it lay them
		// out in a row rather than relying on the default single-label spacing.
		display: inline-flex;
		align-items: center;
		margin-inline-end: @spacing-50;
		margin-bottom: @spacing-50;

		// The name between them is a bare text node, so the elements either
		// side of it carry the spacing.
		.cdx-info-chip {
			margin-inline-start: @spacing-35;
		}
	}

	&__dot {
		width: @spacing-35;
		height: @spacing-35;
		margin-inline-end: @spacing-35;
		border-radius: @border-radius-circle;
		flex: none;
	}
}
</style>

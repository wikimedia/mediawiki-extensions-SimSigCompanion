'use strict';

const Vue = require( 'vue' );
const GameBuilder = require( './GameBuilder.vue' );

const mountPoint = document.getElementById( 'ext-simsigcompanion-gamebuilder' );

if ( mountPoint ) {
	Vue.createMwApp( GameBuilder ).mount( mountPoint );
}

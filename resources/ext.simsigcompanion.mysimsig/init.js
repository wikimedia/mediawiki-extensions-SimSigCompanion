'use strict';

const Vue = require( 'vue' );
const MySimSigMap = require( './MySimSigMap.vue' );

const mountPoint = document.getElementById( 'ext-simsigcompanion-mysimsig-map' );
const form = document.querySelector( '#mysimsig-wrapper form' );

if ( mountPoint && form ) {
	Vue.createMwApp( MySimSigMap, { form } ).mount( mountPoint );
}

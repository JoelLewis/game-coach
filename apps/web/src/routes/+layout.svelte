<script lang="ts">
	import '../app.css';
	import favicon from '$lib/assets/favicon.svg';

	let { children } = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<!-- data-theme lives here (not app.html, which this task doesn't own) so board framing and
     chessground overrides in board-themes.css / study-surfaces.css can target it. -->
<div data-theme="study" class="theme-root">
	{@render children()}
</div>

<style>
	.theme-root {
		display: contents;
	}
</style>

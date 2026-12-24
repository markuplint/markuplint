<script>
	import Button from './Button';

	let { label, children } = $props();
</script>

<li title={label}>
	<Button><button>a</button></Button>
	{@render children?.()}
</li>

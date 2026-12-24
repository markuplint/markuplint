<script setup lang="ts">
import Button from './Button';

defineProps<{ title: string }>();
</script>

<template>
	<section :aria-label="title">
		<Button aria-pressed="maybe">a</Button>
		<slot />
	</section>
</template>

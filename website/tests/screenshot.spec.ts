import { expect, test } from '@playwright/test';

const TARGET_PAGES = [
	'/',
	'/docs/guides/selectors',
	'/docs/rules',
	'/docs/rules/permitted-contents',
	'/docs/configuration',
	'/community',
];

/** What changes without a change of the website, so that every comparison would report it. */
const CHANGES_BY_ITSELF = [
	// The status of the last deploy
	'.footer img[src^="https://api.netlify.com/"]',
	// The year
	'.footer__copyright',
	// The list from the GitHub API
	'[data-testid="contributors"]',
];

for (const pagePath of TARGET_PAGES) {
	test(`screenshot ${pagePath}`, async ({ page }) => {
		const response = await page.goto(pagePath);
		expect(response?.ok()).toBe(true);
		await page.addStyleTag({
			content: /* css */ `
				/* Images that may not be loaded yet */
				img[loading="lazy"] {
					visibility: hidden;
				}

				/* Not only hidden: they change the size of what is around them */
				${CHANGES_BY_ITSELF.join(', ')} {
					display: none !important;
				}
			`,
		});
		await page.waitForSelector('footer'); // without this, the whole page cannot be captured
		await page.screenshot({
			path: `__screenshots__/${(pagePath === '/' ? '/index' : pagePath).replaceAll('/', '_')}.png`,
			fullPage: true,
		});
	});
}

// A selector that matches nothing any more would only make the screenshots unstable.
test('what the screenshots leave out is on the page', async ({ page }) => {
	await page.goto('/community');
	for (const selector of CHANGES_BY_ITSELF) {
		await expect(page.locator(selector)).toHaveCount(1);
	}
});

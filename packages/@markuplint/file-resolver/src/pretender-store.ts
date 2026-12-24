import type { PretenderDiskRecord, PretenderResolver, ResolvePretendersContext } from './resolve-pretenders.js';
import type { OptimizedConfig, Pretender } from '@markuplint/ml-config';

import {
	createPretenderResolver,
	disambiguatePretendersForFile,
	invalidatePretenderResolutionCaches,
} from './resolve-pretenders.js';

type PretendersConfig = OptimizedConfig['pretenders'];

/**
 * How many files are resolved with what is kept, before all of it is read again. The caches of `@markuplint/pretenders`
 * hold something of each file that was resolved, which no other file needs: with `pretenders.auto`, its syntax tree,
 * which is 0.5 MB for 7 KB of JSX. So they grow with the files, and are emptied while the components are still read for
 * one file in a hundred only.
 */
const MAX_FILES = 100;

/**
 * Resolves the pretenders of one file after another.
 */
export type PretenderStore = {
	/**
	 * @param config - The `pretenders` of the configuration of the file
	 * @param context - The file
	 * @returns What {@link createPretenderResolver} resolves for the file, disambiguated by
	 *   {@link disambiguatePretendersForFile}
	 * @throws What these two throw. The next file is read from the start then
	 */
	resolve(config: PretendersConfig, context: ResolvePretendersContext): Promise<readonly Pretender[]>;
};

/**
 * Creates a {@link PretenderStore}, for a host that is called for one file after another in a process that may live
 * long, and that cannot watch the files of the components: a plugin of another tool. The components are read for the
 * first file, and again only when the disk or the configuration has changed: before each file, it is asked for the state
 * of what was read, and of what was looked for and not found (see `DiskRecord` of `@markuplint/pretenders`).
 *
 * The files are resolved in turn, whether or not the caller waits for one before the next: the caches that one reads
 * with are not to be cleared for another one.
 *
 * @returns The store, which keeps what it has read. A host needs one
 */
export function createPretenderStore(): PretenderStore {
	const resolvers = new Map<string, PretenderResolver>();
	let record: PretenderDiskRecord | undefined;
	let fileCount = 0;
	let last: Promise<unknown> = Promise.resolve();

	const resolve = async (config: PretendersConfig, context: ResolvePretendersContext) => {
		if (fileCount >= MAX_FILES || !record?.isCurrent()) {
			resolvers.clear();
			fileCount = 0;
			record = await invalidatePretenderResolutionCaches();
		}
		fileCount++;
		// The paths that are relative in a configuration without a file are of the working directory
		const key = JSON.stringify([process.cwd(), config]);
		const resolver = resolvers.get(key) ?? createPretenderResolver(config, record);
		resolvers.set(key, resolver);
		try {
			const pretenders = await resolver.resolve(context);
			return await disambiguatePretendersForFile(context.filePath, context.sourceCode, pretenders);
		} catch (error) {
			record = undefined;
			throw error;
		}
	};

	return {
		resolve(config, context) {
			if (!readsComponents(config)) {
				return createPretenderResolver(config).resolve(context);
			}
			const result = last.then(() => resolve(config, context));
			last = result.catch(() => {});
			return result;
		},
	};
}

/**
 * Whether the files of components are read for the pretenders: to find them, or to tell those of one name apart. For
 * others, `@markuplint/pretenders` is not needed, and it is not loaded to clear its caches, as it loads TypeScript.
 */
function readsComponents({ data = [], ...sources }: NonNullable<PretendersConfig> = {}): boolean {
	return Object.values(sources).some(Boolean) || data.some(({ filePath }) => filePath !== undefined);
}

import type {
	PretenderDiskRecord,
	PretenderResolver,
	ResolvePretendersContext,
	ResolvePretendersOptions,
} from './resolve-pretenders.js';
import type { OptimizedConfig, Pretender } from '@markuplint/ml-config';

import {
	createPretenderResolver,
	disambiguatePretendersForFile,
	invalidatePretenderResolutionCaches,
	notePretenderFileWritten,
	sharePretenderResolutionCaches,
} from './resolve-pretenders.js';

type PretendersConfig = OptimizedConfig['pretenders'];

/**
 * Resolves the pretenders of one file after another.
 */
export type PretenderStore = {
	/**
	 * @param config - The `pretenders` of the configuration of the file
	 * @param context - The file
	 * @param options - Where to report the files that the result depends on, as both of the functions below do. Those of
	 *   what is kept are reported for each file
	 * @returns What {@link createPretenderResolver} resolves for the file, disambiguated by
	 *   {@link disambiguatePretendersForFile}
	 * @throws What these two throw. The next file is read from the start then
	 */
	resolve(
		config: PretendersConfig,
		context: ResolvePretendersContext,
		options?: ResolvePretendersOptions,
	): Promise<readonly Pretender[]>;

	/**
	 * Says that the host has written a file, such as with `--fix`. Only for a store of one run it has to be said.
	 *
	 * @param filePath - The absolute path of the file, which was there before
	 */
	noteWritten(filePath: string): void;
};

export type PretenderStoreOptions = {
	/**
	 * Whether the store is for one run over files that are known, and not for a process that may live long. The run sees
	 * the components as they are when they are read first, and what it writes itself ({@link PretenderStore.noteWritten}).
	 * What somebody else changes in the meantime is for the next run, as it would be for a file that is linted already.
	 */
	readonly isOneRun?: boolean;
};

/**
 * Up to how many files and directories the disk is asked for the state of all of them before each file. That takes a
 * few milliseconds.
 */
const SMALL_RECORD = 500;

/** Of a larger one it is asked so seldom that it takes one part in so many of the time. */
const PART_OF_TIME = 10;

/**
 * The end of what the stores of the process do. They read with the same caches, which are not to be cleared for one file
 * while another one is read with them.
 */
let last: Promise<unknown> = Promise.resolve();

/** Whether a file could not be resolved with the caches as they are: something can be in them that is no answer. */
let hasFailed = false;

/**
 * Creates a {@link PretenderStore}, for a host that is called for one file after another and that cannot watch the files
 * of the components: a plugin of another tool, or a run of markuplint. The components are read for the first file, and
 * again only when the disk or the configuration has changed: before a file, the disk is asked for the state of what was
 * read, and of what was looked for and not found (see `DiskRecord` of `@markuplint/pretenders`). That is not needed in one
 * run ({@link PretenderStoreOptions.isOneRun}).
 *
 * What is kept is that of the components, and where the imports of the files that are resolved lead. The latter grows with
 * these files, so asking the disk for all of it before each of them would take a time that grows with the square of their
 * number: it is not asked each time when it is much. A change is seen late then, by less than a second in a project of
 * thousands of files.
 *
 * The files are resolved in turn, whether or not the caller waits for one before the next, and so are those of all stores.
 *
 * @param options - What the store is for
 * @returns The store, which keeps what it has read. A host needs one
 */
export function createPretenderStore({ isOneRun = false }: PretenderStoreOptions = {}): PretenderStore {
	const resolvers = new Map<string, PretenderResolver>();
	const written = new Set<string>();
	let record: PretenderDiskRecord | undefined;
	/** When the disk is to be asked again. */
	let nextCheck = 0;

	const isCurrent = () => {
		if (!record || record.isClosed) {
			return false;
		}
		const start = performance.now();
		if (isOneRun || ((record.size ?? 0) > SMALL_RECORD && start < nextCheck)) {
			return true;
		}
		const answer = record.isCurrent();
		const end = performance.now();
		nextCheck = end + (end - start) * PART_OF_TIME;
		return answer;
	};

	const resolve = async (
		config: PretendersConfig,
		context: ResolvePretendersContext,
		options: ResolvePretendersOptions | undefined,
	) => {
		for (const filePath of written) {
			if (await notePretenderFileWritten(filePath)) {
				resolvers.clear();
			}
		}
		written.clear();
		if (hasFailed || !isCurrent()) {
			resolvers.clear();
			record = await (hasFailed ? invalidatePretenderResolutionCaches() : sharePretenderResolutionCaches());
			hasFailed = false;
		}
		// The paths that are relative in a configuration without a file are of the working directory
		const key = JSON.stringify([process.cwd(), config]);
		const resolver = resolvers.get(key) ?? createPretenderResolver(config, record);
		resolvers.set(key, resolver);
		try {
			const pretenders = await resolver.resolve(context, options);
			return await disambiguatePretendersForFile(context.filePath, context.sourceCode, pretenders, options);
		} catch (error) {
			hasFailed = true;
			throw error;
		}
	};

	return {
		resolve(config, context, options) {
			if (!readsComponents(config)) {
				return createPretenderResolver(config).resolve(context, options);
			}
			const result = last.then(() => resolve(config, context, options));
			last = result.catch(() => {});
			return result;
		},
		noteWritten(filePath) {
			written.add(filePath);
		},
	};
}

/**
 * Whether the files of components are read for the pretenders: to find them, or to tell those of one name apart. For
 * others, `@markuplint/pretenders` is not needed, and it is not loaded to clear its caches.
 */
function readsComponents({ data = [], ...sources }: NonNullable<PretendersConfig> = {}): boolean {
	return Object.values(sources).some(Boolean) || data.some(({ filePath }) => filePath !== undefined);
}

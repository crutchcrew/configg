/**
 * Lockstep versioning: the root package.json is the source of truth and every
 * package in `packages/*` carries the same version. A dependency on another
 * `@configg/*` package pins that same version, since they publish together.
 *
 *   bun scripts/versions.ts set <version>     bump the root and every package
 *   bun scripts/versions.ts check [<version>] fail unless everything matches
 */
import { type Manifest, workspaces, writeManifest } from './manifest.ts'

/** The names of the `@configg/*` packages this manifest depends on. */
function internalDependencies(manifest: Manifest): string[] {
	return Object.keys(manifest.dependencies ?? {}).filter((name) => name.startsWith('@configg/'))
}

async function set(version: string): Promise<void> {
	const all = await workspaces()

	for (const { manifest, path } of all) {
		manifest.version = version

		for (const name of internalDependencies(manifest)) {
			manifest.dependencies = { ...manifest.dependencies, [name]: version }
		}

		await writeManifest(path, manifest)
	}

	console.log(`Set version ${version} on ${all.length} manifests`)
}

/** What in this manifest is not at `version`: its own version, or a pinned `@configg/*` dependency. */
function mismatches(manifest: Manifest, version: string): string[] {
	const own = manifest.version === version ? [] : [`${manifest.name} is at ${manifest.version}`]

	const dependencies = internalDependencies(manifest)
		.filter((name) => manifest.dependencies?.[name] !== version)
		.map((name) => `${manifest.name} depends on ${name}@${manifest.dependencies?.[name]}`)

	return [...own, ...dependencies]
}

async function check(expected?: string): Promise<boolean> {
	const all = await workspaces()
	const version = expected ?? all[0]?.manifest.version ?? ''
	const errors = all.flatMap(({ manifest }) => mismatches(manifest, version))

	for (const error of errors) {
		console.error(`::error::${error}, expected ${version}`)
	}

	if (errors.length === 0) {
		console.log(`All manifests are at ${version}`)
	}

	return errors.length === 0
}

const [command, arg] = process.argv.slice(2)

const version = arg?.replace(/^v/u, '')

if (command === 'set' && version !== undefined) {
	await set(version)
} else if (command === 'check') {
	process.exitCode = (await check(version)) ? 0 : 1
} else {
	console.error('Usage: bun scripts/versions.ts set <version> | check [<version>]')
	process.exitCode = 1
}

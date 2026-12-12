/**
 * Publish the root package and every package in `packages/*` to npm, each after
 * the `@configg/*` packages it depends on. The first failure stops the run, so
 * no package is published without a dependency it pins. Versions that already
 * exist on the registry are skipped, so a failed run can be re-run safely.
 *
 *   bun scripts/publish.ts              publish with provenance
 *   bun scripts/publish.ts --dry-run    pack (npm pack --dry-run), publish nothing
 */
import { type Workspace, workspaces } from './manifest.ts'

const dryRun = process.argv.includes('--dry-run')

async function isPublished(name: string, version: string): Promise<boolean> {
	const proc = Bun.spawn(['npm', 'view', `${name}@${version}`, 'version'], {
		stderr: 'ignore',
		stdout: 'pipe',
	})

	const output = await new Response(proc.stdout).text()

	return (await proc.exited) === 0 && output.trim() === version
}

/** Every workspace after the `@configg/*` packages it depends on. */
function inDependencyOrder(all: Workspace[]): Workspace[] {
	const byName = new Map(all.map((workspace) => [workspace.manifest.name, workspace]))
	const ordered = new Set<Workspace>()

	function visit(workspace: Workspace): void {
		if (ordered.has(workspace)) {
			return
		}

		for (const name of Object.keys(workspace.manifest.dependencies ?? {})) {
			const dependency = byName.get(name)

			if (dependency !== undefined) {
				visit(dependency)
			}
		}

		ordered.add(workspace)
	}

	for (const workspace of all) {
		visit(workspace)
	}

	return [...ordered]
}

for (const { cwd, manifest } of inDependencyOrder(await workspaces())) {
	const label = `${manifest.name}@${manifest.version}`

	if (!dryRun && (await isPublished(manifest.name, manifest.version))) {
		console.log(`- ${label} is already on npm, skipping`)
		continue
	}

	console.log(`- ${dryRun ? 'Packing' : 'Publishing'} ${label}`)
	// Dry runs only pack: npm 11 fails `publish --dry-run` for versions already on npm.
	const args = dryRun ? ['pack', '--dry-run'] : ['publish', '--access', 'public', '--provenance']
	const proc = Bun.spawn(['npm', ...args], { cwd, stderr: 'inherit', stdout: 'inherit' })

	// Stop here: a later package may pin this one, and must not be published without it
	if ((await proc.exited) !== 0) {
		console.error(`::error::Failed to publish ${label}; later packages were not published`)
		process.exitCode = 1
		break
	}
}

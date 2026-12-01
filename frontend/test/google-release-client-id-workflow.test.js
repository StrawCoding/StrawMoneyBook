import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import test from 'node:test'

const workflowRoot = resolve(import.meta.dirname, '../../.github/workflows')
const releaseWorkflows = ['play-release.yml', 'play-production-release.yml']

function extractValidationScript(source) {
  const stepStart = source.indexOf('      - name: Validate Google Web Client ID')
  assert.ok(stepStart >= 0, 'workflow must contain the client ID validation step')
  const runStart = source.indexOf('        run: |\n', stepStart)
  assert.ok(runStart >= 0, 'validation step must use a shell block')
  const bodyStart = runStart + '        run: |\n'.length
  const nextStep = source.indexOf('\n      - name:', bodyStart)
  const block = source.slice(bodyStart, nextStep < 0 ? source.length : nextStep)
  return block
    .split('\n')
    .filter((line) => line.length > 0)
    .map((line) => line.replace(/^          /, ''))
    .join('\n')
}

function validateClientId(source, value) {
  return spawnSync('bash', ['-e', '-o', 'pipefail', '-c', extractValidationScript(source)], {
    encoding: 'utf8',
    env: { ...process.env, VITE_GOOGLE_WEB_CLIENT_ID: value },
  })
}

for (const workflowName of releaseWorkflows) {
  const source = readFileSync(resolve(workflowRoot, workflowName), 'utf8')

  test(`${workflowName} requires the Google Web Client ID before building Play assets`, () => {
    assert.match(
      source,
      /VITE_GOOGLE_WEB_CLIENT_ID:\s*\$\{\{\s*vars\.VITE_GOOGLE_WEB_CLIENT_ID\s*\|\|\s*''\s*\}\}/,
      'release job must pass the repository Actions variable into Vite',
    )

    const validationStep = source.indexOf('name: Validate Google Web Client ID')
    const buildStep = source.indexOf('name: Build web assets')
    assert.ok(validationStep >= 0, 'workflow must validate the build-time client ID')
    assert.ok(buildStep >= 0, 'workflow must build web assets')
    assert.ok(validationStep < buildStep, 'validation must run before Vite builds')
    assert.match(
      source.slice(validationStep, buildStep),
      /VITE_GOOGLE_WEB_CLIENT_ID[\s\S]*exit 1/,
      'missing client ID must fail the release before creating an unusable AAB',
    )
  })

  test(`${workflowName} accepts valid Web client IDs and rejects malformed values`, () => {
    const valid = validateClientId(source, '1234567890-abc123def456.apps.googleusercontent.com')
    assert.equal(valid.status, 0, valid.stderr || valid.stdout)

    for (const invalid of [
      '',
      '.apps.googleusercontent.com',
      'not-a-client.apps.googleusercontent.com',
      '1234567890-.apps.googleusercontent.com',
      '1234567890-abc123def456.googleusercontent.com',
      '1234567890-abc123.def456.apps.googleusercontent.com',
    ]) {
      const result = validateClientId(source, invalid)
      assert.equal(result.status, 1, `expected malformed ID to fail validation: ${invalid || '(empty)'}`)
    }
  })
}

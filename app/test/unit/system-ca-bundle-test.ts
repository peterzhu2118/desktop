import { describe, it } from 'node:test'
import assert from 'node:assert'
import {
  getSystemCABundleEnvironment,
  LinuxCABundlePaths,
} from '../../src/lib/system-ca-bundle'

describe('getSystemCABundleEnvironment', () => {
  const exists =
    (...paths: string[]) =>
    (path: string) =>
      paths.includes(path)

  it('points Git at the first system bundle that exists', () => {
    const env = getSystemCABundleEnvironment(
      {},
      exists('/etc/ssl/cert.pem', '/etc/pki/tls/certs/ca-bundle.crt')
    )
    assert.deepStrictEqual(env, {
      GIT_SSL_CAINFO: '/etc/pki/tls/certs/ca-bundle.crt',
    })
  })

  it('prefers the Debian and Ubuntu bundle', () => {
    const env = getSystemCABundleEnvironment({}, exists(...LinuxCABundlePaths))
    assert.deepStrictEqual(env, {
      GIT_SSL_CAINFO: '/etc/ssl/certs/ca-certificates.crt',
    })
  })

  it('keeps a bundle the user chose', () => {
    const env = getSystemCABundleEnvironment(
      { GIT_SSL_CAINFO: '/home/me/corp.pem' },
      exists(...LinuxCABundlePaths)
    )
    assert.strictEqual(env, null)
  })

  it("doesn't change a user-provided Git", () => {
    const env = getSystemCABundleEnvironment(
      { LOCAL_GIT_DIRECTORY: '/usr' },
      exists(...LinuxCABundlePaths)
    )
    assert.strictEqual(env, null)
  })

  it('leaves the bundled certificates in place without a system bundle', () => {
    assert.strictEqual(getSystemCABundleEnvironment({}, exists()), null)
  })
})

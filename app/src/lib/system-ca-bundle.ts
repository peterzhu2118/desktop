import { existsSync } from 'fs'

/**
 * Where Linux distributions keep the PEM bundle of the system's trusted
 * certificate authorities, most common first.
 */
export const LinuxCABundlePaths: ReadonlyArray<string> = [
  // Debian, Ubuntu, Arch and Gentoo
  '/etc/ssl/certs/ca-certificates.crt',
  // Fedora and RHEL
  '/etc/pki/tls/certs/ca-bundle.crt',
  '/etc/pki/ca-trust/extracted/pem/tls-ca-bundle.pem',
  // openSUSE
  '/etc/ssl/ca-bundle.pem',
  // Alpine
  '/etc/ssl/cert.pem',
]

/**
 * Get the environment variable that points Git at the system's trusted
 * certificate authorities on Linux, or null if none is needed.
 *
 * Unless GIT_SSL_CAINFO is set, dugite points Git for Linux at the certificate
 * bundle it ships with. That ignores certificate authorities the user or their
 * administrator added to the system (e.g. with update-ca-certificates), and
 * because the environment variable takes precedence over http.sslCAInfo it
 * also can't be fixed in Git's configuration.
 */
export function getSystemCABundleEnvironment(
  env: NodeJS.ProcessEnv,
  pathExists: (path: string) => boolean
): { readonly GIT_SSL_CAINFO: string } | null {
  if (env.GIT_SSL_CAINFO || env.LOCAL_GIT_DIRECTORY) {
    return null
  }

  const bundle = LinuxCABundlePaths.find(pathExists)
  return bundle === undefined ? null : { GIT_SSL_CAINFO: bundle }
}

/**
 * Make Git trust the system's certificate authorities on Linux.
 *
 * This runs once at startup, before any Git process is spawned, so it checks
 * the file system synchronously.
 */
export function useSystemCABundleSync() {
  if (!__LINUX__) {
    return
  }

  // eslint-disable-next-line no-sync
  const env = getSystemCABundleEnvironment(process.env, existsSync)
  if (env !== null) {
    Object.assign(process.env, env)
  }
}

/* eslint-disable no-sync */

import { execFile } from 'child_process'
import {
  chmodSync,
  cpSync,
  mkdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'fs'
import { join } from 'path'
import { promisify } from 'util'
import { MakerBase, MakerOptions } from '@electron-forge/maker-base'
import type { ForgeArch, ForgePlatform } from '@electron-forge/shared-types'

const execFileAsync = promisify(execFile)

/**
 * URL schemes Desktop handles on Linux. Builds made without production OAuth
 * secrets use the dev auth scheme, so both auth schemes are registered.
 */
export const linuxUrlSchemes: ReadonlyArray<string> = [
  'x-github-client',
  'x-github-desktop-auth',
  'x-github-desktop-dev-auth',
]

/**
 * Libraries the Electron binary and Desktop's native modules link against
 * directly. Alternatives keep the package installable on releases from before
 * Ubuntu 24.04's 64-bit time_t transition.
 */
const depends: ReadonlyArray<string> = [
  'libasound2t64 | libasound2',
  'libatk-bridge2.0-0t64 | libatk-bridge2.0-0',
  'libatk1.0-0t64 | libatk1.0-0',
  'libatspi2.0-0t64 | libatspi2.0-0',
  'libc6',
  'libcairo2',
  'libcups2t64 | libcups2',
  'libdbus-1-3',
  'libexpat1',
  'libgbm1',
  'libgcc-s1',
  'libglib2.0-0t64 | libglib2.0-0',
  'libgtk-3-0t64 | libgtk-3-0',
  'libnspr4',
  'libnss3',
  'libpango-1.0-0',
  'libsecret-1-0',
  'libstdc++6',
  'libudev1',
  'libx11-6',
  'libxcb1',
  'libxcomposite1',
  'libxdamage1',
  'libxext6',
  'libxfixes3',
  'libxkbcommon0',
  'libxrandr2',
  'xdg-utils',
]

/** Packages Desktop works better with but can run without. */
const recommends: ReadonlyArray<string> = [
  // Git operations over SSH use the system's ssh client.
  'openssh-client',
  // Credentials are stored through libsecret, which needs a Secret Service.
  'gnome-keyring | kwalletmanager',
]

export interface IDebianPackageInfo {
  /**
   * Name of the Electron executable, also used as the Debian package name, the
   * install directory and the .desktop file name.
   */
  readonly executableName: string
  /** Human-friendly name shown in menus and launchers. */
  readonly productName: string
  /** The app's semver version, e.g. 4.0.2 or 4.0.2-beta1. */
  readonly version: string
  readonly arch: ForgeArch
  readonly maintainer: string
  readonly homepage: string
  readonly description: string
  /** Whether to install the `github` command line tool into /usr/bin. */
  readonly installCLI: boolean
}

/**
 * Convert a semver version to a Debian version that sorts the same way.
 *
 * Debian treats the last hyphen as the start of the package revision and
 * sorts 4.0.2-beta1 after 4.0.2. A tilde sorts before everything, so
 * 4.0.2~beta1 is correctly older than the 4.0.2 release.
 */
export function getDebianVersion(version: string) {
  return version.replace('-', '~')
}

export function getDebianArchitecture(arch: ForgeArch) {
  switch (arch) {
    case 'x64':
      return 'amd64'
    case 'arm64':
      return 'arm64'
    default:
      throw new Error(`Debian packages for '${arch}' are not supported`)
  }
}

export function getInstallDirectory(info: IDebianPackageInfo) {
  return `/usr/lib/${info.executableName}`
}

export function getDebianFileName(info: IDebianPackageInfo) {
  const version = getDebianVersion(info.version)
  const arch = getDebianArchitecture(info.arch)
  return `${info.executableName}_${version}_${arch}.deb`
}

export function getControlFile(
  info: IDebianPackageInfo,
  installedSize: number
) {
  const [summary, ...rest] = info.description.split('\n')
  const extended = rest.map(line => ` ${line.length > 0 ? line : '.'}`)

  return (
    [
      `Package: ${info.executableName}`,
      `Version: ${getDebianVersion(info.version)}`,
      `Architecture: ${getDebianArchitecture(info.arch)}`,
      `Maintainer: ${info.maintainer}`,
      `Installed-Size: ${installedSize}`,
      `Depends: ${depends.join(', ')}`,
      `Recommends: ${recommends.join(', ')}`,
      'Section: devel',
      'Priority: optional',
      `Homepage: ${info.homepage}`,
      `Description: ${summary}`,
      ...extended,
    ].join('\n') + '\n'
  )
}

export function getDesktopEntry(info: IDebianPackageInfo) {
  const mimeTypes = linuxUrlSchemes.map(s => `x-scheme-handler/${s};`).join('')

  return (
    [
      '[Desktop Entry]',
      'Type=Application',
      `Name=${info.productName}`,
      'GenericName=Git Client',
      `Comment=${info.description.split('\n')[0]}`,
      `Exec=${getInstallDirectory(info)}/${info.executableName} %U`,
      `Icon=${info.executableName}`,
      'Terminal=false',
      'StartupNotify=true',
      // Electron derives the window's X11 WM_CLASS and Wayland app_id from
      // the desktop file name, see desktopName in forge.ts.
      `StartupWMClass=${info.executableName}`,
      'Categories=Development;RevisionControl;',
      'Keywords=git;github;version control;',
      `MimeType=${mimeTypes}`,
    ].join('\n') + '\n'
  )
}

/**
 * Ubuntu 23.10 and later restrict unprivileged user namespaces through
 * AppArmor, which Chromium's sandbox relies on. Ubuntu ships profiles like this
 * one for other Electron apps: it confines nothing but allows userns.
 */
export function getAppArmorProfile(info: IDebianPackageInfo) {
  const name = info.executableName
  return `# This profile allows everything and only exists to give the
# application a name instead of having the label "unconfined", and to allow
# Chromium's sandbox to create user namespaces.

abi <abi/4.0>,
include <tunables/global>

profile ${name} ${getInstallDirectory(info)}/${name} flags=(unconfined) {
  userns,

  # Site-specific additions and overrides. See local/README for details.
  include if exists <local/${name}>
}
`
}

function getAppArmorPaths(info: IDebianPackageInfo) {
  return {
    template: `/usr/share/${info.executableName}/apparmor/${info.executableName}`,
    profile: `/etc/apparmor.d/${info.executableName}`,
  }
}

/** Paths in /usr/bin and what they point to, relative to /usr/bin. */
export function getBinLinks(info: IDebianPackageInfo) {
  const installDir = `../lib/${info.executableName}`
  const links = [
    {
      name: info.executableName,
      target: `${installDir}/${info.executableName}`,
    },
  ]
  if (info.installCLI) {
    links.push({
      name: 'github',
      target: `${installDir}/resources/app/static/github.sh`,
    })
  }
  return links
}

export function getPostInstallScript(info: IDebianPackageInfo) {
  const { template, profile } = getAppArmorPaths(info)
  const installDir = getInstallDirectory(info)
  const relinks = getBinLinks(info)
    .map(
      l =>
        `    [ -e /usr/bin/${l.name} ] || ln -sf ${l.target} /usr/bin/${l.name}`
    )
    .join('\n')

  return `#!/bin/sh
set -e

case "$1" in
  configure)
    # The shiftkey/desktop package of the same name removes these links in its
    # postrm, which runs after our files are unpacked during an upgrade.
${relinks}

    # The userns rule needs the AppArmor 4.0 ABI (Ubuntu 24.04 and later).
    # Older releases don't restrict user namespaces, so don't need it. Ubuntu's
    # apparmor package may already ship a profile for this path; leave it be.
    if [ -f /etc/apparmor.d/abi/4.0 ] &&
      ! dpkg-query --search ${profile} >/dev/null 2>&1; then
      cp ${template} ${profile}
      if command -v apparmor_parser >/dev/null 2>&1 &&
        [ -d /sys/kernel/security/apparmor ]; then
        apparmor_parser --replace ${profile} || true
      fi
    fi

    # Without unprivileged user namespaces at all, Chromium falls back to its
    # setuid sandbox helper, which must then be setuid root.
    if [ "$(cat /proc/sys/kernel/unprivileged_userns_clone 2>/dev/null)" = "0" ]; then
      chmod 4755 ${installDir}/chrome-sandbox
    fi
    ;;
esac

exit 0
`
}

export function getPostRemoveScript(info: IDebianPackageInfo) {
  const { profile } = getAppArmorPaths(info)

  return `#!/bin/sh
set -e

case "$1" in
  remove|purge)
    # Only remove the profile postinst installed, not one owned by a package.
    if [ -f ${profile} ] &&
      ! dpkg-query --search ${profile} >/dev/null 2>&1; then
      if command -v apparmor_parser >/dev/null 2>&1 &&
        [ -d /sys/kernel/security/apparmor ]; then
        apparmor_parser --remove ${profile} || true
      fi
      rm -f ${profile}
    fi
    ;;
esac

exit 0
`
}

export type DebianMakerConfig = Omit<IDebianPackageInfo, 'arch'>

/** Builds a .deb with dpkg-deb from the packaged Linux app. */
export class DesktopDebianMaker extends MakerBase<DebianMakerConfig> {
  public name = 'deb'
  public defaultPlatforms: ForgePlatform[] = ['linux']
  public requiredExternalBinaries = ['dpkg-deb']

  public isSupportedOnCurrentPlatform() {
    return process.platform === 'linux'
  }

  public async make({ dir, makeDir, targetArch }: MakerOptions) {
    const info: IDebianPackageInfo = { ...this.config, arch: targetArch }
    const outDir = join(makeDir, 'deb', targetArch)
    const root = join(outDir, 'root')
    rmSync(outDir, { recursive: true, force: true })

    const installDir = join(root, getInstallDirectory(info))
    mkdirSync(join(root, 'usr', 'lib'), { recursive: true })
    cpSync(dir, installDir, { recursive: true, verbatimSymlinks: true })
    // Undo any setuid bit; postinst sets it only when it's required.
    chmodSync(join(installDir, 'chrome-sandbox'), 0o755)

    const binDir = join(root, 'usr', 'bin')
    mkdirSync(binDir, { recursive: true })
    for (const link of getBinLinks(info)) {
      symlinkSync(link.target, join(binDir, link.name))
    }

    const share = join(root, 'usr', 'share')
    writeFile(
      join(share, 'applications', `${info.executableName}.desktop`),
      getDesktopEntry(info)
    )

    const iconDir = join(share, 'icons', 'hicolor', '512x512', 'apps')
    mkdirSync(iconDir, { recursive: true })
    cpSync(
      join(installDir, 'resources', 'app', 'static', 'icon-logo.png'),
      join(iconDir, `${info.executableName}.png`)
    )

    writeFile(
      join(root, getAppArmorPaths(info).template),
      getAppArmorProfile(info)
    )

    const docDir = join(share, 'doc', info.executableName)
    mkdirSync(docDir, { recursive: true })
    // The LICENSE file next to the executable is Electron's, not Desktop's.
    cpSync(join(__dirname, '..', 'LICENSE'), join(docDir, 'copyright'))

    // The packaged app keeps the modes it was built with, which can include a
    // private (0700) top-level directory and group-writable files. Installed
    // files must be readable by everyone and writable only by root.
    await execFileAsync('chmod', ['-R', 'u+rwX,go+rX,go-w', root])

    const { stdout } = await execFileAsync('du', ['-sk', root])
    const installedSize = parseInt(stdout, 10)

    const debian = join(root, 'DEBIAN')
    writeFile(join(debian, 'control'), getControlFile(info, installedSize))
    writeFile(join(debian, 'postinst'), getPostInstallScript(info), 0o755)
    writeFile(join(debian, 'postrm'), getPostRemoveScript(info), 0o755)

    const debPath = join(outDir, getDebianFileName(info))
    await execFileAsync('dpkg-deb', [
      '--root-owner-group',
      '-Zxz',
      '--build',
      root,
      debPath,
    ])
    rmSync(root, { recursive: true, force: true })

    return [debPath]
  }
}

function writeFile(path: string, contents: string, mode = 0o644) {
  mkdirSync(join(path, '..'), { recursive: true })
  writeFileSync(path, contents, { mode })
  // writeFileSync's mode is masked by the umask; packages need exact modes.
  chmodSync(path, mode)
}

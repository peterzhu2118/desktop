import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  getAppArmorProfile,
  getBinLinks,
  getControlFile,
  getDebianFileName,
  getDebianVersion,
  getDesktopEntry,
  getPostInstallScript,
  getPostRemoveScript,
  IDebianPackageInfo,
} from './forge-maker-deb'

const info: IDebianPackageInfo = {
  executableName: 'github-desktop',
  productName: 'GitHub Desktop',
  version: '4.0.2-beta1',
  arch: 'x64',
  maintainer: 'GitHub, Inc. <opensource+desktop@github.com>',
  homepage: 'https://desktop.github.com/',
  description: 'Simple collaboration from your desktop\nMore details.',
  installCLI: true,
}

describe('Debian packaging', () => {
  it('sorts prereleases before the release they lead up to', () => {
    assert.equal(getDebianVersion('4.0.2'), '4.0.2')
    assert.equal(getDebianVersion('4.0.2-beta1'), '4.0.2~beta1')
    assert.equal(getDebianVersion('4.0.2-test3'), '4.0.2~test3')
  })

  it('names packages after Debian architectures', () => {
    assert.equal(
      getDebianFileName(info),
      'github-desktop_4.0.2~beta1_amd64.deb'
    )
    assert.equal(
      getDebianFileName({ ...info, arch: 'arm64' }),
      'github-desktop_4.0.2~beta1_arm64.deb'
    )
    assert.throws(() => getDebianFileName({ ...info, arch: 'ia32' }))
  })

  it('writes a control file with an extended description', () => {
    const control = getControlFile(info, 1234)
    assert.match(control, /^Package: github-desktop$/m)
    assert.match(control, /^Version: 4\.0\.2~beta1$/m)
    assert.match(control, /^Architecture: amd64$/m)
    assert.match(control, /^Installed-Size: 1234$/m)
    assert.match(control, /^Depends: .*libsecret-1-0/m)
    assert.match(
      control,
      /^Description: Simple collaboration from your desktop\n More details\.\n$/m
    )
  })

  it('registers the auth and client URL schemes', () => {
    const entry = getDesktopEntry(info)
    assert.match(entry, /^Exec=\/usr\/lib\/github-desktop\/github-desktop %U$/m)
    assert.match(entry, /^Icon=github-desktop$/m)
    assert.match(entry, /^StartupWMClass=github-desktop$/m)
    for (const scheme of [
      'x-github-client',
      'x-github-desktop-auth',
      'x-github-desktop-dev-auth',
    ]) {
      assert.ok(entry.includes(`x-scheme-handler/${scheme};`), scheme)
    }
  })

  it('installs the github command only when asked to', () => {
    assert.deepEqual(
      getBinLinks(info).map(l => l.name),
      ['github-desktop', 'github']
    )
    assert.deepEqual(
      getBinLinks({
        ...info,
        executableName: 'github-desktop-dev',
        installCLI: false,
      }),
      [
        {
          name: 'github-desktop-dev',
          target: '../lib/github-desktop-dev/github-desktop-dev',
        },
      ]
    )
  })

  it('confines the AppArmor profile to the installed executable', () => {
    assert.match(
      getAppArmorProfile(info),
      /^profile github-desktop \/usr\/lib\/github-desktop\/github-desktop flags=\(unconfined\) \{\n {2}userns,$/m
    )
  })

  it('installs and removes the AppArmor profile in maintainer scripts', () => {
    const postinst = getPostInstallScript(info)
    assert.ok(
      postinst.includes(
        'cp /usr/share/github-desktop/apparmor/github-desktop /etc/apparmor.d/github-desktop'
      )
    )
    assert.ok(
      postinst.includes(
        '[ -e /usr/bin/github ] || ln -sf ../lib/github-desktop/resources/app/static/github.sh /usr/bin/github'
      )
    )
    assert.ok(
      postinst.includes(
        '! dpkg-query --search /etc/apparmor.d/github-desktop >/dev/null 2>&1'
      ),
      'postinst must not replace a profile another package owns'
    )
    const postrm = getPostRemoveScript(info)
    assert.ok(
      postrm.includes(
        '! dpkg-query --search /etc/apparmor.d/github-desktop >/dev/null 2>&1'
      ),
      'postrm must not remove a profile another package owns'
    )
    assert.ok(postrm.includes('rm -f /etc/apparmor.d/github-desktop'))
    assert.match(postrm, /^ {2}remove\|purge\)$/m)
  })
})

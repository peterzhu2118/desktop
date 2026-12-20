import type { ForgeConfig } from '@electron-forge/shared-types'
import {
  getPackagerConfig,
  prepareApplication,
  prepareSigning,
} from './forge-assets'
import { finishMaking, getWindowsInstallerOptions } from './forge-makers'
import { bundle } from './bundle'
import {
  getDistRoot,
  getExecutableName,
  getLinuxPackageName,
} from './dist-info'
import { DesktopDebianMaker } from './forge-maker-deb'
import appPackage from '../app/package.json'
import { getProductName, getVersion } from '../app/package-info'

/** Forge owns packaging and making; hooks supply Desktop's runtime assets. */
export function getForgeConfig(): ForgeConfig {
  return {
    outDir: getDistRoot(),
    packagerConfig: getPackagerConfig(),
    // Native modules are bundled and their target binaries are already selected.
    rebuildConfig: { onlyModules: [] },
    makers: [
      {
        name: '@electron-forge/maker-zip',
        platforms: ['darwin'],
        config: {},
      },
      {
        name: '@electron-forge/maker-squirrel',
        platforms: ['win32'],
        config: getWindowsInstallerOptions,
      },
      getDebianMaker(),
    ],
    hooks: {
      generateAssets: async () => {
        await bundle()
        await prepareApplication()
      },
      prePackage: prepareSigning,
      postMake: async (_config, results) => finishMaking(results),
    },
  }
}

function getDebianMaker() {
  // Follow the executable's name, which is decided by NODE_ENV when packaging,
  // so development and release packages can be installed side by side.
  const executableName = getExecutableName()
  const { author } = appPackage
  return new DesktopDebianMaker({
    executableName,
    productName: getProductName(),
    version: getVersion(),
    maintainer: `${author.name} <${author.email}>`,
    homepage: author.url,
    description: [
      appPackage.description,
      'GitHub Desktop lets you clone repositories, commit changes, work with',
      'branches and pull requests, and stay in sync with GitHub.',
    ].join('\n'),
    // Development packages install alongside release packages, so leave the
    // `github` command to the release package.
    installCLI: executableName === getLinuxPackageName(),
  })
}

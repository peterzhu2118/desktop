import { getBoolean } from '../../lib/local-storage'

function getFeatureOverride(
  featureName: string,
  defaultValue: boolean
): boolean {
  return getBoolean(`features/${featureName}`, defaultValue)
}

function featureFlag(
  featureName: string,
  defaultValue: boolean,
  memoize: boolean
): () => boolean {
  const getter = () => getFeatureOverride(featureName, defaultValue)

  if (memoize) {
    const value = getter()
    return () => value
  } else {
    return getter
  }
}

/**
 * Gets a value indicating whether the renderer should be responsible for
 * rendering an application menu.
 *
 * Can be overridden with the localStorage variable
 *
 *  features/should-render-application-menu
 *
 * Default: true on Windows only. macOS and Linux use the native menu bar, so
 * the custom menu's Alt key handling would act on a menu that isn't shown.
 */
export const shouldRenderApplicationMenu = featureFlag(
  'should-render-application-menu',
  __WIN32__,
  true
)

import { extname } from 'path'

const RestrictedWindowsFileExtensions = ['.cmd', '.exe', '.bat', '.sh', '.lnk']

/**
 * File types that a Linux desktop's default handler may run, or offer to run,
 * rather than open as a document.
 */
const RestrictedLinuxFileExtensions = ['.desktop', '.sh', '.run', '.appimage']

/**
 * Chooses the default action for a repository file.
 *
 * Reveal known executable file types on Windows and Linux and Terminal profiles
 * on macOS instead of asking the shell to open them. Other file associations
 * are still controlled by the OS.
 */
export function getDefaultFileAction(path: string): 'open' | 'reveal' {
  const extension = extname(path).toLowerCase()
  return (__WIN32__ && RestrictedWindowsFileExtensions.includes(extension)) ||
    (__LINUX__ && RestrictedLinuxFileExtensions.includes(extension)) ||
    (__DARWIN__ && path.toLowerCase().endsWith('.terminal'))
    ? 'reveal'
    : 'open'
}

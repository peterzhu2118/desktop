# Setting Up Development Dependencies on Linux

You will need to install these tools on your machine:

 - Node.js (includes npm)
 - Python 3
 - Electron dependencies

## Node.js

The NodeJS project has instructions for installing across a variety of
distributions and package managers.

Find your distribution on [this list](https://nodejs.org/en/download/package-manager/)
and follow the instructions to install the version you require.

Ensure that you also choose the option for building native Node modules, as
those are used in some dependencies used in GitHub Desktop.

## npm

Use the npm version bundled with Node.js. Some distributions provide npm as a
separate package; verify both `node -v` and `npm -v` are available on your `PATH`.

Desktop uses `package-lock.json` files to pin dependencies across machines.
See [working with packages](./working-with-packages.md) for installation,
dependency updates, and script commands.

## Python 3

Refer to your distributions package manager to obtain the latest version of the
Python 3 series.

## Electron dependencies

There are some additional dependencies which are required as part of building
and running GitHub Desktop locally:

 - A C/C++ toolchain and `make` for building native modules
 - `libsecret-1.so.0` for reading and writing credentials using [`keytar`](https://github.com/atom/node-keytar),
   and a Secret Service provider (such as GNOME Keyring or KWallet) at runtime

Where to find these will vary based on your distribution, but below are some
examples of distributions we've tested.

### Fedora 26 and later

```shellsession
$ sudo dnf install -y gcc-c++ make libsecret-devel
```

### Ubuntu

```shellsession
$ sudo apt install build-essential python3 libsecret-1-dev
```

Ubuntu's own `nodejs` package may be older than the version in `.nvmrc` and
doesn't include npm, so install Node.js from one of the sources above.

## Packaging

`npm run package` builds a Debian package (`.deb`) from the app built by
`npm run build:prod`, and needs `dpkg-deb` (part of `dpkg`). Run both commands
with the same `NODE_ENV`: development builds are packaged as
`github-desktop-dev`, which installs alongside the `github-desktop` package.

```shellsession
$ npm run build:prod
$ npm run package
$ sudo apt install ./dist/github-desktop_*.deb
```

The package installs the app in `/usr/lib/github-desktop`, the `github-desktop`
and `github` commands in `/usr/bin`, and a desktop entry that handles Desktop's
URL schemes, which signing in through the browser depends on. On Ubuntu 24.04
and later, which restrict unprivileged user namespaces, it also installs an
AppArmor profile so Chromium's sandbox works, unless the system already has one.

## Back to setup

Once you've installed the necessary dependencies, head back to the [setup page](https://github.com/desktop/desktop/blob/development/docs/contributing/setup.md) to finish getting set up.

#!/bin/sh

# Installed as <install dir>/resources/app/static/github.sh and usually invoked
# through a symlink such as /usr/bin/github, so resolve the real location first.
CONTENTS="$(dirname "$(dirname "$(dirname "$(dirname "$(readlink -f "$0")")")")")"

for NAME in github-desktop github-desktop-dev; do
	if [ -x "$CONTENTS/$NAME" ]; then
		ELECTRON="$CONTENTS/$NAME"
		break
	fi
done

if [ -z "$ELECTRON" ]; then
	echo "Unable to find GitHub Desktop in $CONTENTS" >&2
	exit 1
fi

ELECTRON_RUN_AS_NODE=1 exec "$ELECTRON" "$CONTENTS/resources/app/cli.js" "$@"

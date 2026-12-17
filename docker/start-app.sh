#!/bin/sh
set -eu

# A platform-provided start command takes precedence, e.g. `dotnet CamperVan.dll`.
if [ "$#" -gt 0 ]; then
    exec "$@"
fi

app="${APP_DLL:-}"
if [ -z "$app" ]; then
    set -- /app/wwwroot/*.runtimeconfig.json
    if [ "$#" -ne 1 ] || [ ! -f "$1" ]; then
        echo "Unable to identify one .NET app. Set APP_DLL (for example: CamperVan.dll)." >&2
        exit 1
    fi
    app="${1##*/}"
    app="${app%.runtimeconfig.json}.dll"
fi

case "$app" in
    *.dll) ;;
    *) app="${app}.dll" ;;
esac

case "$app" in
    ./*) app="${app#./}" ;;
esac

case "$app" in
    /*) target="$app" ;;
    *) target="./$app" ;;
esac

if [ ! -f "$target" ]; then
    echo "Application assembly not found: $target" >&2
    exit 1
fi

exec dotnet "$target"

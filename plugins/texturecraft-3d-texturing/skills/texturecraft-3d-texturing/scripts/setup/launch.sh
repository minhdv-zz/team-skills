#!/bin/bash
# usage: launch.sh [-p PORT] [file.tcraft]  - starts TextureCraft 0.7.3 with the fixed control token (default port 7878)
PORT=7878
if [ "$1" = "-p" ]; then PORT="$2"; shift 2; fi
export TEXTURECRAFT_CONTROL_TOKEN="$(cat ~/.config/texturecraft/control-token)"
export DISPLAY=${DISPLAY:-:0}
(umask 077; tr -d '\n' < ~/.config/texturecraft/control-token > /tmp/texturecraft-control-$PORT.token)
exec /home/nghialt/Desktop/DataHDD2/ArtCraft/texturecraft_0.7.3_extracted/squashfs-root/usr/bin/texturecraft --control "$PORT" "$@"

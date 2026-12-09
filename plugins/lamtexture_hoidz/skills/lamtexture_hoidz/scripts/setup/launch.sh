#!/bin/bash
# usage: launch.sh [file.tcraft]  - starts TextureCraft with a fixed control token on port 7878
export TEXTURECRAFT_CONTROL_TOKEN="$(cat ~/.config/texturecraft/control-token)"
export DISPLAY=${DISPLAY:-:0}
exec /home/nghialt/Desktop/DataHDD2/ArtCraft/texturecraft_extracted/squashfs-root/usr/bin/texturecraft --control 7878 "$@"

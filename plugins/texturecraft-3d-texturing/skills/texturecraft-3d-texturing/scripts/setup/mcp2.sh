#!/bin/bash
# second TextureCraft app (port 7879), same token as the first
export TEXTURECRAFT_CONTROL_TOKEN="$(cat ~/.config/texturecraft/control-token)"
exec /home/nghialt/Desktop/DataHDD2/ArtCraft/texturecraft_0.7.3_extracted/squashfs-root/usr/bin/texturecraft-cli mcp --bridge 7879

#!/bin/bash
export TEXTURECRAFT_CONTROL_TOKEN="$(cat ~/.config/texturecraft/control-token)"
exec /home/nghialt/Desktop/DataHDD2/ArtCraft/texturecraft_extracted/squashfs-root/usr/bin/texturecraft-cli mcp --bridge 7878 --read-root /home/nghialt/Desktop/DataHDD1 --write-root /home/nghialt/Desktop/DataHDD1

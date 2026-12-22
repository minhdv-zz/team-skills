#!/usr/bin/env python3
"""Spec JSON -> `texturecraft-cli batch` JSON: colour fills limited to mesh parts.

Usage: make_color_batch.py spec.json out_batch.json
Then:  texturecraft-cli batch out_batch.json      (works on spec["open"], saves spec["save"])

spec = {
  "open": "Name_split.tcraft", "save": "Name_split_colored.tcraft",   # use a COPY, never the file the user has open
  "channels_off": ["metallic","roughness","normal","height"],        # optional, this is the default
  "sets": [
    {"ts": 0, "base_layer": 4,          # id of the user's bottom layer; new layers go above it. null = top of the stack
     "layers": [
       {"name": "SD Color Brick", "color": [0.72,0.16,0.12], "parts": ["Tower_Brick"]},
       {"name": "SD Shadow", "color": [0.26,0.11,0.15], "generator": "ambientOcclusion",
        "blend": {"mode": "Multiply", "opacity": 0.6}}
     ]}]
}
A layer may have: parts (geometry mask), generator (+ gen_params dict, e.g. {"invert":true,"level":0.5}),
blend ({"mode","opacity"} on baseColor). The user's own layers are never touched.
"""
import json, sys

def build(spec):
    off = spec.get("channels_off", ["metallic", "roughness", "normal", "height"])
    steps = []
    for st in spec["sets"]:
        steps.append({"id": "textureSet.select", "params": {"ts": st["ts"]}})
        if st.get("base_layer") is not None:
            steps.append({"id": "layer.select", "params": {"layer": st["base_layer"]}})
        for L in st["layers"]:
            steps.append({"id": "layer.add.fill", "params": {"name": L["name"], "color": L["color"]}})
            for ch in off:
                steps.append({"id": "layer.blend", "params": {"channel": ch, "enabled": False}})
            if L.get("parts"):
                steps.append({"id": "layer.set", "params": {"geometryMask": L["parts"]}})
            if L.get("generator"):
                p = {"generator": L["generator"], "name": L["name"] + " mask"}
                p.update(L.get("gen_params", {}))
                steps.append({"id": "effect.add.generator", "params": p})
            if L.get("blend"):
                p = {"channel": "baseColor"}; p.update(L["blend"])
                steps.append({"id": "layer.blend", "params": p})
    return {"open": spec["open"], "steps": steps, "save": spec["save"]}

if __name__ == "__main__":
    if len(sys.argv) != 3:
        print(__doc__); sys.exit(2)
    spec = json.load(open(sys.argv[1]))
    json.dump(build(spec), open(sys.argv[2], "w"))
    print("steps:", len(json.load(open(sys.argv[2]))["steps"]))

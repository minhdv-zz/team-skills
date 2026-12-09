#!/usr/bin/env python3
"""Talk to a running TextureCraft (started with `texturecraft --control PORT`).

Usage (run with `python3 -I` so nothing is imported from the current directory):
  tc_control.py [--port 7878] inspect                      # session.inspect (JSON)
  tc_control.py [--port 7878] cmd COMMAND_ID [JSON_PARAMS] # command.run, e.g. cmd layer.list ; cmd textureSet.select '{"ts":1}'
  tc_control.py [--port 7878] shot [3d|2d] OUT.png         # viewport.screenshot -> PNG file (put it under /tmp)
  tc_control.py [--port 7878] raw METHOD [JSON_PARAMS]     # any protocol method (ping, methods, ui.inspect, ...)
Output: the JSON result (shot prints width/height/path). Exit code 1 on an error reply.
The token is read from /tmp/texturecraft-control-PORT.token (written by the app at launch).
Protocol: docs/control-protocol.md in github.com/storytold/texturecraft.
"""
import base64, json, socket, sys

def main(argv):
    port = 7878
    if argv[:1] == ["--port"]:
        port = int(argv[1]); argv = argv[2:]
    if not argv:
        print(__doc__); return 2
    mode, rest = argv[0], argv[1:]
    token = open(f"/tmp/texturecraft-control-{port}.token").read().strip()
    s = socket.create_connection(("127.0.0.1", port), timeout=120)
    f = s.makefile("rw")
    def call(i, m, p):
        f.write(json.dumps({"id": i, "method": m, "params": p}) + "\n"); f.flush()
        return json.loads(f.readline())
    r = call(0, "auth", {"token": token})
    if not r.get("ok"):
        print(json.dumps(r)); return 1
    if mode == "inspect":
        r = call(1, "session.inspect", {})
    elif mode == "cmd":
        r = call(1, "command.run", {"id": rest[0], "params": json.loads(rest[1]) if len(rest) > 1 else {}})
    elif mode == "shot":
        view = rest[0] if len(rest) > 1 else "3d"; out = rest[-1]
        r = call(1, "viewport.screenshot", {"view": view})
        if r.get("ok"):
            res = r["result"]; open(out, "wb").write(base64.b64decode(res["png"]))
            print(json.dumps({"width": res["width"], "height": res["height"], "path": out})); return 0
    elif mode == "raw":
        r = call(1, rest[0], json.loads(rest[1]) if len(rest) > 1 else {})
    else:
        print(__doc__); return 2
    print(json.dumps(r.get("result", r), indent=1))
    return 0 if r.get("ok") else 1

if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))

#!/bin/bash
# Connect TextureCraft MCP: fixed token, app running, bridge of THIS Claude session restarted. usage: connect.sh [file.tcraft]
T=~/.config/texturecraft
if ! ss -ltn 2>/dev/null | grep -q ':7878 '; then
  (setsid nohup $T/launch.sh "$@" >/tmp/texturecraft-app.log 2>&1 </dev/null &); sleep 8
fi
(umask 077; tr -d '\n' < $T/control-token > /tmp/texturecraft-control-7878.token)
pid=$$; cl=""
while [ "$pid" -gt 1 ]; do
  if [ "$(cat /proc/$pid/comm 2>/dev/null)" = "claude" ]; then cl=$pid; break; fi
  pid=$(awk '{print $4}' /proc/$pid/stat 2>/dev/null); [ -z "$pid" ] && break
done
if [ -n "$cl" ]; then pkill -P "$cl" -f "^/[^ ]*/texturecraft-cli mcp" && echo "bridge of claude $cl restarted"; else echo "claude ancestor not found: not killing any bridge"; fi
python3 -I - <<'P'
import socket,json,os
t=open(os.path.expanduser('~/.config/texturecraft/control-token')).read().strip()
s=socket.create_connection(('127.0.0.1',7878),timeout=5)
s.sendall((json.dumps({"id":0,"method":"auth","params":{"token":t}})+"\n").encode())
print('app auth:',s.recv(200).decode().strip()[:80])
P

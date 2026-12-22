#!/bin/bash
# Connect TextureCraft MCP (0.7.3). usage: connect.sh [A.tcraft [B.tcraft]]
#   A -> app on port 7878 (MCP server texturecraft-app), B -> app on port 7879 (MCP server texturecraft-app2).
# An app is launched only if its port is not already listening AND a file was given for it.
T=~/.config/texturecraft
launch() { # port file
  if ! ss -ltn 2>/dev/null | grep -q ":$1 "; then
    if [ -n "$2" ]; then (setsid nohup $T/launch.sh -p "$1" "$2" >/tmp/texturecraft-app-$1.log 2>&1 </dev/null &); sleep 8
    elif [ "$1" = 7878 ]; then (setsid nohup $T/launch.sh -p 7878 >/tmp/texturecraft-app-7878.log 2>&1 </dev/null &); sleep 8
    fi
  fi
}
launch 7878 "$1"
launch 7879 "$2"
for p in 7878 7879; do (umask 077; tr -d '\n' < $T/control-token > /tmp/texturecraft-control-$p.token); done
pid=$$; cl=""
while [ "$pid" -gt 1 ]; do
  if [ "$(cat /proc/$pid/comm 2>/dev/null)" = "claude" ]; then cl=$pid; break; fi
  pid=$(awk '{print $4}' /proc/$pid/stat 2>/dev/null); [ -z "$pid" ] && break
done
if [ -n "$cl" ]; then pkill -P "$cl" -f "^/[^ ]*/texturecraft-cli mcp" && echo "bridges of claude $cl restarted"; else echo "claude ancestor not found: not killing any bridge"; fi
python3 -I - <<'P'
import socket,json,os
t=open(os.path.expanduser('~/.config/texturecraft/control-token')).read().strip()
for port in (7878,7879):
    try:
        s=socket.create_connection(('127.0.0.1',port),timeout=5); f=s.makefile('rw')
        f.write(json.dumps({"id":0,"method":"auth","params":{"token":t}})+"\n"); f.flush(); r=json.loads(f.readline())
        f.write(json.dumps({"id":1,"method":"session.inspect","params":{}})+"\n"); f.flush(); d=json.loads(f.readline()); d=d.get('result',d)
        print(port,'auth ok' if r.get('ok') else r,'|',d.get('project'),'|',(d.get('path') or '(no file)').split('/')[-1],'| modified',d.get('modified'))
    except Exception as e: print(port,'not running' if isinstance(e,ConnectionRefusedError) else e)
P

#!/usr/bin/env python3
"""SSH ProxyCommand: tunnel through the VM's HTTP egress proxy via CONNECT.
No credentials involved. Durable copy lives in the repo so a VM restart
does not lose it (the old /tmp copy was wiped by a restart on 2026-12-05).
Usage: ProxyCommand=python3 <this file> %h %p

Notes: uses raw os.read/os.write (never buffered reads) so small SSH
handshake packets are forwarded immediately, and forwards any bytes that
arrive together with the proxy's 200 response (e.g. the server banner).
"""
import os
import socket
import sys
import threading
from urllib.parse import urlparse

host, port = sys.argv[1], int(sys.argv[2])
proxy = os.environ.get('HTTPS_PROXY') or os.environ.get('HTTP_PROXY') or 'http://hatch-egress-proxy:3128'
u = urlparse(proxy)
s = socket.create_connection((u.hostname, u.port or 3128), timeout=20)
s.sendall(f"CONNECT {host}:{port} HTTP/1.1\r\nHost: {host}:{port}\r\n\r\n".encode())
resp = b''
while b'\r\n\r\n' not in resp:
    chunk = s.recv(4096)
    if not chunk:
        break
    resp += chunk
head, sep, tail = resp.partition(b'\r\n\r\n')
if not sep or b' 200 ' not in head.split(b'\r\n', 1)[0]:
    sys.stderr.write('proxy CONNECT failed: ' + resp.decode('utf-8', 'replace')[:300] + '\n')
    sys.exit(1)
if tail:
    os.write(1, tail)


def stdin_to_sock():
    try:
        while True:
            data = os.read(0, 65536)
            if not data:
                break
            s.sendall(data)
    except OSError:
        pass
    finally:
        try:
            s.shutdown(socket.SHUT_WR)
        except OSError:
            pass


t = threading.Thread(target=stdin_to_sock, daemon=True)
t.start()
try:
    while True:
        data = s.recv(65536)
        if not data:
            break
        os.write(1, data)
except OSError:
    pass

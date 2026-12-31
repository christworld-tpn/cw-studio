# a pretend CW Studios server: keeps what CW Studio sends, so the check can look at it
import http.server, os, json, base64, sys, time
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True); LOG = open(os.path.join(OUT, 'log.txt'), 'a', buffering=1)
T0 = time.time(); down = lambda: os.path.exists(os.path.join(OUT, 'down'))
class H(http.server.BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def log_message(s, *a): pass
    def body(s): return s.rfile.read(int(s.headers.get('content-length') or 0))
    def say(s, o, c=200):
        b = json.dumps(o).encode(); s.send_response(c); s.send_header('content-length', str(len(b))); s.end_headers(); s.wfile.write(b)
    def do_PUT(s):
        if down(): s.close_connection = True; s.connection.close(); return
        b = s.body(); p = s.path.replace('/tv/hls/put/', ''); key = s.headers.get('x-cw-key') == 'TESTKEY'
        LOG.write('%.1f PUT %s %d %s\n' % (time.time() - T0, p, len(b), key))
        if not key: return s.say({'ok': False, 'error': 'wrong live key'}, 403)
        if p != 'test':
            f = os.path.join(OUT, *p.split('/')); os.makedirs(os.path.dirname(f), exist_ok=True); open(f, 'wb').write(b)
            if s.headers.get('x-cw-list'): open(os.path.join(os.path.dirname(f), 'index.m3u8'), 'wb').write(base64.b64decode(s.headers['x-cw-list']))
        s.say({'ok': True})
    def do_POST(s):
        if down(): s.close_connection = True; s.connection.close(); return
        b = json.loads(s.body() or b'{}'); b.pop('key', None); LOG.write('%.1f POST %s %s\n' % (time.time() - T0, s.path, json.dumps(b))); s.say({'ok': True})
http.server.ThreadingHTTPServer(('127.0.0.1', 8787), H).serve_forever()

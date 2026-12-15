#!/usr/bin/env python3
"""ゲーム配信 + ラップの世界ランクAPI。 python3 server.py [ポート]  (省略時は環境変数 PORT、なければ 8000)"""
import json, os, sys, threading, time, functools
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
ROOT = os.path.dirname(os.path.abspath(__file__)); DB = os.path.join(ROOT, 'ranking.json'); LOCK = threading.Lock()
def load():
    try:
        with open(DB, encoding='utf-8') as f: return json.load(f)
    except (OSError, ValueError): return []
class H(SimpleHTTPRequestHandler):
    def send(self, code, obj):
        b = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code); self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(b))); self.send_header('Cache-Control', 'no-store'); self.end_headers(); self.wfile.write(b)
    def end_headers(self):
        # 更新後に古いJSが使われないよう、毎回サーバーへ確認させる
        if not self.path.startswith('/api/'): self.send_header('Cache-Control', 'no-cache')
        super().end_headers()
    def do_GET(self):
        if self.path.split('?')[0] == '/api/ranking': return self.send(200, load())
        super().do_GET()
    def do_POST(self):
        if self.path != '/api/ranking': return self.send(404, {})
        try:
            n = int(self.headers.get('Content-Length', 0)); assert 0 < n < 1000
            d = json.loads(self.rfile.read(n)); t = float(d['time']); assert 25 < t < 600
            e = dict(name=str(d['name']).strip()[:12] or 'PLAYER', time=round(t, 3), car=str(d['car'])[:12], sens=max(50, min(300, int(d['sens']))), at=int(time.time()), course=max(0, min(4, int(d.get('course', 0)))))
        except Exception: return self.send(400, {'error': 'bad request'})
        with LOCK:
            r = load(); old = next((x for x in r if x['name'] == e['name'] and x.get('course', 0) == e['course']), None)
            if not old or e['time'] < old['time']:
                r = sorted([x for x in r if x is not old] + [e], key=lambda x: x['time'])
                r = [x for c in range(5) for x in [y for y in r if y.get('course', 0) == c][:100]]
                with open(DB + '.tmp', 'w', encoding='utf-8') as f: json.dump(r, f, ensure_ascii=False)
                os.replace(DB + '.tmp', DB)
        self.send(200, r)
if __name__ == '__main__':
    port = int(sys.argv[1] if len(sys.argv) > 1 else os.environ.get('PORT') or 8000)
    print('http://localhost:%d/' % port)
    ThreadingHTTPServer(('', port), functools.partial(H, directory=ROOT)).serve_forever()

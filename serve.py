#!/usr/bin/env python3
# 本地自测服务：固定端口 8090，响应时把 LLM key 注入前端，密钥不落盘到 HTML
import os, re, sys
from http.server import BaseHTTPRequestHandler, HTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
PORT = int(os.environ.get('PORT', '8090'))

def page_html():
    with open(os.path.join(ROOT, 'ai_module.html'), encoding='utf-8') as f:
        h = f.read()
    # 注入密钥（不写进磁盘上的 html 文件）
    key = os.environ.get('SILICONFLOW_KEY', '')
    h = h.replace("const key=window.__LLM_KEY__||'';",
                  "window.__LLM_KEY__=%r;const key=window.__LLM_KEY__;" % key)
    return h.encode('utf-8')

class H(BaseHTTPRequestHandler):
    def _send(self, body, ctype):
        self.send_response(200)
        self.send_header('Content-Type', ctype)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path in ('/', '/index.html', '/ai'):
            self._send(page_html(), 'text/html; charset=utf-8')
        elif self.path == '/echarts.min.js':
            with open(os.path.join(ROOT, 'echarts.min.js'), 'rb') as f:
                self._send(f.read(), 'application/javascript; charset=utf-8')
        else:
            self.send_response(404); self.end_headers()

    def log_message(self, *a):
        pass

if __name__ == '__main__':
    srv = HTTPServer(('127.0.0.1', PORT), H)
    print('serving on http://127.0.0.1:%d  (key injected from $SILICONFLOW_KEY)' % PORT, flush=True)
    srv.serve_forever()
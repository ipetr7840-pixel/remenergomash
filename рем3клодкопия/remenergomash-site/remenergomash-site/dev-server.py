#!/usr/bin/env python3
"""Локальный сервер для просмотра сайта с поддержкой прямых ссылок (/machining и т. д.).
Запуск: python3 dev-server.py  ->  http://localhost:8080
На Cloudflare Pages файл не нужен: там такой же возврат index.html работает по умолчанию."""
import http.server, os, socketserver

ROOT = os.path.dirname(os.path.abspath(__file__))
PORT = int(os.environ.get("PORT", "8080"))

class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def send_head(self):
        path = self.translate_path(self.path.split("?")[0].split("#")[0])
        if not os.path.exists(path) and "." not in os.path.basename(path):
            self.path = "/index.html"
        return super().send_head()

with socketserver.TCPServer(("", PORT), Handler) as httpd:
    print(f"http://localhost:{PORT}")
    httpd.serve_forever()

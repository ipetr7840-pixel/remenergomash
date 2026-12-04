import functools
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HOST = "127.0.0.1"
PORT = 8000
BASE_DIR = Path(__file__).resolve().parent

handler = functools.partial(SimpleHTTPRequestHandler, directory=str(BASE_DIR))

with ThreadingHTTPServer((HOST, PORT), handler) as httpd:
    url = f"http://{HOST}:{PORT}/index.html"
    print(f"Сервер запущен: {url} (остановка: Ctrl+C)")
    webbrowser.open(url)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nСервер остановлен.")
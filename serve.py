"""Local static server, loopback only; standard library."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from pathlib import Path
import webbrowser, threading
class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        if self.path.split('?')[0].endswith(('.musicxml','.json')):
            self.send_header('Cache-Control','no-store')
        super().end_headers()
    extensions_map={**SimpleHTTPRequestHandler.extensions_map,'.musicxml':'application/xml'}
with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(Path(__file__).resolve().parent))) as server:
    url=f'http://127.0.0.1:{server.server_port}/'
    print('讚美詩移調 App：'+url+'\n關閉此終端機或按 Ctrl+C 停止。',flush=True)
    threading.Timer(.3,lambda:webbrowser.open(url)).start()
    try:server.serve_forever()
    except KeyboardInterrupt:pass

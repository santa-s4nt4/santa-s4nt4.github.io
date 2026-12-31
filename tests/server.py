"""Local preview with the same extensionless HTML paths as GitHub Pages."""
import os
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


class PagesHandler(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        filename = super().translate_path(path)
        if not os.path.exists(filename) and os.path.isfile(filename + '.html'):
            return filename + '.html'
        return filename

    def log_request(self, code='-', size='-'):
        if code != 200:
            super().log_request(code, size)

    def copyfile(self, source, outputfile):
        try:
            super().copyfile(source, outputfile)
        except (BrokenPipeError, ConnectionResetError):
            # Browsers can cancel outstanding font requests when navigating.
            pass


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 1421
    ThreadingHTTPServer(('127.0.0.1', port), PagesHandler).serve_forever()

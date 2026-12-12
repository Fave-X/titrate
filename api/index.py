"""Unified Vercel Python serverless entrypoint for Titrate (/api/health, /api/census, /api/titrate)."""
from __future__ import annotations

import json
import urllib.parse
from http.server import BaseHTTPRequestHandler

from server.handlers import handle_census, handle_health, handle_titrate


class handler(BaseHTTPRequestHandler):
    def _send_json(self, status: int, payload: dict) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path.rstrip("/") or "/"
        qs = urllib.parse.parse_qs(parsed.query)

        if path == "/api/health":
            st, data = handle_health()
            self._send_json(st, data)
            return
        if path == "/api/census":
            st, data = handle_census()
            self._send_json(st, data)
            return
        if path == "/api/titrate":
            addr = (qs.get("address") or qs.get("pool") or qs.get("q") or [""])[0]
            st, data = handle_titrate(addr)
            self._send_json(st, data)
            return
        self._send_json(404, {"error": f"Unknown API endpoint: {path}"})

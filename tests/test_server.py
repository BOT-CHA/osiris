import json
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path

import server


class ReservationApiTests(unittest.TestCase):
    def setUp(self):
        self.temporary_directory = tempfile.TemporaryDirectory()
        server.DATABASE = Path(self.temporary_directory.name) / "reservations.sqlite3"
        server.initialize_database()
        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.ReservationHandler)
        self.thread = threading.Thread(target=self.httpd.serve_forever)
        self.thread.start()
        self.base_url = f"http://127.0.0.1:{self.httpd.server_port}"

    def tearDown(self):
        self.httpd.shutdown()
        self.thread.join()
        self.httpd.server_close()
        self.temporary_directory.cleanup()

    def request(self, path, method="GET", payload=None):
        body = json.dumps(payload).encode("utf-8") if payload is not None else None
        request = urllib.request.Request(
            self.base_url + path,
            data=body,
            method=method,
            headers={"Content-Type": "application/json"} if body else {},
        )
        try:
            response = urllib.request.urlopen(request)
        except urllib.error.HTTPError as error:
            return error.code, json.loads(error.read().decode("utf-8"))
        with response:
            content = response.read()
            return response.status, json.loads(content.decode("utf-8")) if content else None

    def sample_reservation(self, **overrides):
        return {
            "date": "2026-12-18",
            "tableId": "T01",
            "rp": "Sarah Lenoir",
            "client": "Camille Dupont",
            "instagram": "camille",
            "guests": 4,
            "budget": 800,
            **overrides,
        }

    def test_reservation_is_persisted_and_can_be_updated_or_deleted(self):
        status, created = self.request(
            "/api/reservations", "POST", self.sample_reservation()
        )
        self.assertEqual(status, 201)

        server.initialize_database()
        status, listing = self.request("/api/reservations")
        self.assertEqual(status, 200)
        self.assertEqual(listing["reservations"][0]["id"], created["reservation"]["id"])

        reservation_id = created["reservation"]["id"]
        status, updated = self.request(
            f"/api/reservations/{reservation_id}",
            "PUT",
            self.sample_reservation(client="Client modifié"),
        )
        self.assertEqual(status, 200)
        self.assertEqual(updated["reservation"]["client"], "Client modifié")

        status, _ = self.request(
            f"/api/reservations/{reservation_id}", "DELETE"
        )
        self.assertEqual(status, 204)
        self.assertEqual(self.request("/api/reservations")[1]["reservations"], [])

    def test_rejects_duplicate_table_and_excess_capacity(self):
        self.assertEqual(
            self.request("/api/reservations", "POST", self.sample_reservation())[0],
            201,
        )
        self.assertEqual(
            self.request("/api/reservations", "POST", self.sample_reservation())[0],
            409,
        )
        status, error = self.request(
            "/api/reservations",
            "POST",
            self.sample_reservation(tableId="T02", guests=7),
        )
        self.assertEqual(status, 400)
        self.assertIn("accepte", error["error"])


if __name__ == "__main__":
    unittest.main()

import json
import math
import os
import sqlite3
import uuid
from datetime import date
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote


ROOT = Path(__file__).resolve().parent
DATABASE = Path(os.environ.get("OSIRIS_DB_PATH", ROOT / "data" / "reservations.sqlite3")).expanduser()
if not DATABASE.is_absolute():
    DATABASE = ROOT / DATABASE
PORT = int(os.environ.get("PORT", "8000"))
HOST = os.environ.get("HOST", "127.0.0.1")
TABLE_CAPACITIES = {
    "T01": 8, "T02": 6, "T03": 8, "T04": 10,
    "T05": 6, "T06": 8, "T07": 8, "T08": 6,
    "T09": 6, "T10": 8, "T11": 8, "T12": 10,
}


def connect_database():
    connection = sqlite3.connect(DATABASE, timeout=10)
    connection.row_factory = sqlite3.Row
    return connection


def initialize_database():
    DATABASE.parent.mkdir(parents=True, exist_ok=True)
    with connect_database() as connection:
        connection.execute("PRAGMA journal_mode = WAL")
        connection.execute("""
            CREATE TABLE IF NOT EXISTS reservations (
                id TEXT PRIMARY KEY,
                service_date TEXT NOT NULL,
                table_id TEXT NOT NULL,
                rp TEXT NOT NULL,
                client TEXT NOT NULL,
                instagram TEXT NOT NULL DEFAULT '',
                guests INTEGER NOT NULL,
                budget REAL NOT NULL,
                UNIQUE (service_date, table_id)
            )
        """)
        connection.execute(
            "CREATE INDEX IF NOT EXISTS reservations_service_date "
            "ON reservations(service_date)"
        )


def reservation_json(row):
    return {
        "id": row["id"],
        "date": row["service_date"],
        "tableId": row["table_id"],
        "rp": row["rp"],
        "client": row["client"],
        "instagram": row["instagram"],
        "guests": row["guests"],
        "budget": row["budget"],
    }


def validate_reservation(payload):
    if not isinstance(payload, dict):
        raise ValueError("Les données de réservation sont invalides.")

    service_date = payload.get("date")
    try:
        parsed_date = date.fromisoformat(service_date)
    except (TypeError, ValueError):
        raise ValueError("La date de réservation est invalide.") from None
    if parsed_date.isoformat() != service_date:
        raise ValueError("La date de réservation est invalide.")
    if parsed_date.weekday() not in (4, 5):
        raise ValueError("Les réservations sont possibles uniquement le vendredi et le samedi.")

    table_id = payload.get("tableId")
    if not isinstance(table_id, str) or table_id not in TABLE_CAPACITIES:
        raise ValueError("La table sélectionnée n’existe pas.")

    rp = payload.get("rp")
    client = payload.get("client")
    instagram = payload.get("instagram", "")
    if not isinstance(rp, str) or not rp.strip() or len(rp.strip()) > 70:
        raise ValueError("Le nom du RP est obligatoire (70 caractères maximum).")
    if not isinstance(client, str) or not client.strip() or len(client.strip()) > 70:
        raise ValueError("Le nom du client est obligatoire (70 caractères maximum).")
    if not isinstance(instagram, str) or len(instagram.strip()) > 40:
        raise ValueError("Le compte Instagram est limité à 40 caractères.")

    guests = payload.get("guests")
    if isinstance(guests, bool) or not isinstance(guests, int):
        raise ValueError("Le nombre de clients doit être un nombre entier.")
    if guests < 1 or guests > TABLE_CAPACITIES[table_id]:
        raise ValueError(f"Cette table accepte entre 1 et {TABLE_CAPACITIES[table_id]} clients.")

    budget = payload.get("budget")
    if isinstance(budget, bool) or not isinstance(budget, (int, float)):
        raise ValueError("Le budget doit être un montant positif.")
    if not math.isfinite(budget) or budget < 0 or budget > 100_000_000:
        raise ValueError("Le budget doit être compris entre 0 et 100 000 000 €.")

    return {
        "date": service_date,
        "tableId": table_id,
        "rp": rp.strip(),
        "client": client.strip(),
        "instagram": instagram.strip().lstrip("@"),
        "guests": guests,
        "budget": budget,
    }


class ReservationHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def send_json(self, status, payload=None):
        body = b"" if payload is None else json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if body:
            self.wfile.write(body)

    def read_json(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            raise ValueError("La taille de la requête est invalide.") from None
        if length < 1 or length > 65536:
            raise ValueError("La requête est vide ou trop volumineuse.")
        try:
            return json.loads(self.rfile.read(length))
        except (json.JSONDecodeError, UnicodeDecodeError):
            raise ValueError("Le contenu JSON est invalide.") from None

    def do_GET(self):
        if self.path == "/api/reservations":
            with connect_database() as connection:
                rows = connection.execute(
                    "SELECT * FROM reservations ORDER BY service_date, table_id"
                ).fetchall()
            self.send_json(200, {"reservations": [reservation_json(row) for row in rows]})
            return
        if self.path.startswith("/api/"):
            self.send_json(404, {"error": "Cette route API n’existe pas."})
            return
        static_path = self.path.split("?", 1)[0]
        if static_path.rstrip("/") == "/data" or static_path.startswith("/data/"):
            self.send_error(404)
            return
        super().do_GET()

    def do_POST(self):
        if self.path != "/api/reservations":
            self.send_json(404, {"error": "Cette route API n’existe pas."})
            return
        try:
            reservation = validate_reservation(self.read_json())
        except ValueError as error:
            self.send_json(400, {"error": str(error)})
            return

        reservation_id = str(uuid.uuid4())
        try:
            with connect_database() as connection:
                connection.execute(
                    """INSERT INTO reservations
                       (id, service_date, table_id, rp, client, instagram, guests, budget)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                    (
                        reservation_id, reservation["date"], reservation["tableId"],
                        reservation["rp"], reservation["client"], reservation["instagram"],
                        reservation["guests"], reservation["budget"],
                    ),
                )
                row = connection.execute(
                    "SELECT * FROM reservations WHERE id = ?", (reservation_id,)
                ).fetchone()
        except sqlite3.IntegrityError:
            self.send_json(409, {"error": "Cette table est déjà réservée pour cette date."})
            return
        self.send_json(201, {"reservation": reservation_json(row)})

    def do_PUT(self):
        reservation_id = self.reservation_id_from_path()
        if reservation_id is None:
            self.send_json(404, {"error": "Cette réservation n’existe pas."})
            return
        try:
            reservation = validate_reservation(self.read_json())
        except ValueError as error:
            self.send_json(400, {"error": str(error)})
            return

        try:
            with connect_database() as connection:
                cursor = connection.execute(
                    """UPDATE reservations
                       SET service_date = ?, table_id = ?, rp = ?, client = ?,
                           instagram = ?, guests = ?, budget = ?
                       WHERE id = ?""",
                    (
                        reservation["date"], reservation["tableId"], reservation["rp"],
                        reservation["client"], reservation["instagram"], reservation["guests"],
                        reservation["budget"], reservation_id,
                    ),
                )
                if cursor.rowcount == 0:
                    self.send_json(404, {"error": "Cette réservation n’existe plus."})
                    return
                row = connection.execute(
                    "SELECT * FROM reservations WHERE id = ?", (reservation_id,)
                ).fetchone()
        except sqlite3.IntegrityError:
            self.send_json(409, {"error": "Cette table est déjà réservée pour cette date."})
            return
        self.send_json(200, {"reservation": reservation_json(row)})

    def do_DELETE(self):
        reservation_id = self.reservation_id_from_path()
        if reservation_id is None:
            self.send_json(404, {"error": "Cette réservation n’existe pas."})
            return
        with connect_database() as connection:
            cursor = connection.execute(
                "DELETE FROM reservations WHERE id = ?", (reservation_id,)
            )
        if cursor.rowcount == 0:
            self.send_json(404, {"error": "Cette réservation n’existe plus."})
            return
        self.send_json(204)

    def reservation_id_from_path(self):
        prefix = "/api/reservations/"
        if not self.path.startswith(prefix):
            return None
        reservation_id = unquote(self.path[len(prefix):])
        try:
            return str(uuid.UUID(reservation_id))
        except (ValueError, AttributeError):
            return None

    def log_message(self, format_string, *args):
        super().log_message(format_string, *args)


if __name__ == "__main__":
    initialize_database()
    server = ThreadingHTTPServer((HOST, PORT), ReservationHandler)
    print(f"Maison Noire démarre sur http://{HOST}:{PORT}")
    print(f"Base SQLite persistante : {DATABASE}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nArrêt du serveur.")
    finally:
        server.server_close()

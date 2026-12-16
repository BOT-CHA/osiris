import test from "node:test";
import assert from "node:assert/strict";
import { mapReservation, reservationPayload } from "../src/data.js";

test("maps persisted Supabase reservation columns to the interface model", () => {
  assert.deepEqual(mapReservation({
    id: "reservation-id",
    service_date: "2026-12-18",
    table_id: "T01",
    rp: "Sarah Lenoir",
    client: "Camille Dupont",
    instagram: "camille",
    guests: 4,
    budget: "800.50"
  }), {
    id: "reservation-id",
    date: "2026-12-18",
    tableId: "T01",
    rp: "Sarah Lenoir",
    client: "Camille Dupont",
    instagram: "camille",
    guests: 4,
    budget: 800.5
  });
});

test("maps reservation form values to the database schema", () => {
  assert.deepEqual(reservationPayload({
    date: "2026-12-18",
    tableId: "T01",
    rp: "Sarah Lenoir",
    client: "Camille Dupont",
    instagram: "",
    guests: "4",
    budget: "800"
  }), {
    service_date: "2026-12-18",
    table_id: "T01",
    rp: "Sarah Lenoir",
    client: "Camille Dupont",
    instagram: "",
    guests: 4,
    budget: 800
  });
});

import test from "node:test";
import assert from "node:assert/strict";
import { getAppointmentValidationError } from "../appointment-rules.js";

const validAppointment = {
    model: "manicure-rosa",
    date: "2027-01-04",
    time: "09:30"
};

test("accepts a valid appointment", () => {
    assert.equal(getAppointmentValidationError(validAppointment, "2027-01-01"), "");
    assert.equal(
        getAppointmentValidationError({ ...validAppointment, model: "mao-e-pe" }, "2027-01-01"),
        ""
    );
});

test("rejects unknown services and malformed dates", () => {
    assert.equal(
        getAppointmentValidationError({ ...validAppointment, model: "free-service" }, "2027-01-01"),
        "Escolha um modelo ou serviço válido."
    );
    assert.equal(
        getAppointmentValidationError({ ...validAppointment, date: "2027-02-30" }, "2027-01-01"),
        "Escolha uma data válida."
    );
});

test("rejects past dates and Sundays", () => {
    assert.equal(
        getAppointmentValidationError({ ...validAppointment, date: "2026-12-31" }, "2027-01-01"),
        "Escolha uma data futura."
    );
    assert.equal(
        getAppointmentValidationError({ ...validAppointment, date: "2027-01-03" }, "2027-01-01"),
        "Os atendimentos são de segunda a sábado. Escolha outro dia."
    );
});

test("uses the salon's local date when the server is already on the next UTC day", () => {
    assert.equal(
        getAppointmentValidationError(
            { ...validAppointment, date: "2027-01-01", time: "18:00" },
            new Date("2027-01-02T01:00:00.000Z")
        ),
        "Escolha um horário que ainda não passou."
    );
});

test("rejects a time that has already passed in the salon's timezone", () => {
    assert.equal(
        getAppointmentValidationError(
            { ...validAppointment, date: "2027-01-04", time: "10:59" },
            new Date("2027-01-04T14:00:00.000Z")
        ),
        "Escolha um horário que ainda não passou."
    );
    assert.equal(
        getAppointmentValidationError(
            { ...validAppointment, date: "2027-01-04", time: "11:00" },
            new Date("2027-01-04T14:00:00.000Z")
        ),
        ""
    );
});

test("accepts the closing time and rejects times outside business hours", () => {
    assert.equal(
        getAppointmentValidationError({ ...validAppointment, time: "18:00" }, "2027-01-01"),
        ""
    );
    assert.equal(
        getAppointmentValidationError({ ...validAppointment, time: "18:01" }, "2027-01-01"),
        "Escolha um horário entre 9h e 18h."
    );
    assert.equal(
        getAppointmentValidationError({ ...validAppointment, time: "08:59" }, "2027-01-01"),
        "Escolha um horário entre 9h e 18h."
    );
});

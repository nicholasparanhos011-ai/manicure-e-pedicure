import test from "node:test";
import assert from "node:assert/strict";
import { getReviewValidationError } from "../review-rules.js";

test("accepts a review with a valid rating and comment", () => {
    assert.equal(getReviewValidationError(5, "Adorei o atendimento!"), "");
});

test("rejects ratings outside the five-star range", () => {
    for (const rating of [0, 6, "5", 2.5, null]) {
        assert.equal(
            getReviewValidationError(rating, "Atendimento muito bom"),
            "Escolha uma nota de 1 a 5 estrelas."
        );
    }
});

test("rejects empty, too short, and oversized comments", () => {
    assert.equal(getReviewValidationError(4, "  "), "Escreva um comentário com 3 a 1000 caracteres.");
    assert.equal(getReviewValidationError(4, " ok "), "Escreva um comentário com 3 a 1000 caracteres.");
    assert.equal(getReviewValidationError(4, "x".repeat(1001)), "Escreva um comentário com 3 a 1000 caracteres.");
});

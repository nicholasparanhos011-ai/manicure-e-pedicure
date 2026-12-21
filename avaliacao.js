const reviewForm = document.querySelector("#review-form");
const feedback = document.querySelector("#review-feedback");
const commentField = document.querySelector("#review-comment");
const submitButton = document.querySelector("#review-submit");
const existingReviewNote = document.querySelector("#review-note");
const ratingOptions = [...reviewForm.querySelectorAll('input[name="rating"]')];

function updateRatingDisplay() {
    const selectedRating = Number(reviewForm.elements.rating.value || 0);
    for (const option of ratingOptions) {
        option.closest(".rating-option").classList.toggle("is-selected", Number(option.value) <= selectedRating);
    }
}

async function loadReview() {
    try {
        const response = await fetch("/api/review", {
            credentials: "same-origin",
            cache: "no-store"
        });
        const result = await response.json();
        if (!response.ok) {
            throw new Error(result.error || "Não foi possível carregar sua avaliação.");
        }

        if (result.review) {
            reviewForm.elements.rating.value = String(result.review.rating);
            commentField.value = result.review.comment;
            existingReviewNote.hidden = false;
            submitButton.textContent = "Atualizar avaliação";
        }
        updateRatingDisplay();
        feedback.textContent = "";
    } catch (error) {
        feedback.textContent = error instanceof Error
            ? error.message
            : "Não foi possível carregar sua avaliação.";
    } finally {
        submitButton.disabled = false;
    }
}

reviewForm.addEventListener("change", (event) => {
    if (event.target.name === "rating") {
        updateRatingDisplay();
    }
});

reviewForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const rating = Number(reviewForm.elements.rating.value);
    const comment = commentField.value;
    submitButton.disabled = true;
    feedback.textContent = "Salvando sua avaliação...";

    try {
        const response = await fetch("/api/review", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({ rating, comment })
        });
        const result = await response.json();
        if (!response.ok) {
            throw new Error(result.error || "Não foi possível salvar sua avaliação.");
        }

        existingReviewNote.hidden = false;
        submitButton.textContent = "Atualizar avaliação";
        feedback.textContent = "Sua avaliação foi salva. Obrigada por compartilhar sua experiência!";
    } catch (error) {
        feedback.textContent = error instanceof Error
            ? error.message
            : "Não foi possível salvar sua avaliação.";
    } finally {
        submitButton.disabled = false;
    }
});

loadReview();

export function getReviewValidationError(rating, comment) {
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        return "Escolha uma nota de 1 a 5 estrelas.";
    }

    if (typeof comment !== "string" || comment.trim().length < 3 || comment.trim().length > 1000) {
        return "Escreva um comentário com 3 a 1000 caracteres.";
    }

    return "";
}

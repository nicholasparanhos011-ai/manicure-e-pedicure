const bookingForm = document.querySelector("#booking-form");
const feedback = document.querySelector("#booking-feedback");
const submitButton = bookingForm.querySelector('button[type="submit"]');

bookingForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    feedback.textContent = "";

    submitButton.disabled = true;
    submitButton.setAttribute("aria-busy", "true");
    feedback.textContent = "Preparando sua conversa...";

    try {
        const response = await fetch("/api/appointments/whatsapp", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({})
        });
        const result = await response.json();
        if (!response.ok) {
            throw new Error(result.error || "Não foi possível preparar a conversa pelo WhatsApp.");
        }

        const message = "oii, gostaria de agendar um horario!";
        const whatsappUrl = `https://wa.me/5511976220187?text=${encodeURIComponent(message)}`;
        window.location.assign(whatsappUrl);
    } catch (error) {
        feedback.textContent = error instanceof Error
            ? error.message
            : "Não foi possível preparar a conversa pelo WhatsApp. Tente novamente.";
        submitButton.disabled = false;
        submitButton.removeAttribute("aria-busy");
    }
});

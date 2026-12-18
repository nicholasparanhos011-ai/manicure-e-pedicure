const bookingForm = document.querySelector("#booking-form");
const dateInput = document.querySelector("#booking-date");
const modelInput = document.querySelector("#booking-model");
const timeInput = document.querySelector("#booking-time");
const feedback = document.querySelector("#booking-feedback");
const submitButton = bookingForm.querySelector('button[type="submit"]');

const today = new Date();
const localToday = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0")
].join("-");
dateInput.min = localToday;

const requestedModel = new URLSearchParams(window.location.search).get("modelo");
if (requestedModel && Array.from(modelInput.options).some((option) => option.value === requestedModel)) {
    modelInput.value = requestedModel;
}

dateInput.addEventListener("input", () => {
    dateInput.setCustomValidity("");
});

bookingForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    dateInput.setCustomValidity("");
    feedback.textContent = "";

    const appointmentDate = new Date(`${dateInput.value}T00:00:00`);
    if (appointmentDate.getDay() === 0) {
        dateInput.setCustomValidity("Os atendimentos são de segunda a sábado. Escolha outro dia.");
        dateInput.reportValidity();
        return;
    }

    const [year, month, day] = dateInput.value.split("-");
    const selectedModel = modelInput.selectedOptions[0].textContent.trim();
    submitButton.disabled = true;
    submitButton.setAttribute("aria-busy", "true");
    feedback.textContent = "Registrando seu pedido...";

    try {
        const response = await fetch("/api/appointments", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({
                model: modelInput.value,
                date: dateInput.value,
                time: timeInput.value
            })
        });
        const result = await response.json();
        if (!response.ok) {
            throw new Error(result.error || "Não foi possível registrar o agendamento.");
        }

        const message = [
            "Olá! Gostaria de agendar um horário.",
            `Nome de usuário: ${result.username}`,
            `Modelo ou serviço: ${selectedModel}`,
            `Dia: ${day}/${month}/${year}`,
            `Horário: ${timeInput.value}`,
            `Código do pedido: ${result.id}`
        ].join("\n");
        const whatsappUrl = `https://wa.me/5511976220187?text=${encodeURIComponent(message)}`;
        window.location.assign(whatsappUrl);
    } catch (error) {
        feedback.textContent = error instanceof Error
            ? error.message
            : "Não foi possível registrar o agendamento. Tente novamente.";
        submitButton.disabled = false;
        submitButton.removeAttribute("aria-busy");
    }
});

const bookingForm = document.querySelector("#booking-form");
const dateInput = document.querySelector("#booking-date");
const modelInput = document.querySelector("#booking-model");
const timeInput = document.querySelector("#booking-time");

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

bookingForm.addEventListener("submit", (event) => {
    event.preventDefault();
    dateInput.setCustomValidity("");

    const appointmentDate = new Date(`${dateInput.value}T00:00:00`);
    if (appointmentDate.getDay() === 0) {
        dateInput.setCustomValidity("Os atendimentos são de segunda a sábado. Escolha outro dia.");
        dateInput.reportValidity();
        return;
    }

    const [year, month, day] = dateInput.value.split("-");
    const selectedModel = modelInput.selectedOptions[0].textContent.trim();
    const message = [
        "Olá! Gostaria de agendar um horário.",
        `Modelo ou serviço: ${selectedModel}`,
        `Dia: ${day}/${month}/${year}`,
        `Horário: ${timeInput.value}`
    ].join("\n");
    const whatsappUrl = `https://wa.me/5511976220187?text=${encodeURIComponent(message)}`;
    window.location.assign(whatsappUrl);
});

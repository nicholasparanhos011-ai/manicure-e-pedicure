import { appointmentModelLabels } from "./appointment-rules.js";

const feedback = document.querySelector("#rewards-feedback");
const count = document.querySelector("#reward-count");
const stamps = document.querySelector("#reward-stamps");
const progress = document.querySelector("#reward-progress");
const progressFill = document.querySelector("#reward-progress-fill");
const total = document.querySelector("#reward-total");
const available = document.querySelector("#reward-available");
const appointmentList = document.querySelector("#appointment-list");
const emptyState = document.querySelector("#appointments-empty");

const statusLabels = {
    pending: "Aguardando atendimento",
    completed: "Concluído",
    cancelled: "Cancelado"
};

function formatDate(value) {
    return new Intl.DateTimeFormat("pt-BR", {
        dateStyle: "long",
        timeZone: "UTC"
    }).format(new Date(`${value}T00:00:00.000Z`));
}

function appointmentStatusLabel(appointment) {
    if (appointment.request_type === "whatsapp" && appointment.status === "pending") {
        return "Aguardando combinar horário";
    }
    return appointment.is_reward_visit
        ? "Concluído com cortesia"
        : statusLabels[appointment.status];
}

function createAppointmentItem(appointment) {
    const item = document.createElement("li");
    item.className = "appointment-entry";

    const details = document.createElement("div");
    details.className = "appointment-entry-details";
    const model = document.createElement("strong");
    model.textContent = appointment.request_type === "whatsapp"
        ? "Solicitação de agendamento pelo WhatsApp"
        : appointmentModelLabels[appointment.model] || "Serviço";
    const schedule = document.createElement("span");
    schedule.textContent = appointment.request_type === "whatsapp"
        ? "Dia e horário a combinar"
        : `${formatDate(appointment.appointment_date)} às ${appointment.appointment_time.slice(0, 5)}`;
    details.append(model, schedule);

    const status = document.createElement("span");
    status.className = `appointment-status status-${appointment.status}`;
    status.textContent = appointmentStatusLabel(appointment);

    item.append(details, status);
    return item;
}

function render(data) {
    const { points, completedCount, rewardsAvailable } = data.loyalty;
    count.textContent = `${points}/10`;
    total.textContent = `${completedCount} pontos acumulados`;
    progress.setAttribute("aria-valuenow", String(points));
    progressFill.style.width = `${points * 10}%`;
    available.hidden = rewardsAvailable === 0;
    available.querySelector("strong").textContent = rewardsAvailable === 1
        ? "Você tem uma cortesia disponível!"
        : `Você tem ${rewardsAvailable} cortesias disponíveis!`;

    stamps.replaceChildren(...Array.from({ length: 10 }, (_, index) => {
        const stamp = document.createElement("span");
        stamp.className = index < points ? "reward-stamp is-earned" : "reward-stamp";
        stamp.textContent = String(index + 1);
        return stamp;
    }));

    appointmentList.replaceChildren(...data.appointments.map(createAppointmentItem));
    emptyState.hidden = data.appointments.length > 0;
    feedback.textContent = "";
}

async function loadRewards() {
    try {
        const response = await fetch("/api/appointments", {
            credentials: "same-origin",
            cache: "no-store"
        });
        const result = await response.json();
        if (!response.ok) {
            throw new Error(
                result.error || "Não foi possível carregar suas recompensas. Atualize a página e tente novamente."
            );
        }
        render(result);
    } catch (error) {
        feedback.textContent = error instanceof Error
            ? error.message
            : "Não foi possível carregar suas recompensas. Tente novamente.";
    }
}

loadRewards();
window.addEventListener("focus", loadRewards);
document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
        loadRewards();
    }
});

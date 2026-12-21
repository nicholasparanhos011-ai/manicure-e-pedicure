import { appointmentModelLabels } from "./appointment-rules.js";

const feedback = document.querySelector("#admin-feedback");
const appointmentList = document.querySelector("#admin-appointment-list");
const appointmentEmpty = document.querySelector("#admin-appointments-empty");
const customerList = document.querySelector("#customer-list");
const customerEmpty = document.querySelector("#admin-customers-empty");
const reviewList = document.querySelector("#admin-review-list");
const reviewEmpty = document.querySelector("#admin-reviews-empty");
const refreshButton = document.querySelector("#refresh-admin");

function parseDate(value, dateOnly = false) {
    if (value instanceof Date) {
        return Number.isNaN(value.getTime()) ? null : value;
    }
    if (typeof value !== "string" || !value.trim()) {
        return null;
    }

    const normalizedValue = dateOnly && /^\d{4}-\d{2}-\d{2}$/.test(value)
        ? `${value}T00:00:00.000Z`
        : value;
    const date = new Date(normalizedValue);
    return Number.isNaN(date.getTime()) ? null : date;
}

function formatDate(value) {
    const date = parseDate(value, true);
    if (!date) {
        return "Data não informada";
    }

    return new Intl.DateTimeFormat("pt-BR", {
        dateStyle: "medium",
        timeZone: "UTC"
    }).format(date);
}

function formatCreatedAt(value) {
    const date = parseDate(value);
    if (!date) {
        return "Data de cadastro indisponível";
    }

    return new Intl.DateTimeFormat("pt-BR", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "America/Sao_Paulo"
    }).format(date);
}

function statusLabel(appointment) {
    if (appointment.request_type === "whatsapp" && appointment.status === "pending") {
        return "Aguardando combinar horário";
    }
    if (appointment.is_reward_visit) {
        return "Concluído com cortesia";
    }
    if (appointment.status === "completed") {
        return "Concluído";
    }
    if (appointment.status === "cancelled") {
        return "Cancelado";
    }
    return "Aguardando atendimento";
}

function makeAction(label, action, appointmentId, disabled = false) {
    const button = document.createElement("button");
    button.className = action === "cancel" ? "secondary-button" : "contact-button";
    button.type = "button";
    button.dataset.action = action;
    button.dataset.appointmentId = appointmentId;
    button.disabled = disabled;
    button.textContent = label;
    return button;
}

function makeCustomerPointAction(customerId) {
    const button = document.createElement("button");
    button.className = "contact-button";
    button.type = "button";
    button.dataset.action = "add-point";
    button.dataset.customerId = customerId;
    button.textContent = "Dar 1 ponto manual";
    return button;
}

function createAppointmentItem(appointment, rewardsByCustomer) {
    const item = document.createElement("li");
    item.className = "appointment-entry admin-appointment-entry";

    const details = document.createElement("div");
    details.className = "appointment-entry-details";
    const customer = document.createElement("strong");
    customer.textContent = appointment.username;
    const model = document.createElement("span");
    model.textContent = appointment.request_type === "whatsapp"
        ? "Solicitação de agendamento pelo WhatsApp"
        : appointmentModelLabels[appointment.model] || "Serviço";
    const schedule = document.createElement("span");
    schedule.textContent = appointment.request_type === "whatsapp"
        ? "Dia e horário a combinar"
        : `${formatDate(appointment.appointment_date)} às ${appointment.appointment_time.slice(0, 5)}`;
    details.append(customer, model, schedule);

    const status = document.createElement("span");
    status.className = `appointment-status status-${appointment.status}`;
    status.textContent = statusLabel(appointment);

    const entry = document.createElement("div");
    entry.className = "admin-appointment-content";
    entry.append(details, status);
    item.append(entry);

    if (appointment.status === "pending") {
        const actions = document.createElement("div");
        actions.className = "admin-actions";
        actions.append(makeAction("Concluído — dar ponto", "complete", appointment.id));
        const hasReward = Number(rewardsByCustomer.get(String(appointment.user_id)) || 0) > 0;
        if (appointment.model === "mao-e-pe" && hasReward) {
            actions.append(makeAction("Concluído — usar cortesia", "complete-reward", appointment.id));
        }
        actions.append(makeAction("Cancelar", "cancel", appointment.id));
        item.append(actions);
    }

    return item;
}

function createCustomerItem(customer, appointments) {
    const item = document.createElement("li");
    item.className = "customer-entry";
    const identity = document.createElement("strong");
    identity.textContent = customer.username;
    const createdAt = document.createElement("span");
    createdAt.textContent = `Conta criada em ${formatCreatedAt(customer.created_at)}`;
    const points = document.createElement("span");
    const earned = Number(customer.completed_count);
    points.textContent = `${earned % 10}/10 pontos • ${earned} pontos acumulados`;
    const rewards = document.createElement("span");
    const available = Number(customer.rewards_available);
    rewards.textContent = available === 1
        ? "1 cortesia disponível"
        : `${available} cortesias disponíveis`;
    item.append(identity, createdAt, points, rewards);

    const manualActions = document.createElement("div");
    manualActions.className = "admin-actions";
    manualActions.append(makeCustomerPointAction(customer.id));
    item.append(manualActions);

    const pendingAppointments = appointments.filter((appointment) =>
        String(appointment.user_id) === String(customer.id) && appointment.status === "pending"
    );
    for (const appointment of pendingAppointments) {
        const booking = document.createElement("div");
        booking.className = "admin-customer-booking";
        const details = document.createElement("span");
        details.textContent = appointment.request_type === "whatsapp"
            ? "Solicitação de agendamento pelo WhatsApp • Dia e horário a combinar"
            : `Pedido pelo WhatsApp: ${formatDate(appointment.appointment_date)} às ${appointment.appointment_time.slice(0, 5)} • ${appointmentModelLabels[appointment.model] || "Serviço"}`;
        const actions = document.createElement("div");
        actions.className = "admin-actions";
        actions.append(makeAction("Confirmar atendimento e dar ponto", "complete", appointment.id));
        booking.append(details, actions);
        item.append(booking);
    }

    return item;
}

function createReviewItem(review) {
    const item = document.createElement("li");
    item.className = "review-entry";

    const heading = document.createElement("div");
    heading.className = "review-entry-heading";
    const identity = document.createElement("strong");
    identity.textContent = review.username;
    const rating = Number(review.rating);
    const stars = document.createElement("span");
    stars.className = "review-stars";
    stars.setAttribute("aria-label", `Nota ${rating} de 5 estrelas`);
    stars.textContent = `${"★".repeat(rating)}${"☆".repeat(5 - rating)}`;
    heading.append(identity, stars);

    const updatedAt = document.createElement("span");
    updatedAt.className = "review-updated-at";
    updatedAt.textContent = `Atualizada em ${formatCreatedAt(review.updated_at)}`;
    const comment = document.createElement("p");
    comment.className = "review-comment-text";
    comment.textContent = review.comment;
    item.append(heading, updatedAt, comment);
    return item;
}

function render(data) {
    const rewardsByCustomer = new Map(
        data.customers.map((customer) => [String(customer.id), Number(customer.rewards_available)])
    );
    appointmentList.replaceChildren(
        ...data.appointments.map((appointment) => createAppointmentItem(appointment, rewardsByCustomer))
    );
    customerList.replaceChildren(
        ...data.customers.map((customer) => createCustomerItem(customer, data.appointments))
    );
    reviewList.replaceChildren(...data.reviews.map(createReviewItem));
    appointmentEmpty.hidden = data.appointments.length > 0;
    customerEmpty.hidden = data.customers.length > 0;
    reviewEmpty.hidden = data.reviews.length > 0;
    feedback.textContent = "";
}

async function loadAdmin() {
    refreshButton.disabled = true;
    try {
        const response = await fetch("/api/admin/appointments", {
            credentials: "same-origin",
            cache: "no-store"
        });
        const result = await response.json();
        if (!response.ok) {
            throw new Error(result.error || "Não foi possível carregar a administração.");
        }
        render(result);
        return true;
    } catch (error) {
        feedback.textContent = error instanceof Error
            ? error.message
            : "Não foi possível carregar a administração.";
        return false;
    } finally {
        refreshButton.disabled = false;
    }
}

async function handleAppointmentAction(event) {
    const button = event.target.closest("button[data-action]");
    if (!button || button.disabled) {
        return;
    }

    const action = button.dataset.action;
    const appointmentId = button.dataset.appointmentId;
    const manualPoint = action === "add-point";
    const status = action === "cancel" ? "cancelled" : "completed";
    const useReward = action === "complete-reward";
    if (action === "cancel" && !window.confirm("Cancelar este agendamento?")) {
        return;
    }

    button.disabled = true;
    feedback.textContent = "Salvando...";
    try {
        const response = await fetch(
            manualPoint
                ? `/api/admin/customers/${encodeURIComponent(button.dataset.customerId)}/points`
                : `/api/admin/appointments/${encodeURIComponent(appointmentId)}`,
            {
                method: manualPoint ? "POST" : "PATCH",
                headers: { "Content-Type": "application/json" },
                credentials: "same-origin",
                body: JSON.stringify(manualPoint ? {} : { status, useReward })
            }
        );
        const result = await response.json();
        if (!response.ok) {
            throw new Error(result.error || "Não foi possível atualizar o agendamento.");
        }
        const successMessage = result.rewardEarned
            ? manualPoint
                ? "Ponto registrado. A cliente ganhou uma cortesia de mão e pé!"
                : "Atendimento concluído. A cliente ganhou uma cortesia de mão e pé!"
            : manualPoint
                ? "Um ponto foi adicionado à conta."
                : useReward
                    ? "Atendimento concluído e cortesia resgatada."
                    : status === "cancelled"
                        ? "Agendamento cancelado."
                        : "Atendimento concluído; um ponto foi registrado.";
        const refreshed = await loadAdmin();
        feedback.textContent = refreshed
            ? successMessage
            : `${successMessage} Não foi possível atualizar a lista; tente atualizá-la novamente.`;
    } catch (error) {
        feedback.textContent = error instanceof Error
            ? error.message
            : "Não foi possível atualizar o agendamento.";
        button.disabled = false;
    }
}

appointmentList.addEventListener("click", handleAppointmentAction);
customerList.addEventListener("click", handleAppointmentAction);
refreshButton.addEventListener("click", loadAdmin);
loadAdmin();

export const appointmentModelLabels = Object.freeze({
    "pedicure-vermelho": "Pedicure — esmalte vermelho",
    "pedicure-roxo": "Pedicure — esmalte roxo",
    "pedicure-rosa": "Pedicure — esmalte rosa",
    "pedicure-branco-intenso": "Pedicure — esmalte branco",
    "manicure-roxo": "Manicure — esmalte roxo",
    "manicure-azul-claro": "Manicure — esmalte azul claro",
    "manicure-rosa": "Manicure — esmalte rosa",
    "manicure-branco": "Manicure — esmalte branco",
    "pedicure-azul-claro": "Pedicure — esmalte azul claro",
    "pedicure-branco": "Pedicure — esmalte branco suave",
    "manicure-azul-turquesa": "Manicure — esmalte azul turquesa",
    "manicure-rosa-claro": "Manicure — esmalte rosa claro",
    "cuticula-pes-maos": "Tirar cutícula dos pés e das mãos",
    "mao-e-pe": "Mão e pé",
    outro: "Outro modelo ou serviço"
});

export function getAppointmentValidationError(appointment, today = new Date()) {
    if (!appointment || typeof appointment !== "object") {
        return "Informe o serviço, o dia e o horário.";
    }

    if (!Object.hasOwn(appointmentModelLabels, appointment.model)) {
        return "Escolha um modelo ou serviço válido.";
    }

    if (typeof appointment.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(appointment.date)) {
        return "Escolha uma data válida.";
    }

    const date = new Date(`${appointment.date}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== appointment.date) {
        return "Escolha uma data válida.";
    }

    const todayParts = typeof today === "string"
        ? null
        : new Intl.DateTimeFormat("en", {
            timeZone: "America/Sao_Paulo",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            hourCycle: "h23"
        }).formatToParts(today);
    const todayDate = typeof today === "string"
        ? today
        : [
            todayParts.find((part) => part.type === "year").value,
            todayParts.find((part) => part.type === "month").value,
            todayParts.find((part) => part.type === "day").value
        ].join("-");
    if (appointment.date < todayDate) {
        return "Escolha uma data futura.";
    }
    if (date.getUTCDay() === 0) {
        return "Os atendimentos são de segunda a sábado. Escolha outro dia.";
    }

    if (
        typeof appointment.time !== "string"
        || !/^(?:09|1\d|17):[0-5]\d$|^18:00$/.test(appointment.time)
    ) {
        return "Escolha um horário entre 9h e 18h.";
    }
    if (appointment.date === todayDate && todayParts) {
        const currentTime = [
            todayParts.find((part) => part.type === "hour").value,
            todayParts.find((part) => part.type === "minute").value
        ].join(":");
        if (appointment.time < currentTime) {
            return "Escolha um horário que ainda não passou.";
        }
    }

    return "";
}

const feedback = document.querySelector("#auth-feedback");
const modeButtons = Array.from(document.querySelectorAll("[data-auth-mode]"));
const authForms = Array.from(document.querySelectorAll("[data-auth-form]"));

function showMode(mode) {
    feedback.textContent = "";
    modeButtons.forEach((button) => {
        button.setAttribute("aria-pressed", String(button.dataset.authMode === mode));
    });
    authForms.forEach((form) => {
        form.hidden = form.dataset.authForm !== mode;
    });
}

function getSafeReturnPath() {
    const requestedPath = new URLSearchParams(window.location.search).get("next");
    if (!requestedPath) {
        return "/";
    }

    try {
        const target = new URL(requestedPath, window.location.origin);
        const allowedPaths = ["/", "/index.html", "/agendamento.html", "/recompensas.html", "/admin.html"];
        if (target.origin !== window.location.origin || !allowedPaths.includes(target.pathname)) {
            return "/";
        }
        return `${target.pathname}${target.search}${target.hash}`;
    } catch {
        return "/";
    }
}

async function checkExistingSession() {
    try {
        const response = await fetch("/api/auth/me", { credentials: "same-origin" });
        if (response.ok) {
            window.location.replace(getSafeReturnPath());
        } else if (response.status !== 401) {
            feedback.textContent = "Não foi possível verificar a sessão. Atualize a página e tente novamente.";
        }
    } catch {
        feedback.textContent = "Não foi possível conectar ao servidor. Tente novamente mais tarde.";
    }
}

modeButtons.forEach((button) => {
    button.addEventListener("click", () => showMode(button.dataset.authMode));
});

authForms.forEach((form) => {
    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        feedback.textContent = "";

        const formData = new FormData(form);
        const username = formData.get("username");
        const password = formData.get("password");
        const mode = form.dataset.authForm;
        if (mode === "register" && password !== formData.get("confirmPassword")) {
            feedback.textContent = "As senhas não conferem.";
            return;
        }

        const submitButton = form.querySelector('button[type="submit"]');
        submitButton.disabled = true;
        feedback.textContent = mode === "register" ? "Criando sua conta..." : "Verificando seus dados...";

        try {
            const response = await fetch(`/api/auth/${mode}`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                credentials: "same-origin",
                body: JSON.stringify({ username, password })
            });
            const result = await response.json();
            if (!response.ok) {
                throw new Error(result.error || "Não foi possível concluir. Tente novamente.");
            }
            window.location.replace(getSafeReturnPath());
        } catch (error) {
            feedback.textContent = error instanceof Error
                ? error.message
                : "Não foi possível conectar ao servidor. Tente novamente.";
        } finally {
            submitButton.disabled = false;
        }
    });
});

checkExistingSession();

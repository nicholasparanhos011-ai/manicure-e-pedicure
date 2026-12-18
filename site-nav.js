const adminLink = document.querySelector("[data-admin-link]");

if (adminLink) {
    fetch("/api/auth/me", { credentials: "same-origin", cache: "no-store" })
        .then(async (response) => {
            if (!response.ok) {
                if (response.status !== 401) {
                    throw new Error("Não foi possível verificar as permissões da conta.");
                }
                return null;
            }
            return response.json();
        })
        .then((user) => {
            adminLink.hidden = !user?.isAdmin;
        })
        .catch((error) => {
            console.error("Falha ao carregar o menu da conta:", error);
        });
}

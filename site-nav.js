const adminLink = document.querySelector("[data-admin-link]");
const nav = document.querySelector(".site-header nav");
const menu = nav?.querySelector("ul");

if (nav && menu) {
    const username = document.createElement("span");
    username.className = "account-username";
    username.setAttribute("aria-live", "polite");

    const menuButton = document.createElement("button");
    menuButton.className = "nav-menu-toggle";
    menuButton.type = "button";
    menuButton.textContent = "⋮";
    menuButton.setAttribute("aria-label", "Abrir menu");
    menuButton.setAttribute("aria-expanded", "false");

    menu.id = "account-menu";
    menuButton.setAttribute("aria-controls", menu.id);
    nav.insertBefore(username, menu);
    nav.insertBefore(menuButton, menu);

    const setMenuOpen = (open) => {
        nav.classList.toggle("menu-open", open);
        menuButton.setAttribute("aria-expanded", String(open));
        menuButton.setAttribute("aria-label", open ? "Fechar menu" : "Abrir menu");
    };

    menuButton.addEventListener("click", () => {
        setMenuOpen(!nav.classList.contains("menu-open"));
    });
    menu.addEventListener("click", (event) => {
        if (event.target.closest("a, button")) {
            setMenuOpen(false);
        }
    });
    document.addEventListener("click", (event) => {
        if (!nav.contains(event.target)) {
            setMenuOpen(false);
        }
    });
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
            setMenuOpen(false);
            menuButton.focus();
        }
    });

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
            username.textContent = user?.username || "";
            if (adminLink) {
                adminLink.hidden = !user?.isAdmin;
            }
        })
        .catch((error) => {
            console.error("Falha ao carregar o menu da conta:", error);
        });
}

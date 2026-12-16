const slides = [
    { src: "WhatsApp Image 2026-12-14 at 08.49.29.jpeg", alt: "Pedicure com esmalte vermelho" },
    { src: "WhatsApp Image 2026-12-14 at 08.49.15.jpeg", alt: "Pedicure com esmalte roxo" },
    { src: "WhatsApp Image 2026-12-14 at 08.48.57.jpeg", alt: "Pedicure com esmalte rosa" },
    { src: "WhatsApp Image 2026-12-14 at 08.48.43.jpeg", alt: "Pedicure com esmalte branco" },
    { src: "WhatsApp Image 2026-12-14 at 08.48.29.jpeg", alt: "Manicure com esmalte roxo" },
    { src: "WhatsApp Image 2026-12-14 at 08.48.16.jpeg", alt: "Manicure com esmalte azul claro" },
    { src: "WhatsApp Image 2026-12-14 at 08.48.03.jpeg", alt: "Manicure com esmalte rosa" },
    { src: "WhatsApp Image 2026-12-14 at 08.47.51.jpeg", alt: "Manicure com esmalte branco" },
    { src: "WhatsApp Image 2026-12-14 at 08.32.22.jpeg", alt: "Pedicure com esmalte azul claro" },
    { src: "WhatsApp Image 2026-12-13 at 21.04.26.jpeg", alt: "Pedicure com esmalte branco" },
    { src: "WhatsApp Image 2026-12-13 at 21.04.02.jpeg", alt: "Manicure com esmalte azul turquesa" },
    { src: "WhatsApp Image 2026-12-13 at 21.03.57.jpeg", alt: "Manicure com esmalte rosa claro" }
];

const image = document.querySelector(".image-frame img");
const dotsContainer = document.querySelector(".carousel-dots");
const controls = document.querySelector(".carousel-controls");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let currentSlide = 0;
let intervalId;

const dots = slides.map((slide, index) => {
    const dot = document.createElement("button");
    dot.className = "carousel-dot";
    dot.type = "button";
    dot.setAttribute("aria-label", `Mostrar imagem ${index + 1} de ${slides.length}`);
    dot.addEventListener("click", () => showSlide(index));
    dotsContainer.appendChild(dot);
    return dot;
});

function showSlide(index) {
    currentSlide = (index + slides.length) % slides.length;
    image.src = slides[currentSlide].src;
    image.alt = slides[currentSlide].alt;
    dots.forEach((dot, dotIndex) => {
        dot.setAttribute("aria-current", String(dotIndex === currentSlide));
    });
    restartTimer();
}

function stopTimer() {
    window.clearInterval(intervalId);
}

function startTimer() {
    if (!reducedMotion.matches) {
        intervalId = window.setInterval(() => {
            showSlide(currentSlide + 1);
        }, 2000);
    }
}

function restartTimer() {
    stopTimer();
    startTimer();
}

controls.querySelectorAll(".carousel-arrow").forEach((button) => {
    button.addEventListener("click", () => {
        showSlide(currentSlide + Number(button.dataset.direction));
    });
});

controls.addEventListener("mouseenter", stopTimer);
controls.addEventListener("mouseleave", startTimer);
controls.addEventListener("focusin", stopTimer);
controls.addEventListener("focusout", (event) => {
    if (!controls.contains(event.relatedTarget)) {
        startTimer();
    }
});

reducedMotion.addEventListener("change", restartTimer);
showSlide(0);

const slides = [
    { src: "unhaas.jpg", alt: "Mãos com unhas francesinhas feitas no Cantinho da Ingrid" },
    { src: "un.jpg", alt: "Modelo de unhas feito no Cantinho da Ingrid" },
    { src: "mao.jpg", alt: "Modelo de manicure" },
    { src: "maaa.webp", alt: "Modelo de unhas decoradas" },
    { src: "images.jpg", alt: "Modelo de manicure" },
    { src: "images (1).jpg", alt: "Modelo de unhas" },
    { src: "images (2).jpg", alt: "Modelo de unhas" },
    { src: "images (3).jpg", alt: "Modelo de unhas" },
    { src: "images (4).jpg", alt: "Modelo de unhas" }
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

"use strict";

// =============================================
// CALCULUS QUEST - EFFECTS
// Tema (night/day) · Lenis · GSAP + ScrollTrigger · Motion
// Semua animasi opsional: kalau CDN gagal dimuat atau pengguna memilih
// "reduce motion", game tetap jalan normal tanpa efek.
// =============================================

(() => {

    const root = document.documentElement;
    const $ = id => document.getElementById(id);

    const THEME_KEY = "calculusTheme";

    const reduceMotion =
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const hasGsap = !!window.gsap && !reduceMotion;
    const hasST = hasGsap && !!window.ScrollTrigger;
    const hasLenis = !!window.Lenis && !reduceMotion;
    const hasMotion = !!window.Motion && !reduceMotion;

    if (hasST) gsap.registerPlugin(ScrollTrigger);


    // =============================================
    // 1. THEME: NIGHT (default) / DAY (pearl)
    // =============================================

    function getTheme() {
        return root.getAttribute("data-theme") === "day" ? "day" : "night";
    }

    function updateToggleButtons(theme) {

        const toDay = theme === "night";   // tombol menawarkan mode kebalikannya

        document.querySelectorAll("[data-theme-toggle]").forEach(button => {

            button.setAttribute("aria-pressed", String(theme === "day"));
            button.setAttribute(
                "aria-label",
                toDay ? "Ganti ke mode siang" : "Ganti ke mode malam"
            );

            const icon = button.querySelector(".theme-icon");
            const text = button.querySelector(".theme-text");

            if (icon) icon.textContent = toDay ? "☀" : "☾";
            if (text) text.textContent = toDay ? "DAY MODE" : "NIGHT MODE";
        });
    }

    function setTheme(theme, save = true) {

        // transisi warna halus hanya saat pengguna menekan tombol
        if (save && !reduceMotion) {
            root.classList.add("theme-switching");
            setTimeout(() => root.classList.remove("theme-switching"), 500);
        }

        root.setAttribute("data-theme", theme);
        updateToggleButtons(theme);

        if (save) {
            try { localStorage.setItem(THEME_KEY, theme); }
            catch (error) { /* abaikan */ }
        }
    }

    document.addEventListener("click", event => {

        const button = event.target.closest("[data-theme-toggle]");

        if (!button) return;

        setTheme(getTheme() === "day" ? "night" : "day");

        const icon = button.querySelector(".theme-icon");

        if (icon && hasMotion) {
            Motion.animate(
                icon,
                { rotate: [0, 360], scale: [0.6, 1] },
                { duration: 0.6, ease: "easeOut" }
            );
        }
    });

    updateToggleButtons(getTheme());


    // =============================================
    // 2. LENIS SMOOTH SCROLL (+ sinkron ke ScrollTrigger)
    // =============================================

    let lenis = null;

    if (hasLenis) {

        lenis = new Lenis({
            duration: 1.15,
            easing: t => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
            smoothWheel: true,
            // area yang punya scroll sendiri tidak ikut di-smooth
            prevent: node =>
                !!(node.classList && node.classList.contains("table-wrap")) ||
                !!(node.closest && node.closest(".modal"))
        });

        window.__lenis = lenis;

        if (hasST) {
            lenis.on("scroll", ScrollTrigger.update);
            gsap.ticker.add(time => lenis.raf(time * 1000));
            gsap.ticker.lagSmoothing(0);
        } else {
            const raf = time => {
                lenis.raf(time);
                requestAnimationFrame(raf);
            };
            requestAnimationFrame(raf);
        }
    }


    // =============================================
    // 3. JUDUL MUNCUL PER KATA (GSAP + ScrollTrigger)
    // =============================================

    // Pecah teks jadi <span class="word"><span class="word-inner">kata</span></span>.
    // Struktur HTML di dalam judul (<br>, <span>) tetap dipertahankan.
    function splitWords(el) {

        if (el.querySelector(".word-inner")) {
            return el.querySelectorAll(".word-inner");
        }

        // pembaca layar membaca judul utuh, bukan kata per kata
        // (rumus KaTeX diganti kode TeX-nya agar tidak terbaca ganda)
        const labelClone = el.cloneNode(true);

        labelClone.querySelectorAll(".katex").forEach(math => {
            const tex = math.querySelector('annotation[encoding="application/x-tex"]');
            math.replaceWith(document.createTextNode(tex ? tex.textContent : ""));
        });

        el.setAttribute("aria-label", labelClone.textContent.trim());

        const walk = node => {

            Array.from(node.childNodes).forEach(child => {

                if (child.nodeType === Node.TEXT_NODE) {

                    const fragment = document.createDocumentFragment();

                    child.textContent.split(/(\s+)/).forEach(part => {

                        if (!part) return;

                        if (/^\s+$/.test(part)) {
                            fragment.appendChild(document.createTextNode(" "));
                            return;
                        }

                        const word = document.createElement("span");
                        const inner = document.createElement("span");

                        word.className = "word";
                        word.setAttribute("aria-hidden", "true");
                        inner.className = "word-inner";
                        inner.textContent = part;

                        word.appendChild(inner);
                        fragment.appendChild(word);
                    });

                    node.replaceChild(fragment, child);

                } else if (child.nodeType === Node.ELEMENT_NODE &&
                           child.classList.contains("katex")) {

                    // rumus matematika dianimasikan utuh, jangan dipecah per huruf
                    const word = document.createElement("span");
                    const inner = document.createElement("span");

                    word.className = "word word-math";
                    word.setAttribute("aria-hidden", "true");
                    inner.className = "word-inner";

                    node.replaceChild(word, child);
                    word.appendChild(inner);
                    inner.appendChild(child);

                } else if (child.nodeType === Node.ELEMENT_NODE &&
                           child.tagName !== "BR") {
                    walk(child);
                }
            });
        };

        walk(el);

        return el.querySelectorAll(".word-inner");
    }

    function animateTitle(el, useScroll = true) {

        if (!el || !hasGsap) return;

        const words = splitWords(el);

        if (!words.length) return;

        gsap.fromTo(
            words,
            { yPercent: 115, opacity: 0, rotate: 4, transformOrigin: "left bottom" },
            {
                yPercent: 0,
                opacity: 1,
                rotate: 0,
                duration: 0.9,
                ease: "power4.out",
                stagger: 0.07,
                overwrite: true,
                scrollTrigger: (useScroll && hasST)
                    ? { trigger: el, start: "top 90%", once: true }
                    : undefined
            }
        );
    }

    const TITLE_SELECTOR = [
        "h1",
        ".lesson-card h2",
        ".lesson-card h3",
        ".quest-panel > h2",
        ".npc-panel h2",
        ".world-card h2",
        "#question-text"
    ].join(",");

    const SOFT_SELECTOR = [
        ".eyebrow",
        ".hero p",
        ".map-heading p",
        ".quest-header p",
        ".learning-header p",
        ".quiz-heading p",
        ".hero-buttons",
        ".hero-footer",
        ".result-container p",
        ".result-score",
        ".result-stats",
        ".result-actions"
    ].join(",");

    const CARD_SELECTOR =
        ".world-card, .npc-panel, .quest-panel, .lesson-card, .quiz-card";

    function animateScreen(screenId) {

        const screen = $(screenId);

        if (!screen || !hasGsap) return;

        // buat ulang semua trigger untuk layar yang baru tampil
        if (hasST) ScrollTrigger.getAll().forEach(trigger => trigger.kill());

        screen.querySelectorAll(TITLE_SELECTOR).forEach(el => {
            // judul kuis dianimasikan terpisah (tidak lewat scroll)
            animateTitle(el, el.id !== "question-text");
        });

        // teks pendukung: muncul berurutan setelah judul
        const soft = Array.from(screen.querySelectorAll(SOFT_SELECTOR))
            .filter(el => !el.closest("[hidden]"));

        if (soft.length) {
            gsap.fromTo(
                soft,
                { y: 22, opacity: 0 },
                {
                    y: 0,
                    opacity: 1,
                    duration: 0.8,
                    ease: "power3.out",
                    stagger: 0.08,
                    delay: 0.2,
                    overwrite: true,
                    clearProps: "transform,opacity"
                }
            );
        }

        // ikon hasil: muncul dengan efek "pop"
        const resultIcon = screen.querySelector(".result-icon");

        if (resultIcon) {
            gsap.fromTo(
                resultIcon,
                { scale: 0.3, rotate: -25, opacity: 0 },
                {
                    scale: 1,
                    rotate: 0,
                    opacity: 1,
                    duration: 0.9,
                    ease: "back.out(2)",
                    overwrite: true,
                    clearProps: "transform,opacity"
                }
            );
        }

        // kartu: naik perlahan saat masuk viewport
        screen.querySelectorAll(CARD_SELECTOR).forEach((card, index) => {

            gsap.fromTo(
                card,
                { y: 40, opacity: 0 },
                {
                    y: 0,
                    opacity: 1,
                    duration: 0.8,
                    ease: "power3.out",
                    delay: (index % 3) * 0.08,
                    overwrite: true,
                    clearProps: "transform,opacity",
                    scrollTrigger: hasST
                        ? { trigger: card, start: "top 92%", once: true }
                        : undefined
                }
            );
        });

        if (screenId === "quiz-screen") animateQuestion(false);

        if (hasST) ScrollTrigger.refresh();
    }

    // Soal baru: kata-kata pertanyaan + opsi jawaban muncul bergantian
    function animateQuestion(includeTitle = true) {

        const screen = $("quiz-screen");

        if (!hasGsap || !screen || !screen.classList.contains("active")) return;

        if (includeTitle) animateTitle($("question-text"), false);

        const items = screen.querySelectorAll(
            ".answer-option, #question-visual > *"
        );

        if (!items.length) return;

        gsap.fromTo(
            items,
            { y: 18, opacity: 0 },
            {
                y: 0,
                opacity: 1,
                duration: 0.6,
                ease: "power3.out",
                stagger: 0.07,
                delay: 0.25,
                overwrite: true,
                clearProps: "transform,opacity"
            }
        );
    }

    window.addEventListener("screenchange", event => {

        const screenId = event.detail && event.detail.screenId;

        // tunggu layout layar yang baru ditampilkan selesai
        requestAnimationFrame(() => {
            animateScreen(screenId);
            bindHover();
        });
    });

    window.addEventListener("questionrender", () => {

        requestAnimationFrame(() => {
            animateQuestion(true);
            bindHover();
        });
    });

    window.addEventListener("load", () => {
        if (hasST) ScrollTrigger.refresh();
    });


    // =============================================
    // 4. HOVER & PRESS (Motion)
    // =============================================

    const SPRING = { type: "spring", stiffness: 380, damping: 22 };

    // urutan penting: aturan yang lebih spesifik diletakkan lebih dulu
    const HOVERS = [
        { sel: ".theme-toggle",         to: { scale: 1.08 },       child: ".theme-icon", childTo: { rotate: 25 } },
        { sel: ".world-card",           to: { y: -8 },            child: ".world-icon", childTo: { scale: 1.15, rotate: -6 } },
        { sel: ".quest-item.available, .quest-item.done", to: { x: 6 } },
        { sel: ".answer-option.graph-option", to: { scale: 1.03 }, press: true },
        { sel: ".answer-option",        to: { x: 6 },            press: true },
        { sel: ".primary-btn",          to: { y: -3, scale: 1.02 }, press: true },
        { sel: ".secondary-btn",        to: { y: -2, scale: 1.02 }, press: true },
        { sel: ".world-card button",    to: { scale: 1.03 },      press: true },
        { sel: ".modal-content button", to: { y: -2 },            press: true },
        { sel: ".back-btn",             to: { x: -4 } },
        { sel: ".link-btn",             to: { y: -1 } },
        { sel: ".npc-avatar",           to: { scale: 1.07, rotate: 4 } }
    ];

    const restOf = target =>
        Object.fromEntries(
            Object.keys(target).map(key => [key, key === "scale" ? 1 : 0])
        );

    const bound = new WeakSet();

    function bindHover() {

        if (!hasMotion) return;

        const { animate, hover, press } = Motion;

        if (!hover) return;

        HOVERS.forEach(cfg => {

            document.querySelectorAll(cfg.sel).forEach(el => {

                if (bound.has(el)) return;
                bound.add(el);

                hover(el, () => {

                    if (el.disabled) return;

                    const icon = cfg.child ? el.querySelector(cfg.child) : null;

                    animate(el, cfg.to, SPRING);
                    if (icon) animate(icon, cfg.childTo, SPRING);

                    return () => {
                        animate(el, restOf(cfg.to), SPRING);
                        if (icon) animate(icon, restOf(cfg.childTo), SPRING);
                    };
                });

                if (cfg.press && press) {

                    press(el, () => {

                        if (el.disabled) return;

                        animate(el, { scale: 0.96 }, { duration: 0.1 });

                        return () => animate(
                            el,
                            { scale: cfg.to.scale || 1 },
                            { duration: 0.2 }
                        );
                    });
                }
            });
        });
    }

    // Elemen yang dibuat ulang lewat innerHTML (kartu dunia, daftar quest,
    // opsi jawaban, isi materi) otomatis ikut dipasang hover-nya.
    let hoverQueued = false;

    const hoverObserver = new MutationObserver(() => {

        if (hoverQueued) return;

        hoverQueued = true;

        requestAnimationFrame(() => {
            hoverQueued = false;
            bindHover();
        });
    });

    ["world-grid", "quest-list", "answer-options", "lesson-content"].forEach(id => {
        const el = $(id);
        if (el) hoverObserver.observe(el, { childList: true });
    });

    bindHover();


    // =============================================
    // 5. MODAL: animasi masuk + kunci scroll
    // =============================================

    const MODALS = ["guide-modal", "message-modal"];

    function syncScrollLock() {

        if (!lenis) return;

        const anyOpen = MODALS.some(id => $(id).classList.contains("show"));

        if (anyOpen) lenis.stop();
        else lenis.start();
    }

    MODALS.forEach(id => {

        const modal = $(id);

        if (!modal) return;

        let wasOpen = false;

        new MutationObserver(() => {

            const open = modal.classList.contains("show");

            if (open === wasOpen) return;

            wasOpen = open;
            syncScrollLock();

            if (!open || !hasGsap) return;

            const box = modal.querySelector(".modal-content");

            gsap.fromTo(
                box,
                { y: 36, opacity: 0, scale: 0.94 },
                {
                    y: 0,
                    opacity: 1,
                    scale: 1,
                    duration: 0.5,
                    ease: "back.out(1.5)",
                    overwrite: true,
                    clearProps: "transform,opacity"
                }
            );

            animateTitle(modal.querySelector("h2"), false);

            const items = modal.querySelectorAll("li");

            if (items.length) {
                gsap.fromTo(
                    items,
                    { x: -16, opacity: 0 },
                    {
                        x: 0,
                        opacity: 1,
                        duration: 0.5,
                        ease: "power3.out",
                        stagger: 0.08,
                        delay: 0.2,
                        overwrite: true,
                        clearProps: "transform,opacity"
                    }
                );
            }

        }).observe(modal, { attributes: true, attributeFilter: ["class"] });
    });

})();
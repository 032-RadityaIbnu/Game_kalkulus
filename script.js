"use strict";

// =============================================
// CALCULUS QUEST - MAIN GAME SYSTEM
// 3 dunia: Limit Forest, Derivative Mountains, Integral Kingdom
// =============================================

const $ = id => document.getElementById(id);


// =============================================
// 1. DATA AND LOCAL STORAGE
// =============================================

const STORAGE_KEYS = {
    xp: "calculusXP",
    quests: "completedQuests"
};

function storageGet(key) {
    try { return localStorage.getItem(key); }
    catch (error) { return null; }
}

function storageSet(key, value) {
    try { localStorage.setItem(key, value); }
    catch (error) { console.warn("Progres tidak bisa disimpan:", error); }
}

function storageRemove(key) {
    try { localStorage.removeItem(key); }
    catch (error) { /* abaikan */ }
}

function readStoredArray(key) {
    try {
        const value = JSON.parse(storageGet(key) || "[]");
        return Array.isArray(value) ? value : [];
    } catch (error) {
        console.warn("Data storage tidak valid:", error);
        return [];
    }
}

const gameData = {
    xp: Math.max(0, Number(storageGet(STORAGE_KEYS.xp)) || 0),
    completedQuests: readStoredArray(STORAGE_KEYS.quests)
};

function saveProgress() {
    storageSet(STORAGE_KEYS.xp, String(gameData.xp));
    storageSet(STORAGE_KEYS.quests, JSON.stringify(gameData.completedQuests));
}


// =============================================
// 2. CONSTANTS AND HELPERS
// =============================================

const COLORS = {
    gold: "#f4c66a",
    green: "#77dba2",
    red: "#ef7777",
    blue: "#6cc3f0"
};

const LEVEL_TITLES = [
    "NOVICE", "APPRENTICE", "SCHOLAR", "ADEPT",
    "SAGE", "MASTER", "ARCHMAGE", "GRAND MATHEMATICIAN"
];

const XP_PER_LEVEL = 1000;
const PERFECT_BONUS = 50;
const MAX_STARS = 5;          // bintang (nyawa) di setiap level
const FAIL_DELAY = 1600;      // jeda (ms) sebelum layar gagal muncul otomatis

function shuffled(list) {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

const letter = index => String.fromCharCode(65 + index);

const formula = (tex, sub = "") =>
    `<div class="formula-box">$$${tex}$$${sub ? `<small>${sub}</small>` : ""}</div>`;

const tip = (label, text) =>
    `<div class="lesson-tip">💡 <strong>${label}</strong> ${text}</div>`;

const lessonLabel = text =>
    `<span class="lesson-label">${text}</span>`;


// =============================================
// 2b. MATH RENDERING (KaTeX)
// Penanda: $ ... $ = rumus satu baris, $$ ... $$ = rumus tampil (display).
// =============================================

function escapeHTML(text) {
    return String(text)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
}

function renderTex(tex, display = false) {

    // Pecahan, limit, dan integral memakai gaya display agar
    // pembilang di atas penyebut dan batas limit berada di bawah "lim".
    const needsDisplay = /\\(lim|frac|dfrac|int|sum)(?![a-zA-Z])/.test(tex);
    const source = (!display && needsDisplay) ? "\\displaystyle " + tex : tex;

    if (typeof katex === "undefined") {
        // KaTeX gagal dimuat (misalnya offline): tampilkan kode rumus apa adanya.
        return `<span class="math-fallback">${escapeHTML(tex)}</span>`;
    }

    try {
        return katex.renderToString(source, {
            displayMode: display,
            throwOnError: false,
            strict: "ignore"
        });
    } catch (error) {
        console.warn("Rumus tidak bisa dirender:", tex, error);
        return `<span class="math-fallback">${escapeHTML(tex)}</span>`;
    }
}

const MATH_PATTERN = /\$\$([\s\S]+?)\$\$|\$([^$]+?)\$/g;

// Teks biasa dengan rumus di dalamnya -> HTML aman
function richText(text) {

    let html = "";
    let last = 0;

    String(text).replace(MATH_PATTERN, (match, display, inline, offset) => {
        html += escapeHTML(text.slice(last, offset));
        html += display !== undefined
            ? renderTex(display.trim(), true)
            : renderTex(inline.trim(), false);
        last = offset + match.length;
        return match;
    });

    return html + escapeHTML(String(text).slice(last));
}

// String HTML (materi) dengan rumus di dalamnya -> HTML
function mathifyHTML(html) {
    return html.replace(MATH_PATTERN, (match, display, inline) =>
        display !== undefined
            ? renderTex(display.trim(), true)
            : renderTex(inline.trim(), false)
    );
}


// =============================================
// 3. CANVAS PLOT HELPER
// =============================================

function niceStep(range) {
    const raw = range / 6;
    const power = Math.pow(10, Math.floor(Math.log10(raw)));
    const n = raw / power;
    return (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * power;
}

function drawPlot(canvas, cfg) {

    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    const W = canvas.width;
    const H = canvas.height;
    const pad = cfg.compact ? 10 : 30;
    const xmin = cfg.xmin;
    const xmax = cfg.xmax;

    let ymin = cfg.ymin;
    let ymax = cfg.ymax;

    // Skala sumbu y otomatis jika tidak ditentukan.
    if (ymin === undefined || ymax === undefined) {

        let lo = 0;
        let hi = 0;

        cfg.curves.forEach(curve => {
            for (let i = 0; i <= 120; i++) {
                const y = curve.fn(xmin + (xmax - xmin) * i / 120);
                if (Number.isFinite(y)) {
                    lo = Math.min(lo, y);
                    hi = Math.max(hi, y);
                }
            }
        });

        const margin = ((hi - lo) || 1) * 0.12;
        ymin = lo - margin;
        ymax = hi + margin;
    }

    const sx = x => pad + (x - xmin) / (xmax - xmin) * (W - 2 * pad);
    const sy = y => H - pad - (y - ymin) / (ymax - ymin) * (H - 2 * pad);

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#0b1020";
    ctx.fillRect(0, 0, W, H);

    // Grid
    const xStep = cfg.gridStep || 1;
    const yStep = cfg.yStep || niceStep(ymax - ymin);

    ctx.lineWidth = 1;
    ctx.strokeStyle = "#ffffff12";
    ctx.beginPath();

    for (let gx = Math.ceil(xmin / xStep) * xStep; gx <= xmax + 1e-9; gx += xStep) {
        ctx.moveTo(sx(gx), pad);
        ctx.lineTo(sx(gx), H - pad);
    }

    for (let gy = Math.ceil(ymin / yStep) * yStep; gy <= ymax + 1e-9; gy += yStep) {
        ctx.moveTo(pad, sy(gy));
        ctx.lineTo(W - pad, sy(gy));
    }

    ctx.stroke();

    // Sumbu
    const axisX = (xmin <= 0 && xmax >= 0) ? sx(0) : pad;
    const axisY = (ymin <= 0 && ymax >= 0) ? sy(0) : H - pad;

    ctx.strokeStyle = "#ffffff60";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pad, axisY);
    ctx.lineTo(W - pad, axisY);
    ctx.moveTo(axisX, pad);
    ctx.lineTo(axisX, H - pad);
    ctx.stroke();

    if (!cfg.compact) {
        ctx.fillStyle = "#9ba7bd";
        ctx.font = "13px 'Atkinson Hyperlegible', 'Segoe UI', sans-serif";
        ctx.fillText("x", W - pad - 10, axisY - 8);
        ctx.fillText("y", axisX + 8, pad + 10);
    }

    // Area arsiran (integral)
    if (cfg.shade) {

        const s = cfg.shade;
        const steps = 80;

        ctx.beginPath();
        ctx.moveTo(sx(s.a), sy(0));

        for (let i = 0; i <= steps; i++) {
            const x = s.a + (s.b - s.a) * i / steps;
            ctx.lineTo(sx(x), sy(s.fn(x)));
        }

        ctx.lineTo(sx(s.b), sy(0));
        ctx.closePath();
        ctx.fillStyle = s.color || "#77dba255";
        ctx.fill();
    }

    // Kurva dan garis singgung (dipotong sesuai area grafik)
    ctx.save();
    ctx.beginPath();
    ctx.rect(pad, pad, W - 2 * pad, H - 2 * pad);
    ctx.clip();

    if (cfg.tangent) {

        const t = cfg.tangent;

        ctx.beginPath();
        ctx.strokeStyle = t.color || COLORS.red;
        ctx.lineWidth = 2.5;
        ctx.moveTo(sx(xmin), sy(t.y0 + t.slope * (xmin - t.x0)));
        ctx.lineTo(sx(xmax), sy(t.y0 + t.slope * (xmax - t.x0)));
        ctx.stroke();
    }

    cfg.curves.forEach(curve => {

        ctx.beginPath();
        ctx.strokeStyle = curve.color || COLORS.gold;
        ctx.lineWidth = 3;
        ctx.setLineDash(curve.dash || []);

        let started = false;

        for (let i = 0; i <= 240; i++) {

            const x = xmin + (xmax - xmin) * i / 240;
            const y = curve.fn(x);

            if (!Number.isFinite(y)) {
                started = false;
                continue;
            }

            if (!started) {
                ctx.moveTo(sx(x), sy(y));
                started = true;
            } else {
                ctx.lineTo(sx(x), sy(y));
            }
        }

        ctx.stroke();
        ctx.setLineDash([]);
    });

    ctx.restore();

    // Titik
    (cfg.points || []).forEach(point => {

        ctx.beginPath();
        ctx.arc(sx(point.x), sy(point.y), cfg.compact ? 4 : 6, 0, Math.PI * 2);

        if (point.hollow) {
            ctx.strokeStyle = point.color || COLORS.green;
            ctx.lineWidth = 2.5;
            ctx.stroke();
        } else {
            ctx.fillStyle = point.color || COLORS.gold;
            ctx.fill();
        }
    });
}


// =============================================
// 4. WORLD AND QUEST DATA
// =============================================

const WORLD_ORDER = ["limit", "derivative", "integral"];

const WORLDS = {

    // -----------------------------------------
    // WORLD 01 - LIMIT FOREST
    // -----------------------------------------
    limit: {
        number: "WORLD #1",
        title: "LIMIT FOREST",
        icon: "🌲",
        theme: "forest",
        description: "Discover the mystery of approaching values.",
        npc: "Eldric the Wise",
        avatar: "🧙",
        role: "FOREST GUARDIAN",
        trial: "FOREST TRIAL",
        challenge: "LIMIT CHALLENGE",
        dialogue:
            '"Welcome, adventurer! Our forest has lost its mathematical balance. Master the power of limits to restore it."',
        victory:
            "The forest breathes again! You have mastered limits. Go on, the Derivative Mountains are waiting for you.",

        quests: [

            {
                id: "first-discovery",
                title: "The First Discovery",
                eyebrow: "LIMIT FOREST / MAIN QUEST 01",
                subtitle: "Learn the fundamentals of mathematical limits.",
                desc: "Learn the basic concept of limits.",
                icon: "🔍",
                startLabel: "I'M READY FOR THE CHALLENGE →",

                lesson: () => String.raw`
                    ${lessonLabel("📖 LEARNING MATERIAL")}

                    <h2>What is a Limit?</h2>

                    <p>
                        Dalam kalkulus, limit merupakan nilai yang
                        didekati oleh suatu fungsi ketika variabel
                        mendekati nilai tertentu.
                    </p>

                    <div class="formula-box">$$\lim_{x\to a} f(x) = L$$<small>x mendekati a</small></div>

                    <h3>Understanding the Concept</h3>

                    <p>
                        Bayangkan kamu berjalan menuju sebuah pohon.
                        Semakin dekat kamu dengan pohon tersebut,
                        semakin kecil jarakmu.
                    </p>

                    <h3>Sifat-Sifat Limit</h3>

                    <p>
                        Jika $\lim_{x\to a}f(x)=L$ dan $\lim_{x\to a}g(x)=M$, maka:<br>
                        • $\lim_{x\to a}\bigl[f(x)+g(x)\bigr]=L+M$<br>
                        • $\lim_{x\to a}\bigl[c\cdot f(x)\bigr]=c\cdot L$<br>
                        • $\lim_{x\to a}\bigl[f(x)\cdot g(x)\bigr]=L\cdot M$<br>
                        • $\lim_{x\to a}\dfrac{f(x)}{g(x)}=\dfrac{L}{M}$, asalkan $M\neq 0$
                    </p>

                    <div class="example-box">
                        ${lessonLabel("WORKED EXAMPLE")}
                        <h3>Find the value of:</h3>
                        <div class="formula-box">$$\lim_{x\to 2}\,(x+3)$$</div>
                        <p><b>Step 1:</b> Substitusikan $x=2$.</p>
                        <p><b>Step 2:</b> Hitung $2+3$.</p>
                        <h3 class="answer-text">Answer = 5</h3>
                    </div>

                    <div class="example-box">
                        ${lessonLabel("WORKED EXAMPLE")}
                        <h3>Find the value of:</h3>
                        <div class="formula-box">$$\lim_{x\to 3}\frac{x+5}{x-1}$$</div>
                        <p><b>Step 1:</b> Cek penyebut: $3-1=2\neq 0$, jadi substitusi langsung boleh dipakai.</p>
                        <p><b>Step 2:</b> $\dfrac{3+5}{3-1}=\dfrac{8}{2}$.</p>
                        <h3 class="answer-text">Answer = 4</h3>
                    </div>

                    <div class="lesson-tip"> <strong>Ingat:</strong> Jika fungsi kontinu pada titik tersebut (dan penyebut tidak nol), kita dapat menghitung limit dengan substitusi langsung.</div>
                `,

                questions: [
                    {
                        question: "Tentukan nilai $\\lim_{x\\to 2} x + 3$.",
                        options: ["$3$", "$5$", "$6$", "$7$"],
                        answer: 1,
                        explanation: "Substitusi langsung: $2+3=5$."
                    },
                    {
                        question: "Berapakah nilai $\\lim_{x\\to 3} 2 x + 4$.",
                        options: ["$6$", "$8$", "$10$", "$12$"],
                        answer: 2,
                        explanation: "Substitusi $x=3$: $2(3)+4=10$."
                    },
                    {
                        question: "Tentukan nilai $\\lim_{x\\to 4} x^{2}$.",
                        options: ["$8$", "$12$", "$16$", "$20$"],
                        answer: 2,
                        explanation: "Substitusi $x=4$: $4^{2}=16$."
                    },
                    {
                        question: "Hitung $\\lim_{x\\to -2} x^{2} + 3 x$.",
                        options: ["$-2$", "$2$", "$10$", "$-10$"],
                        answer: 0,
                        explanation: "Substitusi $x=-2$: $(-2)^{2}+3(-2)=4-6=-2$."
                    },
                    {
                        question: "Hitung $\\lim_{x\\to 2} 3 x^{2} - 2 x + 5$.",
                        options: ["$7$", "$13$", "$8$", "$21$"],
                        answer: 1,
                        explanation: "Substitusi $x=2$: $3(4)-2(2)+5=12-4+5=13$."
                    },
                    {
                        question: "Hitung $\\lim_{x\\to 3} \\frac{x + 5}{x - 1}$.",
                        options: ["$2$", "$6$", "$8$", "$4$"],
                        answer: 3,
                        explanation: "Penyebut tidak nol di $x=3$, jadi substitusi langsung: $\\frac{3+5}{3-1}=\\frac{8}{2}=4$."
                    },
                    {
                        question: "Hitung $\\lim_{x\\to 2} \\frac{x^{2} + 5}{x + 1}$.",
                        options: ["$3$", "$4$", "$6$", "$9$"],
                        answer: 0,
                        explanation: "Substitusi $x=2$: $\\frac{4+5}{2+1}=\\frac{9}{3}=3$."
                    },
                    {
                        question: "Hitung $\\lim_{x\\to 5} \\sqrt{x + 4}$.",
                        options: ["$2$", "$4$", "$3$", "$9$"],
                        answer: 2,
                        explanation: "Substitusi $x=5$: $\\sqrt{5+4}=\\sqrt{9}=3$."
                    },
                    {
                        question: "Hitung $\\lim_{x\\to -1} \\frac{x^{3} - 2 x}{x + 3}$.",
                        options: ["$- \\frac{1}{2}$", "$\\frac{1}{2}$", "$\\frac{3}{2}$", "$2$"],
                        answer: 1,
                        explanation: "Substitusi $x=-1$: pembilang $(-1)^{3}-2(-1)=1$, penyebut $-1+3=2$, hasilnya $\\frac{1}{2}$."
                    },
                    {
                        question: "Hitung $\\lim_{x\\to 1} \\frac{x^{2} + \\sqrt{x + 8}}{x + 1}$.",
                        options: ["$1$", "$3$", "$4$", "$2$"],
                        answer: 3,
                        explanation: "Substitusi $x=1$: $\\frac{\\sqrt{9}+1}{2}=\\frac{3+1}{2}=2$."
                    }
                ]
            },

            {
                id: "approaching-point",
                title: "Approaching the Point",
                eyebrow: "LIMIT FOREST / MAIN QUEST 02",
                subtitle: "Understand how a function approaches a value from both sides.",
                desc: "Explore limits through tables and graphs.",
                icon: "🔍",
                startLabel: "I UNDERSTAND — START CHALLENGE →",

                lesson: () => String.raw`
                    ${lessonLabel("📖 INTERACTIVE LEARNING")}

                    <h2>Approaching a Point from Both Sides</h2>

                    <p>
                        Limit dapat diamati dari dua arah:
                        ketika $x$ mendekati $a$ dari kiri ($x\to a^{-}$) dan dari kanan ($x\to a^{+}$).
                        Limit dua sisi ada jika kedua pendekatan
                        menghasilkan nilai yang sama.
                    </p>

                    <div class="formula-box">$$\lim_{x\to a^{-}} f(x)=\lim_{x\to a^{+}} f(x)=L\;\Longrightarrow\;\lim_{x\to a} f(x)=L$$</div>

                    <h3>Example: $f(x)=x^{2}$, when $x$ approaches 2</h3>

                    <div class="table-wrap">
                        <table class="value-table">
                            <thead>
                                <tr>
                                    <th>x dari kiri</th>
                                    <th>$f(x)=x^{2}$</th>
                                    <th>x dari kanan</th>
                                    <th>$f(x)=x^{2}$</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr><td>1.9</td><td>3.61</td><td>2.1</td><td>4.41</td></tr>
                                <tr><td>1.99</td><td>3.9601</td><td>2.01</td><td>4.0401</td></tr>
                                <tr><td>1.999</td><td>3.996001</td><td>2.001</td><td>4.004001</td></tr>
                            </tbody>
                        </table>
                    </div>

                    <p>
                        Nilai dari kiri dan kanan sama-sama
                        semakin dekat ke 4. Jadi, limitnya adalah 4.
                        Nilai fungsi di titik itu sendiri ($f(a)$) tidak
                        memengaruhi limit.
                    </p>

                    <div class="interactive-example">

                        <h3>Try it yourself</h3>

                        <p>Geser nilai x dan lihat titik pada grafik $f(x)=x^{2}$ mendekati titik hijau $(2,4)$.</p>

                        <canvas id="lesson-canvas" class="plot-canvas" width="560" height="300"></canvas>

                        <label for="approach-slider">
                            Nilai x: <strong id="approach-x-value">2.50</strong>
                        </label>

                        <input id="approach-slider" type="range"
                            min="1" max="3" step="0.01" value="2.5"
                            oninput="updateApproachDemo(this.value)">

                        <p>f(x) = x² = <strong id="approach-y-value">6.2500</strong></p>

                        <p class="hint-text">
                            Amati bagaimana f(x) mendekati 4
                            ketika x semakin dekat ke 2.
                        </p>

                    </div>

                    <h3>Bentuk 0/0: Faktorkan dulu</h3>

                    <p>
                        Jika substitusi langsung menghasilkan $\dfrac{0}{0}$, fungsi belum
                        tentu tidak punya limit. Faktorkan, coret faktor yang sama, lalu substitusi lagi.
                    </p>

                    <div class="example-box">
                        ${lessonLabel("WORKED EXAMPLE")}
                        <div class="formula-box">$$\lim_{x\to 2}\frac{x^{2}-4}{x-2}$$</div>
                        <p><b>Step 1:</b> Faktorkan $x^{2}-4=(x-2)(x+2)$.</p>
                        <p><b>Step 2:</b> Coret $(x-2)$, tersisa $x+2$.</p>
                        <p><b>Step 3:</b> Substitusi $x=2$: $2+2=4$.</p>
                        <h3 class="answer-text">Answer = 4</h3>
                    </div>

                    <div class="lesson-tip"><strong>Ingat:</strong> Limit kiri harus sama dengan limit kanan agar limit dua sisi ada. Untuk fungsi bercabang, hitung kedua sisi secara terpisah.</div>
                `,

                onRender: () => updateApproachDemo(2.5),

                questions: [
                    {
                        question: "Untuk $f(x)=x+2$, berapa nilai yang didekati $f(x)$ saat $x\\to 3^{-}$ (mendekati 3 dari kiri)?",
                        options: ["$3$", "$4$", "$5$", "$6$"],
                        answer: 2,
                        explanation: "Saat $x$ mendekati 3, $x+2$ mendekati $3+2=5$."
                    },
                    {
                        question: "Jika nilai $f(x)$ dari kiri dan dari kanan sama-sama mendekati 7 saat $x\\to a$, berapakah $\\lim_{x\\to a}f(x)$?",
                        options: ["$0$", "$7$", "Tidak ada", "$14$"],
                        answer: 1,
                        explanation: "Limit dua sisi ada jika limit kiri dan kanan sama. Nilainya 7."
                    },
                    {
                        question: "Dari tabel diperoleh $f(1.9)=3.9$, $f(1.99)=3.99$, $f(2.01)=4.01$, dan $f(2.1)=4.1$. Berapakah $\\lim_{x\\to 2}f(x)$ ?",
                        options: ["$\\frac{39}{10}$", "$4$", "$\\frac{41}{10}$", "Tidak ada"],
                        answer: 1,
                        explanation: "Dari kiri nilai $f(x)$ mendekati 4 dan dari kanan juga mendekati 4, sehingga limitnya 4."
                    },
                    {
                        question: "Jika $\\lim_{x\\to a^{-}}f(x)=3$ dan $\\lim_{x\\to a^{+}}f(x)=5$, maka $\\lim_{x\\to a}f(x)$ adalah ...",
                        options: ["$3$", "$4$", "$5$", "Tidak ada"],
                        answer: 3,
                        explanation: "Limit kiri dan kanan berbeda, sehingga limit dua sisi tidak ada."
                    },
                    {
                        question: "Diberikan $f(x)=2x+1$ untuk $x<3$, $f(3)=10$, dan $f(x)=x+4$ untuk $x>3$. Tentukan $\\lim_{x\\to 3}f(x)$.",
                        options: ["$7$", "$10$", "$3$", "Tidak ada"],
                        answer: 0,
                        explanation: "Dari kiri: $2(3)+1=7$. Dari kanan: $3+4=7$. Keduanya sama, jadi limitnya 7, tidak peduli nilai $f(3)=10$."
                    },
                    {
                        question: "Hitung $\\lim_{x\\to 3} \\frac{x^{2} - 9}{x - 3}$.",
                        options: ["$0$", "$3$", "$6$", "Tidak ada"],
                        answer: 2,
                        explanation: "Substitusi menghasilkan $\\frac{0}{0}$. Faktorkan $x^{2}-9=(x-3)(x+3)$, sederhanakan menjadi $x+3$, lalu $3+3=6$."
                    },
                    {
                        question: "Hitung $\\lim_{x\\to 2} \\frac{x^{2} + x - 6}{x - 2}$.",
                        options: ["$0$", "$2$", "$5$", "Tidak ada"],
                        answer: 2,
                        explanation: "Faktorkan $x^{2}+x-6=(x+3)(x-2)$. Setelah disederhanakan menjadi $x+3$, limitnya $2+3=5$."
                    },
                    {
                        question: "Hitung $\\lim_{x\\to 2} \\frac{x^{2} - 5 x + 6}{x - 2}$.",
                        options: ["$-1$", "$1$", "$6$", "Tidak ada"],
                        answer: 0,
                        explanation: "Faktorkan $x^{2}-5x+6=(x-2)(x-3)$. Setelah disederhanakan menjadi $x-3$, limitnya $2-3=-1$."
                    },
                    {
                        question: "Diberikan $f(x)=x^{2}$ untuk $x<1$ dan $f(x)=2x+1$ untuk $x\\ge 1$. Hitung $\\lim_{x\\to 1^{-}}f(x)+\\lim_{x\\to 1^{+}}f(x)$.",
                        options: ["$1$", "$3$", "$4$", "Tidak ada"],
                        answer: 2,
                        explanation: "Dari kiri: $1^{2}=1$. Dari kanan: $2(1)+1=3$. Jumlahnya $1+3=4$ (kedua limit satu sisi ada, walaupun limit dua sisinya tidak ada)."
                    },
                    {
                        question: "Hitung $\\lim_{x\\to -2} \\frac{x^{2} + x - 2}{x^{2} - 4}$.",
                        options: ["$0$", "$\\frac{3}{4}$", "$\\frac{4}{3}$", "Tidak ada"],
                        answer: 1,
                        explanation: "Pembilang $=(x+2)(x-1)$ dan penyebut $=(x-2)(x+2)$. Faktor $(x+2)$ dicoret, sehingga limitnya $\\frac{x-1}{x-2}=\\frac{-3}{-4}=\\frac{3}{4}$."
                    }
                ]
            },

            {
                id: "guardian-battle",
                title: "Guardian Challenge",
                eyebrow: "LIMIT FOREST / FINAL QUEST",
                subtitle: "Complete the final trial and restore the forest.",
                desc: "Prove your knowledge in the final trial.",
                icon: "⚔️",
                boss: true,
                startLabel: "FACE THE GUARDIAN →",

                lesson: () => String.raw`
                    ${lessonLabel("⚔ FINAL TRIAL")}

                    <h2>The Guardian's Test</h2>

                    <p>
                        Eldric menantangmu menggunakan seluruh
                        pengetahuan tentang limit. Kamu punya 5 bintang.
                    </p>

                    <h3>Senjata yang perlu kamu ingat</h3>

                    <p>
                        • <b>Faktorisasi</b> untuk bentuk $\dfrac{0}{0}$, termasuk
                        $a^{3}-b^{3}=(a-b)(a^{2}+ab+b^{2})$.<br>
                        • <b>Kali sekawan</b> bila ada akar:
                        $\dfrac{\sqrt{x}-2}{x-4}\cdot\dfrac{\sqrt{x}+2}{\sqrt{x}+2}$.<br>
                        • <b>Limit tak hingga</b>: bagi pembilang dan penyebut dengan pangkat tertinggi,
                        karena $\dfrac{1}{x}\to 0$ saat $x\to\infty$.<br>
                        • <b>Limit trigonometri</b>:
                    </p>

                    <div class="formula-box">$$\lim_{x\to 0}\frac{\sin ax}{ax}=1$$<small>sehingga $\lim_{x\to 0}\dfrac{\sin ax}{bx}=\dfrac{a}{b}$</small></div>

                    <p>
                        • Jika penyebut menuju 0 dan limitnya berhingga, pembilang <b>harus</b>
                        ikut menuju 0 di titik itu.
                    </p>

                    <div class="example-box">
                        ${lessonLabel("WORKED EXAMPLE")}
                        <div class="formula-box">$$\lim_{x\to 0}\frac{\sin 2x}{x}$$</div>
                        <p><b>Step 1:</b> Tulis $\dfrac{\sin 2x}{x}=2\cdot\dfrac{\sin 2x}{2x}$.</p>
                        <p><b>Step 2:</b> Karena $\dfrac{\sin 2x}{2x}\to 1$, hasilnya $2\cdot 1$.</p>
                        <h3 class="answer-text">Answer = 2</h3>
                    </div>

                    <div class="lesson-tip">💡 <strong>Boss tip:</strong> Jika substitusi menghasilkan 0/0, jangan langsung menyimpulkan limit tidak ada. Sederhanakan bentuk aljabarnya terlebih dahulu. Setiap jawaban salah mengurangi 1 bintang. Jika kelima bintang habis, pertarungan berakhir.</div>
                `,

                questions: [
                    {
                        question: "Hitung $\\lim_{x\\to 2} \\frac{x^{3} - 8}{x - 2}$.",
                        options: ["$4$", "$8$", "$6$", "$12$"],
                        answer: 3,
                        explanation: "Bentuk $\\frac{0}{0}$. Gunakan $x^{3}-8=(x-2)(x^{2}+2x+4)$. Setelah dicoret, limitnya $2^{2}+2(2)+4=12$."
                    },
                    {
                        question: "Hitung $\\lim_{x\\to 4} \\frac{\\sqrt{x} - 2}{x - 4}$.",
                        options: ["$\\frac{1}{4}$", "$\\frac{1}{2}$", "$4$", "$0$"],
                        answer: 0,
                        explanation: "Kalikan dengan sekawan $\\frac{\\sqrt{x}+2}{\\sqrt{x}+2}$: pembilang menjadi $x-4$, sehingga hasilnya $\\frac{1}{\\sqrt{x}+2}\\to\\frac{1}{4}$."
                    },
                    {
                        question: "Hitung $\\lim_{x\\to \\infty} \\frac{3 x^{2} + 2 x}{x^{2} - 5}$.",
                        options: ["$0$", "$2$", "$3$", "$\\infty$"],
                        answer: 2,
                        explanation: "Bagi pembilang dan penyebut dengan $x^{2}$. Suku-suku $\\frac{2}{x}$ dan $\\frac{5}{x^{2}}$ menuju 0, sehingga limitnya $\\frac{3}{1}=3$."
                    },
                    {
                        question: "Hitung $\\lim_{x\\to 0} \\frac{\\sin{\\left(3 x \\right)}}{x}$.",
                        options: ["$1$", "$3$", "$\\frac{1}{3}$", "$0$"],
                        answer: 1,
                        explanation: "Tulis $\\frac{\\sin 3x}{x}=3\\cdot\\frac{\\sin 3x}{3x}$. Karena $\\lim_{u\\to 0}\\frac{\\sin u}{u}=1$, hasilnya $3$."
                    },
                    {
                        question: "Hitung $\\lim_{x\\to 1} \\frac{x^{3} - 1}{x^{2} - 1}$.",
                        options: ["$1$", "$\\frac{2}{3}$", "$\\frac{3}{2}$", "$3$"],
                        answer: 2,
                        explanation: "Faktorkan $x^{3}-1=(x-1)(x^{2}+x+1)$ dan $x^{2}-1=(x-1)(x+1)$. Setelah dicoret: $\\frac{x^{2}+x+1}{x+1}\\to\\frac{3}{2}$."
                    },
                    {
                        question: "Hitung $\\lim_{x\\to 0} \\frac{\\sqrt{x + 9} - 3}{x}$.",
                        options: ["$\\frac{1}{3}$", "$0$", "$6$", "$\\frac{1}{6}$"],
                        answer: 3,
                        explanation: "Kalikan sekawan $\\sqrt{x+9}+3$: pembilang menjadi $x$, sehingga $\\frac{1}{\\sqrt{x+9}+3}\\to\\frac{1}{6}$."
                    },
                    {
                        question: "Hitung $\\lim_{x\\to 0} \\frac{\\sin{\\left(5 x \\right)}}{\\sin{\\left(2 x \\right)}}$.",
                        options: ["$\\frac{5}{2}$", "$\\frac{2}{5}$", "$5$", "$10$"],
                        answer: 0,
                        explanation: "Tulis $\\frac{\\sin 5x}{\\sin 2x}=\\frac{5}{2}\\cdot\\frac{\\sin 5x}{5x}\\cdot\\frac{2x}{\\sin 2x}\\to\\frac{5}{2}\\cdot 1\\cdot 1=\\frac{5}{2}$."
                    },
                    {
                        question: "Hitung $\\lim_{x\\to 5} \\frac{x - 5}{\\sqrt{x + 4} - 3}$.",
                        options: ["$0$", "$6$", "$3$", "$9$"],
                        answer: 1,
                        explanation: "Kalikan sekawan $\\sqrt{x+4}+3$: penyebut menjadi $x-5$, sehingga hasilnya $\\sqrt{x+4}+3\\to 3+3=6$."
                    },
                    {
                        question: "Agar $\\lim_{x\\to 2}\\frac{x^{2}+ax+6}{x-2}$ ada (bernilai berhingga), tentukan nilai $a$.",
                        options: ["$5$", "$-1$", "$-5$", "$6$"],
                        answer: 2,
                        explanation: "Penyebut menuju 0, jadi pembilang juga harus 0 di $x=2$: $4+2a+6=0$ sehingga $a=-5$. Dengan $a=-5$ limitnya $\\frac{(x-2)(x-3)}{x-2}\\to -1$."
                    },
                    {
                        question: "Hitung $\\lim_{x\\to\\infty}\\left(\\sqrt{x^{2}+4x}-x\\right)$.",
                        options: ["$0$", "$2$", "$4$", "$\\infty$"],
                        answer: 1,
                        explanation: "Kalikan sekawan: $\\frac{4x}{\\sqrt{x^{2}+4x}+x}=\\frac{4}{\\sqrt{1+4/x}+1}\\to\\frac{4}{2}=2$."
                    }
                ]
            }
        ]
    },


    // -----------------------------------------
    // WORLD 02 - DERIVATIVE MOUNTAINS
    // -----------------------------------------
    derivative: {
        number: "WORLD #2",
        title: "DERIVATIVE MOUNTAINS",
        icon: "🌋",
        theme: "mountain",
        description: "Master the power of change and motion.",
        npc: "Ignis the Flamekeeper",
        avatar: "🐉",
        role: "MOUNTAIN GUARDIAN",
        trial: "MOUNTAIN TRIAL",
        challenge: "DERIVATIVE CHALLENGE",
        dialogue:
            "Welcome to the mountains! The power of change is unstable. Master derivatives to restore the mountain.",
        victory:
            "The flames burn steady again! You understand change itself. The Integral Kingdom lies ahead.",

        quests: [

            {
                id: "d-spark",
                title: "The Spark of Change",
                eyebrow: "DERIVATIVE MOUNTAINS / MAIN QUEST 01",
                subtitle: "Learn what a derivative means and how to compute it.",
                desc: "Learn the derivative and the power rule.",
                icon: "🔍",
                startLabel: "I'M READY FOR THE CHALLENGE →",

                lesson: () => String.raw`
                    ${lessonLabel("📖 INTERACTIVE LEARNING")}

                    <h2>What is a Derivative?</h2>

                    <p>
                        Turunan (derivatif) mengukur seberapa cepat nilai
                        suatu fungsi berubah. Secara geometri, turunan di
                        titik x adalah <b>kemiringan garis singgung</b>
                        kurva di titik tersebut.
                    </p>

                    <div class="formula-box">$$f'(x)=\lim_{h\to 0}\frac{f(x+h)-f(x)}{h}$$</div>

                    <h3>The Power Rule</h3>

                    <div class="formula-box">$$\frac{d}{dx}\left(x^{n}\right)=n\,x^{n-1}$$<small>turunan konstanta = 0; berlaku juga untuk pangkat negatif dan pecahan</small></div>

                    <p>
                        Contoh pangkat khusus: $\dfrac{1}{x^{2}}=x^{-2}$ dan $\sqrt{x}=x^{1/2}$.
                        Ubah dulu ke bentuk pangkat, lalu turunkan.
                    </p>

                    <div class="example-box">
                        ${lessonLabel("WORKED EXAMPLE")}
                        <h3>Find the derivative of $f(x)=x^{3}+2x$</h3>
                        <p><b>Step 1:</b> Turunkan $x^{3}$ menjadi $3x^{2}$.</p>
                        <p><b>Step 2:</b> Turunkan $2x$ menjadi $2$.</p>
                        <h3 class="answer-text">f′(x) = 3x² + 2</h3>
                    </div>

                    <h3>Garis Singgung</h3>

                    <p>
                        Persamaan garis singgung di titik $x=a$:
                        $y-f(a)=f'(a)\,(x-a)$.
                    </p>

                    <div class="interactive-example">

                        <h3>Try it yourself</h3>

                        <p>Geser x untuk memindahkan garis singgung pada f(x) = x².</p>

                        <canvas id="lesson-canvas" class="plot-canvas" width="560" height="300"></canvas>

                        <label for="tangent-slider">
                            Nilai x: <strong id="tan-x">1.0</strong>
                        </label>

                        <input id="tangent-slider" type="range"
                            min="-3" max="3" step="0.1" value="1"
                            oninput="updateTangentDemo(this.value)">

                        <p>
                            f(x) = <strong id="tan-y">1.00</strong> ·
                            kemiringan f′(x) = 2x = <strong id="tan-slope">2.0</strong>
                        </p>

                        <p class="hint-text">
                            Garis merah adalah garis singgung. Perhatikan
                            tanda kemiringannya saat x negatif dan positif.
                        </p>

                    </div>

                    <div class="lesson-tip"><strong>Ingat:</strong> Turunkan setiap suku satu per satu: pangkat turun menjadi pengali, lalu pangkat dikurangi 1. Jabarkan dulu bentuk perkalian sederhana seperti $(x+1)(x-3)$.</div>
                `,

                onRender: () => updateTangentDemo(1),

                questions: [
                    {
                        question: "Tentukan turunan dari $f(x)=x^{3}$.",
                        options: ["$x^{2}$", "$3 x^{2}$", "$3 x$", "$\\frac{x^{3}}{3}$"],
                        answer: 1,
                        explanation: "Aturan pangkat: $\\frac{d}{dx}x^{3}=3x^{2}$."
                    },
                    {
                        question: "Turunan dari $f(x)=5x^{2}$ adalah ...",
                        options: ["$5 x$", "$10 x$", "$10 x^{2}$", "$25 x$"],
                        answer: 1,
                        explanation: "$5\\cdot 2x=10x$."
                    },
                    {
                        question: "Jika $f(x)=x^{2}+3x$, berapakah $f'(2)$?",
                        options: ["$4$", "$5$", "$7$", "$10$"],
                        answer: 2,
                        explanation: "$f'(x)=2x+3$, sehingga $f'(2)=2(2)+3=7$."
                    },
                    {
                        question: "Jika $f(x)=4x^{3}-2x+7$, maka $f'(x)=$ ...",
                        options: ["$12 x^{2} - 2$", "$12 x^{2} - 2 x$", "$4 x^{2} - 2$", "$12 x^{2} + 7$"],
                        answer: 0,
                        explanation: "$4\\cdot 3x^{2}=12x^{2}$, turunan $-2x$ adalah $-2$, dan turunan konstanta 7 adalah 0."
                    },
                    {
                        question: "Turunan dari $f(x)=x^{5}-3x^{2}$ adalah ...",
                        options: ["$5 x^{4} - 3 x$", "$x^{4} - 6 x$", "$5 x^{4} - 6 x$", "$5 x^{4} - 6$"],
                        answer: 2,
                        explanation: "$\\frac{d}{dx}x^{5}=5x^{4}$ dan $\\frac{d}{dx}(-3x^{2})=-6x$."
                    },
                    {
                        question: "Tentukan turunan dari $f(x)=\\frac{3}{x^{2}}$.",
                        options: ["$\\frac{6}{x^{3}}$", "$- \\frac{6}{x}$", "$- \\frac{3}{x^{3}}$", "$- \\frac{6}{x^{3}}$"],
                        answer: 3,
                        explanation: "Tulis $f(x)=3x^{-2}$. Maka $f'(x)=3(-2)x^{-3}=-\\frac{6}{x^{3}}$."
                    },
                    {
                        question: "Tentukan turunan dari $f(x)=\\sqrt{x}$.",
                        options: ["$\\frac{1}{\\sqrt{x}}$", "$\\frac{1}{2 \\sqrt{x}}$", "$2 \\sqrt{x}$", "$\\frac{\\sqrt{x}}{2}$"],
                        answer: 1,
                        explanation: "Tulis $f(x)=x^{1/2}$. Maka $f'(x)=\\frac{1}{2}x^{-1/2}=\\frac{1}{2\\sqrt{x}}$."
                    },
                    {
                        question: "Gradien garis singgung kurva $y=x^{3}-3x^{2}+2$ di titik dengan $x=3$ adalah ...",
                        options: ["$9$", "$2$", "$6$", "$27$"],
                        answer: 0,
                        explanation: "Gradien $=y'$. $y'=3x^{2}-6x$, sehingga $y'(3)=27-18=9$."
                    },
                    {
                        question: "Jika $f(x)=(x+1)(x-3)$, berapakah $f'(4)$?",
                        options: ["$5$", "$8$", "$2$", "$6$"],
                        answer: 3,
                        explanation: "Jabarkan: $f(x)=x^{2}-2x-3$, sehingga $f'(x)=2x-2$ dan $f'(4)=6$."
                    },
                    {
                        question: "Persamaan garis singgung kurva $y=x^{2}-4x+1$ di titik $x=3$ adalah ...",
                        options: ["$y=2x-2$", "$y=2x+4$", "$y=2x-8$", "$y=-2x+4$"],
                        answer: 2,
                        explanation: "$y(3)=-2$ dan $y'(3)=2\\cdot 3-4=2$. Garis: $y+2=2(x-3)$, yaitu $y=2x-8$."
                    }
                ]
            },

            {
                id: "d-graph",
                title: "Guess the Derivative Graph",
                eyebrow: "DERIVATIVE MOUNTAINS / MAIN QUEST 02",
                subtitle: "Read a graph's slope and match it to its derivative.",
                desc: "Guess which graph is the derivative.",
                icon: "📈",
                startLabel: "I UNDERSTAND — START CHALLENGE →",

                lesson: () => String.raw`
                    ${lessonLabel("📖 INTERACTIVE LEARNING")}

                    <h2>Reading the Slope of a Graph</h2>

                    <p>
                        Grafik turunan $f'(x)$ menunjukkan <b>kemiringan</b>
                        grafik $f(x)$ di setiap titik:
                    </p>

                    <p>
                        • Jika $f(x)$ naik, maka $f'(x)$ positif.<br>
                        • Jika $f(x)$ turun, maka $f'(x)$ negatif.<br>
                        • Di puncak atau lembah (kemiringan datar), $f'(x)=0$.<br>
                        • Makin curam grafik $f$, makin besar nilai $|f'(x)|$.
                    </p>

                    <canvas id="lesson-canvas" class="plot-canvas" width="560" height="300"></canvas>

                    <p class="hint-text">
                        🟡 f(x) = x² &nbsp;&nbsp; 🟢 f′(x) = 2x.
                        Lihat bahwa f′(x) memotong sumbu x tepat di lembah f(x).
                    </p>

                    <p>
                        Perhatikan juga skala sumbu: pilihan grafik digambar dengan
                        skala masing-masing, jadi yang perlu kamu bandingkan adalah
                        <b>bentuk, tanda, dan titik nol</b>, bukan tinggi grafiknya.
                    </p>

                    <div class="lesson-tip"><strong>Ingat:</strong> Cek tanda kemiringan di beberapa titik, misalnya saat x negatif, x = 0, dan x positif. Cari juga di mana $f$ mendatar: di sanalah $f'$ memotong sumbu $x$.</div>
                `,

                onRender: () => drawPlot($("lesson-canvas"), {
                    xmin: -3, xmax: 3,
                    curves: [
                        { fn: x => x * x, color: COLORS.gold },
                        { fn: x => 2 * x, color: COLORS.green }
                    ]
                }),

                questions: [
                    {
                        type: "graph",
                        question: "Grafik berikut adalah $f(x)=x^{2}$. Grafik manakah yang menggambarkan $f'(x)$?",
                        fn: x => x * x,
                        xmin: -3, xmax: 3, gridStep: 1,
                        options: [
                            { fn: x => 2 * x },
                            { fn: x => x * x },
                            { fn: x => -2 * x },
                            { fn: () => 2 }
                        ],
                        answer: 0,
                        explanation: "Kemiringan $x^{2}$ negatif saat $x<0$, nol di $x=0$, dan positif saat $x>0$, sama seperti garis $f'(x)=2x$."
                    },
                    {
                        type: "graph",
                        question: "Grafik berikut adalah garis $f(x)=2-x$. Grafik manakah yang menggambarkan $f'(x)$?",
                        fn: x => 2 - x,
                        xmin: -3, xmax: 3, gridStep: 1,
                        options: [
                            { fn: () => 1 },
                            { fn: () => -1 },
                            { fn: x => x },
                            { fn: x => -x }
                        ],
                        answer: 1,
                        explanation: "Garis lurus punya kemiringan tetap. Garis ini selalu turun dengan kemiringan $-1$, sehingga $f'(x)=-1$ (garis datar di bawah sumbu $x$)."
                    },
                    {
                        type: "graph",
                        question: "Grafik berikut adalah $f(x)=\\frac{x^{3}}{3}$. Grafik manakah yang menggambarkan $f'(x)$?",
                        fn: x => x * x * x / 3,
                        xmin: -3, xmax: 3, gridStep: 1,
                        options: [
                            { fn: x => x * x },
                            { fn: x => x * x * x / 3 },
                            { fn: x => 2 * x },
                            { fn: x => -x * x }
                        ],
                        answer: 0,
                        explanation: "$f(x)$ selalu naik dan hanya mendatar di $x=0$, jadi $f'(x)=x^{2}$ tidak pernah negatif dan bernilai 0 di $x=0$."
                    },
                    {
                        type: "graph",
                        question: "Grafik berikut adalah $f(x)=(x-2)^{2}$. Grafik manakah yang menggambarkan $f'(x)$?",
                        fn: x => (x - 2) * (x - 2),
                        xmin: -1, xmax: 5, gridStep: 1,
                        options: [
                            { fn: x => 2 * x + 4 },
                            { fn: x => 2 * x - 4 },
                            { fn: x => -2 * x + 4 },
                            { fn: x => x * x - 4 }
                        ],
                        answer: 1,
                        explanation: "Lembah $f(x)$ ada di $x=2$, jadi $f'(2)=0$. Di kiri lembah grafik turun ($f'<0$), di kanan naik ($f'>0$). Cocok dengan $f'(x)=2(x-2)=2x-4$."
                    },
                    {
                        type: "graph",
                        question: "Grafik berikut adalah $f(x)=\\sin x$. Grafik manakah yang menggambarkan $f'(x)$?",
                        fn: x => Math.sin(x),
                        xmin: -2 * Math.PI, xmax: 2 * Math.PI, gridStep: Math.PI / 2,
                        options: [
                            { fn: x => Math.cos(x) },
                            { fn: x => -Math.cos(x) },
                            { fn: x => Math.sin(x) },
                            { fn: x => -Math.sin(x) }
                        ],
                        answer: 0,
                        explanation: "Di $x=0$, $\\sin x$ naik dengan kemiringan 1 dan $f'(0)=\\cos 0=1$. Jadi $f'(x)=\\cos x$."
                    },
                    {
                        type: "graph",
                        question: "Grafik berikut adalah $f(x)=\\cos x$. Grafik manakah yang menggambarkan $f'(x)$?",
                        fn: x => Math.cos(x),
                        xmin: -2 * Math.PI, xmax: 2 * Math.PI, gridStep: Math.PI / 2,
                        options: [
                            { fn: x => Math.sin(x) },
                            { fn: x => Math.cos(x) },
                            { fn: x => -Math.cos(x) },
                            { fn: x => -Math.sin(x) }
                        ],
                        answer: 3,
                        explanation: "$\\cos x$ mencapai puncak di $x=0$, jadi $f'(0)=0$. Tepat setelah puncak grafik turun, sehingga $f'$ negatif. Hanya $f'(x)=-\\sin x$ yang cocok."
                    },
                    {
                        type: "graph",
                        question: "Grafik berikut adalah $f(x)=e^{x}$. Grafik manakah yang menggambarkan $f'(x)$?",
                        fn: x => Math.exp(x),
                        xmin: -2, xmax: 2, gridStep: 1,
                        options: [
                            { fn: x => -Math.exp(x) },
                            { fn: x => Math.exp(-x) },
                            { fn: x => Math.exp(x) },
                            { fn: x => -Math.exp(-x) }
                        ],
                        answer: 2,
                        explanation: "$e^{x}$ selalu naik, dan semakin curam ke kanan. Kemiringannya positif dan membesar, bentuk yang sama dengan fungsinya sendiri: $f'(x)=e^{x}$."
                    },
                    {
                        type: "graph",
                        question: "Grafik berikut adalah $f(x)=x^{3}-3x$. Grafik manakah yang menggambarkan $f'(x)$?",
                        fn: x => x * x * x - 3 * x,
                        xmin: -2.5, xmax: 2.5, gridStep: 1,
                        options: [
                            { fn: x => x * x * x - 3 * x },
                            { fn: x => 3 * x * x + 3 },
                            { fn: x => 3 - 3 * x * x },
                            { fn: x => 3 * x * x - 3 }
                        ],
                        answer: 3,
                        explanation: "$f$ memiliki puncak di $x=-1$ dan lembah di $x=1$, jadi $f'(\\pm 1)=0$. Di antara keduanya $f$ turun ($f'<0$), di luar naik ($f'>0$). Itu parabola terbuka ke atas $f'(x)=3x^{2}-3$."
                    },
                    {
                        type: "graph",
                        question: "Grafik berikut adalah $f(x)=\\frac{x^{4}}{4}-\\frac{x^{2}}{2}$. Grafik manakah yang menggambarkan $f'(x)$?",
                        fn: x => x * x * x * x / 4 - x * x / 2,
                        xmin: -2, xmax: 2, gridStep: 1,
                        options: [
                            { fn: x => 3 * x * x - 1 },
                            { fn: x => x - x * x * x },
                            { fn: x => x * x * x + x },
                            { fn: x => x * x * x - x }
                        ],
                        answer: 3,
                        explanation: "$f$ punya dua lembah ($x=\\pm 1$) dan satu puncak ($x=0$), sehingga $f'$ bernilai 0 di tiga titik: $x=-1,0,1$. Di kiri $x=-1$ grafik turun, jadi $f'<0$ di sana. Itu cocok dengan $f'(x)=x^{3}-x$."
                    },
                    {
                        type: "graph",
                        question: "Grafik berikut adalah $f(x)=\\sin(2x)$. Grafik manakah yang menggambarkan $f'(x)$?",
                        fn: x => Math.sin(2 * x),
                        xmin: -Math.PI, xmax: Math.PI, gridStep: Math.PI / 2,
                        options: [
                            { fn: x => Math.cos(x) },
                            { fn: x => -2 * Math.cos(2 * x) },
                            { fn: x => 2 * Math.cos(2 * x) },
                            { fn: x => Math.sin(2 * x) }
                        ],
                        answer: 2,
                        explanation: "$f$ berosilasi dua kali lebih cepat daripada $\\sin x$, jadi $f'$ juga berperiode $\\pi$. Di $x=0$, $f$ naik, sehingga $f'(0)>0$. Hanya $f'(x)=2\\cos(2x)$ yang memenuhi keduanya."
                    }
                ]
            },

            {
                id: "d-guardian",
                title: "Guardian Challenge",
                eyebrow: "DERIVATIVE MOUNTAINS / FINAL QUEST",
                subtitle: "Face Ignis and calm the mountain.",
                desc: "Prove your knowledge in the final trial.",
                icon: "⚔️",
                boss: true,
                startLabel: "FACE THE GUARDIAN →",

                lesson: () => String.raw`
                    ${lessonLabel("⚔ FINAL TRIAL")}

                    <h2>The Flamekeeper's Test</h2>

                    <p>
                        Ignis menguji seluruh pengetahuanmu tentang turunan.
                        Kamu punya 5 bintang.
                    </p>

                    <div class="formula-box">$$\frac{d}{dx}\left(x^{n}\right)=n\,x^{n-1}$$</div>

                    <h3>Aturan Turunan</h3>

                    <p>
                        • <b>Perkalian:</b> $(uv)'=u'v+uv'$<br>
                        • <b>Hasil bagi:</b> $\left(\dfrac{u}{v}\right)'=\dfrac{u'v-uv'}{v^{2}}$<br>
                        • <b>Rantai:</b> $\dfrac{d}{dx}f\bigl(g(x)\bigr)=f'\bigl(g(x)\bigr)\cdot g'(x)$
                    </p>

                    <p>
                        • $(\sin x)'=\cos x$, $(\cos x)'=-\sin x$<br>
                        • $(e^{x})'=e^{x}$, $(\ln x)'=\dfrac{1}{x}$<br>
                        • Turunan kedua $f''(x)$ adalah turunan dari $f'(x)$.
                    </p>

                    <h3>Penerapan</h3>

                    <p>
                        • Nilai maksimum atau minimum terjadi saat $f'(x)=0$.
                        Jika $f''<0$ itu maksimum, jika $f''>0$ itu minimum.<br>
                        • Kecepatan $v(t)=s'(t)$, percepatan $a(t)=v'(t)=s''(t)$.<br>
                        • Soal optimasi: tulis besaran yang dicari sebagai fungsi satu variabel, lalu cari titik $f'=0$.
                    </p>

                    <div class="example-box">
                        ${lessonLabel("WORKED EXAMPLE")}
                        <h3>Turunkan $f(x)=\cos(5x)$</h3>
                        <p><b>Step 1:</b> Turunan luar: $-\sin(5x)$.</p>
                        <p><b>Step 2:</b> Kalikan turunan dalam: $(5x)'=5$.</p>
                        <h3 class="answer-text">f′(x) = −5 sin(5x)</h3>
                    </div>

                    <div class="lesson-tip">💡 <strong>Boss tip:</strong> Untuk mencari titik minimum atau maksimum, cari x yang membuat f′(x) = 0, lalu uji dengan f″(x).</div>
                `,

                questions: [
                    {
                        question: "Tentukan turunan dari $f(x)=(3x+1)^{4}$.",
                        options: ["$4(3x+1)^{3}$", "$12(3x+1)^{3}$", "$3(3x+1)^{3}$", "$12(3x+1)^{4}$"],
                        answer: 1,
                        explanation: "Aturan rantai: $4(3x+1)^{3}\\cdot 3=12(3x+1)^{3}$."
                    },
                    {
                        question: "Tentukan turunan dari $f(x)=x\\,e^{x}$.",
                        options: ["$e^{x}$", "$xe^{x}$", "$(x+1)e^{x}$", "$(x-1)e^{x}$"],
                        answer: 2,
                        explanation: "Aturan perkalian: $1\\cdot e^{x}+x\\cdot e^{x}=(x+1)e^{x}$."
                    },
                    {
                        question: "Tentukan turunan dari $f(x)=\\sin(2x)$.",
                        options: ["$2\\cos(2x)$", "$\\cos(2x)$", "$-2\\cos(2x)$", "$2\\sin(2x)$"],
                        answer: 0,
                        explanation: "Aturan rantai: $\\cos(2x)\\cdot 2=2\\cos(2x)$."
                    },
                    {
                        question: "Tentukan turunan dari $f(x)=\\ln(x^{2}+1)$.",
                        options: ["$\\frac{1}{x^{2}+1}$", "$2x$", "$\\frac{x}{x^{2}+1}$", "$\\frac{2x}{x^{2}+1}$"],
                        answer: 3,
                        explanation: "Aturan rantai: $\\frac{1}{x^{2}+1}\\cdot 2x=\\frac{2x}{x^{2}+1}$."
                    },
                    {
                        question: "Tentukan turunan dari $f(x)=\\dfrac{x}{x^{2}+1}$.",
                        options: ["$\\frac{x^{2}-1}{(x^{2}+1)^{2}}$", "$\\frac{1-x^{2}}{(x^{2}+1)^{2}}$", "$\\frac{1}{2x}$", "$\\frac{1-x^{2}}{x^{2}+1}$"],
                        answer: 1,
                        explanation: "Aturan hasil bagi: $\\frac{1\\cdot(x^{2}+1)-x\\cdot 2x}{(x^{2}+1)^{2}}=\\frac{1-x^{2}}{(x^{2}+1)^{2}}$."
                    },
                    {
                        question: "Jika $f(x)=x^{4}-3x^{3}+2x$, berapakah $f''(2)$?",
                        options: ["$-2$", "$-4$", "$36$", "$12$"],
                        answer: 3,
                        explanation: "$f'(x)=4x^{3}-9x^{2}+2$ dan $f''(x)=12x^{2}-18x$. Jadi $f''(2)=48-36=12$."
                    },
                    {
                        question: "Posisi suatu benda adalah $s(t)=t^{3}-6t^{2}+9t$ (meter). Berapa percepatannya saat benda pertama kali berhenti sesaat ($v=0$)?",
                        options: ["$-6$", "$6$", "$0$", "$-12$"],
                        answer: 0,
                        explanation: "$v(t)=3t^{2}-12t+9=3(t-1)(t-3)=0$, sehingga benda pertama kali berhenti di $t=1$. Percepatan $a(t)=6t-12$, jadi $a(1)=-6$."
                    },
                    {
                        question: "Nilai maksimum lokal fungsi $f(x)=x^{3}-12x+5$ adalah ...",
                        options: ["$-11$", "$5$", "$21$", "$-2$"],
                        answer: 2,
                        explanation: "$f'(x)=3x^{2}-12=0$ memberi $x=\\pm 2$. Karena $f''(x)=6x$ bernilai negatif di $x=-2$, maksimum lokal ada di $x=-2$ dengan $f(-2)=-8+24+5=21$."
                    },
                    {
                        question: "Sebuah persegi panjang memiliki keliling 40 cm. Berapa luas maksimum yang mungkin?",
                        options: ["$100$", "$80$", "$96$", "$400$"],
                        answer: 0,
                        explanation: "Jika panjang $p$, maka lebar $20-p$ dan luas $A(p)=p(20-p)=20p-p^{2}$. $A'(p)=20-2p=0$ memberi $p=10$, sehingga $A=10\\cdot 10=100\\ \\text{cm}^{2}$."
                    },
                    {
                        question: "Nilai maksimum fungsi $f(x)=\\dfrac{\\ln x}{x}$ untuk $x>0$ adalah ...",
                        options: ["$e$", "$1$", "$\\frac{2}{e}$", "$\\frac{1}{e}$"],
                        answer: 3,
                        explanation: "$f'(x)=\\frac{1-\\ln x}{x^{2}}=0$ memberi $x=e$. $f'$ positif untuk $x<e$ dan negatif untuk $x>e$, jadi itu maksimum: $f(e)=\\frac{1}{e}$."
                    }
                ]
            }
        ]
    },


    // -----------------------------------------
    // WORLD 03 - INTEGRAL KINGDOM
    // -----------------------------------------
    integral: {
        number: "WORLD #3",
        title: "INTEGRAL KINGDOM",
        icon: "💎",
        theme: "ocean",
        description: "Uncover the secrets of area and accumulation.",
        npc: "Aurelia the Crystal Keeper",
        avatar: "🧚",
        role: "CRYSTAL GUARDIAN",
        trial: "KINGDOM TRIAL",
        challenge: "INTEGRAL CHALLENGE",
        dialogue:
            "The kingdom has lost its energy. Only the knowledge of integrals can restore its balance.",
        victory:
            "The crystals shine again! You have mastered limits, derivatives, and integrals. The world is restored.",

        quests: [

            {
                id: "i-reverse",
                title: "Reverse the Flame",
                eyebrow: "INTEGRAL KINGDOM / MAIN QUEST 01",
                subtitle: "Learn that the integral reverses the derivative.",
                desc: "Learn antiderivatives and basic integrals.",
                icon: "🔍",
                startLabel: "I'M READY FOR THE CHALLENGE →",

                lesson: () => String.raw`
                    ${lessonLabel("📖 LEARNING MATERIAL")}

                    <h2>The Integral: Reverse of the Derivative</h2>

                    <p>
                        Integral tak tentu mencari fungsi yang jika
                        diturunkan menghasilkan fungsi semula.
                        Karena turunan konstanta adalah 0, hasilnya selalu
                        ditambah konstanta C.
                    </p>

                    <div class="formula-box">$$\int x^{n}\,dx=\frac{x^{n+1}}{n+1}+C$$<small>n ≠ −1</small></div>

                    <p>
                        Integral dihitung suku demi suku, dan konstanta pengali boleh dikeluarkan:
                        $\int c\,f(x)\,dx=c\int f(x)\,dx$. Ubah akar dan pecahan ke bentuk pangkat dulu:
                        $\sqrt{x}=x^{1/2}$ dan $\dfrac{1}{x^{2}}=x^{-2}$.
                    </p>

                    <div class="example-box">
                        ${lessonLabel("WORKED EXAMPLE")}
                        <h3>Find $\int 2x\,dx$</h3>
                        <p><b>Step 1:</b> Naikkan pangkat $x$ menjadi 2, lalu bagi dengan pangkat baru: $\dfrac{x^{2}}{2}$.</p>
                        <p><b>Step 2:</b> Kalikan dengan 2, sehingga $2\cdot\dfrac{x^{2}}{2}=x^{2}$.</p>
                        <h3 class="answer-text">$\int 2x\,dx=x^{2}+C$</h3>
                    </div>

                    <div class="example-box">
                        ${lessonLabel("WORKED EXAMPLE")}
                        <h3>Jika $F'(x)=2x$ dan $F(3)=10$, tentukan $F(x)$</h3>
                        <p><b>Step 1:</b> $F(x)=x^{2}+C$.</p>
                        <p><b>Step 2:</b> $F(3)=9+C=10$, sehingga $C=1$.</p>
                        <h3 class="answer-text">F(x) = x² + 1</h3>
                    </div>

                    <div class="lesson-tip"><strong>Ingat</strong> Cek jawabanmu dengan menurunkan hasil integral. Kamu harus kembali ke fungsi semula. Jika integran berbentuk pecahan atau perkalian, sederhanakan atau jabarkan dulu.</div>
                `,

                questions: [
                    {
                        question: "Tentukan $\\int 2 x\\,dx$.",
                        options: ["$x^{2} + C$", "$2 x^{2} + C$", "$x + C$", "$2 + C$"],
                        answer: 0,
                        explanation: "Turunan $x^{2}$ adalah $2x$, sehingga $\\int 2x\\,dx=x^{2}+C$."
                    },
                    {
                        question: "Tentukan $\\int 3 x^{2}\\,dx$.",
                        options: ["$x^{3} + C$", "$3 x^{3} + C$", "$6 x + C$", "$x^{2} + C$"],
                        answer: 0,
                        explanation: "$3\\cdot\\frac{x^{3}}{3}=x^{3}$, sehingga hasilnya $x^{3}+C$."
                    },
                    {
                        question: "Tentukan $\\int \\left(4 x + 1\\right)\\,dx$.",
                        options: ["$2 x^{2} + x + C$", "$4 x^{2} + x + C$", "$2 x^{2} + C$", "$4 + C$"],
                        answer: 0,
                        explanation: "$\\int 4x\\,dx=2x^{2}$ dan $\\int 1\\,dx=x$, sehingga hasilnya $2x^{2}+x+C$."
                    },
                    {
                        question: "Tentukan $\\int x^{5}\\,dx$.",
                        options: ["$x^{6} + C$", "$\\frac{x^{6}}{6} + C$", "$5 x^{4} + C$", "$\\frac{x^{6}}{5} + C$"],
                        answer: 1,
                        explanation: "Aturan pangkat: $\\frac{x^{5+1}}{5+1}=\\frac{x^{6}}{6}$."
                    },
                    {
                        question: "Tentukan $\\int \\left(6 x^{2} - 4 x + 3\\right)\\,dx$.",
                        options: ["$2 x^{3} - 2 x^{2} + 3 + C$", "$6 x^{3} - 4 x^{2} + 3 x + C$", "$12 x - 4 + C$", "$2 x^{3} - 2 x^{2} + 3 x + C$"],
                        answer: 3,
                        explanation: "$\\int 6x^{2}dx=2x^{3}$, $\\int 4x\\,dx=2x^{2}$, dan $\\int 3\\,dx=3x$."
                    },
                    {
                        question: "Tentukan $\\int \\sqrt{x}\\,dx$.",
                        options: ["$\\frac{3}{2}x^{3/2} + C$", "$\\frac{1}{2\\sqrt{x}} + C$", "$\\frac{2}{3}x^{3/2} + C$", "$\\frac{2}{3}\\sqrt{x} + C$"],
                        answer: 2,
                        explanation: "Tulis $\\sqrt{x}=x^{1/2}$. Maka $\\int x^{1/2}dx=\\frac{x^{3/2}}{3/2}=\\frac{2}{3}x^{3/2}$."
                    },
                    {
                        question: "Tentukan $\\int \\frac{1}{x^{2}}\\,dx$.",
                        options: ["$\\frac{1}{x} + C$", "$- \\frac{1}{x} + C$", "$- \\frac{2}{x^{3}} + C$", "$\\ln x + C$"],
                        answer: 1,
                        explanation: "Tulis $\\frac{1}{x^{2}}=x^{-2}$. Maka $\\int x^{-2}dx=\\frac{x^{-1}}{-1}=-\\frac{1}{x}$."
                    },
                    {
                        question: "Tentukan $\\int \\frac{x^{3}+2x}{x}\\,dx$.",
                        options: ["$\\frac{x^{3}}{3} + 2 x + C$", "$\\frac{x^{4}}{4} + x^{2} + C$", "$\\frac{x^{3}}{3} + 2 + C$", "$3 x^{2} + 2 + C$"],
                        answer: 0,
                        explanation: "Sederhanakan dulu: $\\frac{x^{3}+2x}{x}=x^{2}+2$. Maka $\\int(x^{2}+2)dx=\\frac{x^{3}}{3}+2x+C$."
                    },
                    {
                        question: "Tentukan $\\int (2x+1)^{2}\\,dx$.",
                        options: ["$\\frac{(2x+1)^{3}}{3} + C$", "$4x^{2}+4x+1 + C$", "$\\frac{4x^{3}}{3}+x + C$", "$\\frac{4x^{3}}{3}+2x^{2}+x + C$"],
                        answer: 3,
                        explanation: "Jabarkan: $(2x+1)^{2}=4x^{2}+4x+1$. Maka $\\int=\\frac{4x^{3}}{3}+2x^{2}+x+C$."
                    },
                    {
                        question: "Diketahui $F'(x)=6x^{2}-2x$ dan $F(1)=5$. Tentukan $F(x)$.",
                        options: ["$2x^{3}-x^{2}+5$", "$2x^{3}-x^{2}+4$", "$2x^{3}-x^{2}+3$", "$2x^{3}-x^{2}$"],
                        answer: 1,
                        explanation: "$F(x)=2x^{3}-x^{2}+C$. Dari $F(1)=2-1+C=5$ diperoleh $C=4$."
                    }
                ]
            },

            {
                id: "i-area",
                title: "The Area Puzzle",
                eyebrow: "INTEGRAL KINGDOM / MAIN QUEST 02",
                subtitle: "Solve puzzles with the area under a curve.",
                desc: "Slide the boundary to match the target area.",
                icon: "🧩",
                startLabel: "I UNDERSTAND — START PUZZLES →",

                lesson: () => String.raw`
                    ${lessonLabel("📖 INTERACTIVE LEARNING")}

                    <h2>Area Under a Curve</h2>

                    <p>
                        Integral tentu menghitung luas daerah di bawah kurva
                        $f(x)$ dari $x=a$ sampai $x=b$.
                    </p>

                    <div class="formula-box">$$\int_{a}^{b} f(x)\,dx=F(b)-F(a)$$<small>dengan F′(x) = f(x)</small></div>

                    <div class="interactive-example">

                        <h3>Try it yourself</h3>

                        <p>Geser batas atas b dan lihat luas di bawah f(x) = x² dari 0 sampai b.</p>

                        <canvas id="lesson-canvas" class="plot-canvas" width="560" height="300"></canvas>

                        <label for="area-demo-slider">
                            Batas atas b: <strong id="area-demo-b">1.5</strong>
                        </label>

                        <input id="area-demo-slider" type="range"
                            min="0" max="3" step="0.1" value="1.5"
                            oninput="updateAreaDemo(this.value)">

                        <p>
                            Luas = b³/3 = <strong id="area-demo-value">1.13</strong>
                        </p>

                    </div>

                    <p>
                        Pada beberapa puzzle, batas bawahnya bukan 0. Tetap gunakan
                        $F(b)-F(a)$ dengan $a$ sebagai batas bawah yang diberikan.
                        Luas di bawah kurva yang nilainya positif selalu bertambah saat $b$ membesar,
                        jadi hanya ada satu $b$ yang tepat.
                    </p>

                    <div class="lesson-tip">💡 <strong>Puzzle tip:</strong> Tulis rumus luas terlebih dahulu, misalnya $F(b)-F(a)$, lalu cari $b$ yang membuat luasnya sama dengan target. Gunakan nilai Luas yang ditampilkan untuk memeriksa tebakanmu.</div>
                `,

                onRender: () => updateAreaDemo(1.5),

                questions: [
                    {
                        type: "area",
                        question: "Geser batas atas $b$ sampai luas daerah di bawah kurva $y=2$ dari $x=0$ sampai $x=b$ sama dengan 10.",
                        fn: () => 2,
                        F: x => 2 * x,
                        target: 10,
                        answer: 5,
                        max: 6,
                        explanation: "Luas $=2b$. Agar sama dengan 10, $b=5$."
                    },
                    {
                        type: "area",
                        question: "Geser batas atas $b$ sampai luas daerah di bawah kurva $y=x$ dari $x=0$ sampai $x=b$ sama dengan 8.",
                        fn: x => x,
                        F: x => x * x / 2,
                        target: 8,
                        answer: 4,
                        max: 6,
                        explanation: "Luas $=\\frac{b^{2}}{2}$. Agar sama dengan 8, $b^{2}=16$ sehingga $b=4$."
                    },
                    {
                        type: "area",
                        question: "Geser batas atas $b$ sampai luas daerah di bawah kurva $y=x^{2}$ dari $x=0$ sampai $x=b$ sama dengan 9.",
                        fn: x => x * x,
                        F: x => x * x * x / 3,
                        target: 9,
                        answer: 3,
                        max: 4,
                        explanation: "Luas $=\\frac{b^{3}}{3}$. Agar sama dengan 9, $b^{3}=27$ sehingga $b=3$."
                    },
                    {
                        type: "area",
                        question: "Geser batas atas $b$ sampai luas daerah di bawah kurva $y=2x+1$ dari $x=0$ sampai $x=b$ sama dengan 12.",
                        fn: x => 2 * x + 1,
                        F: x => x * x + x,
                        target: 12,
                        answer: 3,
                        max: 5,
                        explanation: "Luas $=b^{2}+b$. Agar sama dengan 12, $b^{2}+b-12=0$, yaitu $(b+4)(b-3)=0$ sehingga $b=3$."
                    },
                    {
                        type: "area",
                        question: "Geser batas atas $b$ sampai luas daerah di bawah kurva $y=3x^{2}$ dari $x=0$ sampai $x=b$ sama dengan 8.",
                        fn: x => 3 * x * x,
                        F: x => x * x * x,
                        target: 8,
                        answer: 2,
                        max: 4,
                        explanation: "Luas $=b^{3}$. Agar sama dengan 8, $b=2$."
                    },
                    {
                        type: "area",
                        question: "Geser batas atas $b$ sampai luas daerah di bawah kurva $y=x^{2}+1$ dari $x=0$ sampai $x=b$ sama dengan 12.",
                        fn: x => x * x + 1,
                        F: x => x * x * x / 3 + x,
                        target: 12,
                        answer: 3,
                        max: 4,
                        explanation: "Luas $=\\frac{b^{3}}{3}+b$. Untuk $b=3$: $9+3=12$."
                    },
                    {
                        type: "area",
                        question: "Geser batas atas $b$ sampai luas daerah di bawah kurva $y=2x$ dari $x=1$ sampai $x=b$ sama dengan 15.",
                        fn: x => 2 * x,
                        F: x => x * x,
                        a: 1,
                        target: 15,
                        answer: 4,
                        max: 5,
                        explanation: "Luas $=F(b)-F(1)=b^{2}-1$. Agar sama dengan 15, $b^{2}=16$ sehingga $b=4$."
                    },
                    {
                        type: "area",
                        question: "Geser batas atas $b$ sampai luas daerah di bawah kurva $y=x^{2}$ dari $x=1$ sampai $x=b$ sama dengan 21.",
                        fn: x => x * x,
                        F: x => x * x * x / 3,
                        a: 1,
                        target: 21,
                        answer: 4,
                        max: 5,
                        explanation: "Luas $=\\frac{b^{3}-1}{3}$. Agar sama dengan 21, $b^{3}=64$ sehingga $b=4$."
                    },
                    {
                        type: "area",
                        question: "Geser batas atas $b$ sampai luas daerah di bawah kurva $y=3x^{2}+2x$ dari $x=1$ sampai $x=b$ sama dengan 34.",
                        fn: x => 3 * x * x + 2 * x,
                        F: x => x * x * x + x * x,
                        a: 1,
                        target: 34,
                        answer: 3,
                        max: 4,
                        explanation: "$F(x)=x^{3}+x^{2}$, jadi luas $=F(b)-F(1)=b^{3}+b^{2}-2$. Untuk $b=3$: $27+9-2=34$."
                    },
                    {
                        type: "area",
                        question: "Geser batas atas $b$ sampai luas daerah di bawah kurva $y=\\sqrt{x}$ dari $x=0$ sampai $x=b$ sama dengan 18.",
                        fn: x => Math.sqrt(x),
                        F: x => 2 * Math.pow(x, 1.5) / 3,
                        target: 18,
                        answer: 9,
                        max: 12,
                        explanation: "$F(x)=\\frac{2}{3}x^{3/2}$. Luas $=\\frac{2}{3}b^{3/2}=18$ memberi $b^{3/2}=27$, sehingga $b=27^{2/3}=9$."
                    }
                ]
            },

            {
                id: "i-guardian",
                title: "Guardian Challenge",
                eyebrow: "INTEGRAL KINGDOM / FINAL QUEST",
                subtitle: "Face Aurelia and restore the kingdom.",
                desc: "Prove your knowledge in the final trial.",
                icon: "⚔️",
                boss: true,
                startLabel: "FACE THE GUARDIAN →",

                lesson: () => String.raw`
                    ${lessonLabel("⚔ FINAL TRIAL")}

                    <h2>The Crystal Keeper's Test</h2>

                    <p>
                        Aurelia menguji kemampuanmu menghitung integral tentu.
                        Kamu punya 5 bintang.
                    </p>

                    <div class="formula-box">$$\int_{a}^{b} f(x)\,dx=F(b)-F(a)$$<small>Teorema Dasar Kalkulus</small></div>

                    <h3>Perangkat yang perlu kamu ingat</h3>

                    <p>
                        • $\int \sin x\,dx=-\cos x+C$ dan $\int \cos x\,dx=\sin x+C$<br>
                        • $\int e^{kx}\,dx=\dfrac{1}{k}e^{kx}+C$ dan $\int \dfrac{1}{x}\,dx=\ln|x|+C$<br>
                        • <b>Sifat:</b> $\int_{a}^{b}\bigl[c f(x)+g(x)\bigr]dx=c\int_{a}^{b}f\,dx+\int_{a}^{b}g\,dx$ dan
                        $\int_{a}^{c}f\,dx=\int_{a}^{b}f\,dx+\int_{b}^{c}f\,dx$<br>
                        • <b>Substitusi:</b> misalkan $u=g(x)$ sehingga $du=g'(x)\,dx$<br>
                        • <b>Luas antar dua kurva:</b> $\int_{a}^{b}\bigl[f_{\text{atas}}(x)-f_{\text{bawah}}(x)\bigr]dx$,
                        dengan $a,b$ titik potong<br>
                        • <b>Nilai mutlak:</b> pecah integral di titik tempat tanda di dalam $|\;|$ berganti.
                    </p>

                    <div class="example-box">
                        ${lessonLabel("WORKED EXAMPLE")}
                        <h3>Hitung $\int_{0}^{2} x\,dx$</h3>
                        <p><b>Step 1:</b> $F(x)=\dfrac{x^{2}}{2}$.</p>
                        <p><b>Step 2:</b> $F(2)-F(0)=2-0$.</p>
                        <h3 class="answer-text">Answer = 2</h3>
                    </div>

                    <div class="lesson-tip">💡 <strong>Boss tip:</strong> Cari antiturunan F(x) dahulu, lalu hitung F(b) − F(a). Konstanta C tidak diperlukan pada integral tentu.</div>
                `,

                questions: [
                    {
                        question: "Hitung $\\int_{0}^{2} \\left(3 x^{2} + 1\\right)\\,dx$.",
                        options: ["$8$", "$9$", "$10$", "$14$"],
                        answer: 2,
                        explanation: "$F(x)=x^{3}+x$, sehingga $F(2)-F(0)=8+2=10$."
                    },
                    {
                        question: "Hitung $\\int_{1}^{4} \\sqrt{x}\\,dx$.",
                        options: ["$\\frac{14}{3}$", "$\\frac{7}{3}$", "$\\frac{7}{2}$", "$\\frac{16}{3}$"],
                        answer: 0,
                        explanation: "$F(x)=\\frac{2}{3}x^{3/2}$. $F(4)-F(1)=\\frac{2}{3}(8-1)=\\frac{14}{3}$."
                    },
                    {
                        question: "Hitung $\\int_{0}^{\\pi} \\sin x\\,dx$.",
                        options: ["$0$", "$1$", "$-2$", "$2$"],
                        answer: 3,
                        explanation: "$F(x)=-\\cos x$. $F(\\pi)-F(0)=-(-1)-(-1)=2$."
                    },
                    {
                        question: "Hitung $\\int_{0}^{1} e^{2x}\\,dx$.",
                        options: ["$e^{2}-1$", "$\\frac{e^{2}-1}{2}$", "$e-1$", "$\\frac{e^{2}}{2}$"],
                        answer: 1,
                        explanation: "$F(x)=\\frac{1}{2}e^{2x}$. $F(1)-F(0)=\\frac{e^{2}-1}{2}$."
                    },
                    {
                        question: "Hitung $\\int_{1}^{2} \\left(x^{2}+\\frac{1}{x^{2}}\\right)\\,dx$.",
                        options: ["$\\frac{17}{6}$", "$\\frac{11}{6}$", "$\\frac{7}{3}$", "$\\frac{5}{2}$"],
                        answer: 0,
                        explanation: "$F(x)=\\frac{x^{3}}{3}-\\frac{1}{x}$. $F(2)-F(1)=\\left(\\frac{8}{3}-\\frac{1}{2}\\right)-\\left(\\frac{1}{3}-1\\right)=\\frac{17}{6}$."
                    },
                    {
                        question: "Hitung $\\int_{0}^{1} 2x\\,(x^{2}+1)^{3}\\,dx$.",
                        options: ["$\\frac{15}{2}$", "$4$", "$\\frac{15}{4}$", "$15$"],
                        answer: 2,
                        explanation: "Misalkan $u=x^{2}+1$, $du=2x\\,dx$. Maka $\\int u^{3}du=\\frac{u^{4}}{4}$ dan hasilnya $\\frac{2^{4}-1^{4}}{4}=\\frac{15}{4}$."
                    },
                    {
                        question: "Hitung $\\int_{1}^{e^{2}} \\frac{3}{x}\\,dx$.",
                        options: ["$3$", "$6$", "$2$", "$e^{2}$"],
                        answer: 1,
                        explanation: "$F(x)=3\\ln x$. $F(e^{2})-F(1)=3(2)-3(0)=6$."
                    },
                    {
                        question: "Diketahui $\\int_{0}^{5}f(x)\\,dx=8$ dan $\\int_{3}^{5}f(x)\\,dx=3$. Hitung $\\int_{0}^{3}\\bigl(2f(x)+1\\bigr)dx$.",
                        options: ["$5$", "$11$", "$16$", "$13$"],
                        answer: 3,
                        explanation: "$\\int_{0}^{3}f(x)dx=8-3=5$. Maka $\\int_{0}^{3}(2f(x)+1)dx=2(5)+\\int_{0}^{3}1\\,dx=10+3=13$."
                    },
                    {
                        question: "Hitung luas daerah yang dibatasi oleh kurva $y=x^{2}$ dan garis $y=2x$.",
                        options: ["$\\frac{4}{3}$", "$\\frac{8}{3}$", "$4$", "$2$"],
                        answer: 0,
                        explanation: "Titik potong: $x^{2}=2x$ memberi $x=0$ dan $x=2$. Luas $=\\int_{0}^{2}(2x-x^{2})dx=\\left[x^{2}-\\frac{x^{3}}{3}\\right]_{0}^{2}=4-\\frac{8}{3}=\\frac{4}{3}$."
                    },
                    {
                        question: "Hitung $\\int_{0}^{2}|x-1|\\,dx$.",
                        options: ["$0$", "$2$", "$1$", "$\\frac{1}{2}$"],
                        answer: 2,
                        explanation: "Pecah di $x=1$: $\\int_{0}^{1}(1-x)dx+\\int_{1}^{2}(x-1)dx=\\frac{1}{2}+\\frac{1}{2}=1$."
                    }
                ]
            }
        ]
    }
};


// =============================================
// 5. GAME STATE
// =============================================

let currentWorld = "limit";
let currentQuestId = null;
let session = null;
let pendingReward = 0;
let resultMode = "back";


// =============================================
// 6. PROGRESS HELPERS
// =============================================

const isQuestDone = id => gameData.completedQuests.includes(id);

function isWorldComplete(worldId) {
    return WORLDS[worldId].quests.every(quest => isQuestDone(quest.id));
}

function isWorldUnlocked(worldId) {
    const index = WORLD_ORDER.indexOf(worldId);
    return index === 0 || isWorldComplete(WORLD_ORDER[index - 1]);
}

function isQuestUnlocked(worldId, questIndex) {
    if (!isWorldUnlocked(worldId)) return false;
    if (questIndex === 0) return true;
    return isQuestDone(WORLDS[worldId].quests[questIndex - 1].id);
}

function getQuest(questId) {
    return WORLDS[currentWorld].quests.find(quest => quest.id === questId);
}

function refreshXP() {

    const level = Math.min(
        LEVEL_TITLES.length,
        Math.floor(gameData.xp / XP_PER_LEVEL) + 1
    );

    document.querySelectorAll(".xp-display").forEach(element => {
        element.textContent = `⭐ ${gameData.xp} XP`;
    });

    document.querySelectorAll(".level-display").forEach(element => {
        element.textContent = `LV ${level}: ${LEVEL_TITLES[level - 1]}`;
    });

    const learningXP = $("learning-xp");
    if (learningXP) learningXP.textContent = gameData.xp;
}


// =============================================
// 7. SCREEN, MODAL, AND TOAST
// =============================================

function showScreen(screenId) {

    const target = $(screenId);

    if (!target) {
        console.error("Screen tidak ditemukan:", screenId);
        return false;
    }

    document.querySelectorAll(".screen").forEach(screen => {
        screen.classList.remove("active");
    });

    target.classList.add("active");

    if (screenId === "world-map") renderWorldMap();
    if (screenId === "quest-screen") renderQuestScreen();

    refreshXP();

    // Lenis (jika aktif) menahan scroll native, jadi reset lewat Lenis
    if (window.__lenis) window.__lenis.scrollTo(0, { immediate: true, force: true });
    else window.scrollTo(0, 0);

    window.dispatchEvent(new CustomEvent("screenchange", { detail: { screenId } }));

    return true;
}

function showMessage(title, text, buttonLabel = "CONTINUE") {
    $("message-title").textContent = title;
    $("message-text").textContent = text;
    $("message-button").textContent = buttonLabel;
    $("message-modal").classList.add("show");
}

function closeMessage() {
    $("message-modal").classList.remove("show");
}

let toastTimer = null;

function showToast(text) {

    const toast = $("toast");

    toast.textContent = text;
    toast.classList.add("show");

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 3200);
}

document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        closeGuide();
        closeMessage();
    }
});


// =============================================
// 8. MAIN MENU
// =============================================

function startGame() {
    showScreen("world-map");
}

function goHome() {
    showScreen("main-menu");
}

function showGuide() {
    $("guide-modal").classList.add("show");
}

function closeGuide() {
    $("guide-modal").classList.remove("show");
}

function resetProgress() {

    const sure = confirm(
        "Reset semua progres? XP dan quest yang sudah selesai akan dihapus."
    );

    if (!sure) return;

    gameData.xp = 0;
    gameData.completedQuests = [];

    storageRemove(STORAGE_KEYS.xp);
    storageRemove(STORAGE_KEYS.quests);

    refreshXP();
    showToast("Progres berhasil direset.");
}


// =============================================
// 9. WORLD MAP
// =============================================

function renderWorldMap() {

    const grid = $("world-grid");

    grid.innerHTML = "";

    WORLD_ORDER.forEach((worldId, index) => {

        const world = WORLDS[worldId];
        const unlocked = isWorldUnlocked(worldId);
        const complete = isWorldComplete(worldId);
        const doneCount = world.quests.filter(q => isQuestDone(q.id)).length;

        const status = complete
            ? `✓ COMPLETED · ${doneCount}/${world.quests.length} QUESTS`
            : unlocked
                ? `AVAILABLE · ${doneCount}/${world.quests.length} QUESTS`
                : "<b>LOCKED !</b>";

        const buttonLabel = complete
            ? "REVISIT WORLD →"
            : unlocked
                ? "EXPLORE WORLD →"
                : `COMPLETE WORLD #${index} FIRST`;

        const card = document.createElement("article");

        card.className = `world-card ${world.theme}`;

        card.innerHTML = `
            <div class="world-number">${world.number}</div>
            <div class="world-icon">${world.icon}</div>
            <h2>${world.title}</h2>
            <p>${world.description}</p>
            <span class="world-status ${complete ? "done" : unlocked ? "" : "locked"}">${status}</span>
            <button type="button" ${unlocked ? "" : "disabled"}>${buttonLabel}</button>
        `;

        card.querySelector("button").addEventListener(
            "click",
            () => selectWorld(worldId)
        );

        grid.appendChild(card);
    });
}

function selectWorld(worldId) {

    if (!WORLDS[worldId]) return;

    if (!isWorldUnlocked(worldId)) {
        showToast("Selesaikan dunia sebelumnya terlebih dahulu.");
        return;
    }

    currentWorld = worldId;

    showScreen("quest-screen");
}

function backToMap() {
    showScreen("world-map");
}

function backToQuest() {

    // batalkan layar gagal otomatis jika pemain keluar lebih dulu
    if (session) clearTimeout(session.failTimer);

    showScreen("quest-screen");
}


// =============================================
// 10. QUEST SCREEN AND JOURNAL
// =============================================

function renderQuestScreen() {

    const world = WORLDS[currentWorld];

    $("quest-world").textContent = world.number;
    $("quest-title").textContent = world.title;
    $("quest-description").textContent = world.description;
    $("npc-name").textContent = world.npc;
    $("npc-avatar").textContent = world.avatar;
    $("npc-role").textContent = world.role;
    $("npc-dialogue").textContent =
        isWorldComplete(currentWorld) ? world.victory : world.dialogue;

    renderQuestJournal();
}

function renderQuestJournal() {

    const world = WORLDS[currentWorld];
    const list = $("quest-list");

    list.innerHTML = "";

    world.quests.forEach((quest, index) => {

        const done = isQuestDone(quest.id);
        const unlocked = isQuestUnlocked(currentWorld, index);
        const state = done ? "done" : unlocked ? "available" : "locked";

        const tag = index === world.quests.length - 1
            ? "FINAL QUEST"
            : `MAIN QUEST 0${index + 1}`;

        const maxXP = quest.questions.length * 100 + PERFECT_BONUS;

        const status = done
            ? "✓ COMPLETED · TAP TO REPLAY"
            : unlocked
                ? `AVAILABLE · UP TO ${maxXP} XP`
                : "🔒 LOCKED";

        const icon = done ? "✅" : unlocked ? quest.icon : "🔒";

        const item = document.createElement("div");

        item.className = `quest-item ${state}`;

        item.innerHTML = `
            <div>
                <span class="quest-tag">${tag}</span>
                <h3>${quest.title}</h3>
                <p>${quest.desc}</p>
                <small>${status}</small>
            </div>
            <span>${icon}</span>
        `;

        if (unlocked) {

            item.tabIndex = 0;
            item.setAttribute("role", "button");

            item.addEventListener("click", () => startQuest(quest.id));

            item.addEventListener("keydown", event => {
                if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    startQuest(quest.id);
                }
            });
        }

        list.appendChild(item);
    });


    const button = $("quest-action-button");
    const nextIndex = world.quests.findIndex(q => !isQuestDone(q.id));

    if (nextIndex === -1) {

        button.textContent = "WORLD COMPLETED — BACK TO MAP →";
        button.onclick = backToMap;

    } else {

        const nextQuest = world.quests[nextIndex];

        button.textContent = nextQuest.boss
            ? "CHALLENGE THE GUARDIAN →"
            : nextIndex === 0
                ? "BEGIN FIRST QUEST →"
                : "CONTINUE TO NEXT QUEST →";

        button.onclick = () => startQuest(nextQuest.id);
    }
}


// =============================================
// 11. START QUEST (LEARNING SCREEN)
// =============================================

function startQuest(questId) {

    const world = WORLDS[currentWorld];
    const index = world.quests.findIndex(q => q.id === questId);

    if (index < 0) return;

    if (!isQuestUnlocked(currentWorld, index)) {
        showToast("Selesaikan quest sebelumnya terlebih dahulu.");
        return;
    }

    const quest = world.quests[index];

    currentQuestId = quest.id;

    $("lesson-eyebrow").textContent = quest.eyebrow;
    $("lesson-title").textContent = quest.title.toUpperCase();
    $("lesson-subtitle").textContent = quest.subtitle;
    $("lesson-content").innerHTML = mathifyHTML(quest.lesson());
    $("lesson-start-btn").textContent = quest.startLabel;

    showScreen("learning-screen");

    if (quest.onRender) quest.onRender();
}


// =============================================
// 12. INTERACTIVE LESSON DEMOS
// =============================================

function updateApproachDemo(value) {

    const x = Number(value);

    const xOutput = $("approach-x-value");
    const yOutput = $("approach-y-value");

    if (xOutput) xOutput.textContent = x.toFixed(2);
    if (yOutput) yOutput.textContent = (x * x).toFixed(4);

    drawPlot($("lesson-canvas"), {
        xmin: 0.5, xmax: 3.5, ymin: -0.5, ymax: 12.5,
        curves: [{ fn: t => t * t, color: COLORS.gold }],
        points: [
            { x: 2, y: 4, color: COLORS.green, hollow: true },
            { x: x, y: x * x, color: COLORS.red }
        ]
    });
}

function updateTangentDemo(value) {

    const x = Number(value);
    const y = x * x;
    const slope = 2 * x;

    if ($("tan-x")) $("tan-x").textContent = x.toFixed(1);
    if ($("tan-y")) $("tan-y").textContent = y.toFixed(2);
    if ($("tan-slope")) $("tan-slope").textContent = slope.toFixed(1);

    drawPlot($("lesson-canvas"), {
        xmin: -3, xmax: 3, ymin: -1, ymax: 10,
        curves: [{ fn: t => t * t, color: COLORS.gold }],
        tangent: { x0: x, y0: y, slope: slope, color: COLORS.red },
        points: [{ x: x, y: y, color: COLORS.red }]
    });
}

function updateAreaDemo(value) {

    const b = Number(value);
    const area = b * b * b / 3;

    if ($("area-demo-b")) $("area-demo-b").textContent = b.toFixed(1);
    if ($("area-demo-value")) $("area-demo-value").textContent = area.toFixed(2);

    drawPlot($("lesson-canvas"), {
        xmin: 0, xmax: 3, ymin: -0.5, ymax: 9.5,
        curves: [{ fn: t => t * t, color: COLORS.gold }],
        shade: { fn: t => t * t, a: 0, b: b, color: "#77dba255" },
        points: b > 0 ? [{ x: b, y: b * b, color: COLORS.green }] : []
    });
}


// =============================================
// 13. QUIZ ENGINE
// =============================================

function beginQuiz() {

    const world = WORLDS[currentWorld];
    const quest = getQuest(currentQuestId);

    if (!quest) return;

    session = {
        quest: quest,
        index: 0,
        correct: 0,
        wrong: 0,
        stars: MAX_STARS,
        answered: false,
        failed: false,
        finished: false,
        failTimer: null
    };

    $("quiz-card").classList.remove("star-hit");
    renderStars();

    $("quiz-title").textContent = quest.boss
        ? "GUARDIAN BATTLE"
        : quest.title.toUpperCase() + " TRIAL";

    $("quiz-eyebrow").textContent = quest.boss ? "FINAL BOSS" : world.trial;
    $("quiz-world-label").textContent = `⚔ ${world.challenge}`;
    $("boss-name").textContent = `👑 ${world.npc.toUpperCase()}`;

    renderQuestion();

    showScreen("quiz-screen");
}

function leaveQuiz() {

    const sure = confirm(
        "Progres kuis ini akan hilang. Keluar dari tantangan?"
    );

    if (sure) backToQuest();
}

function updateBossUI() {

    const panel = $("boss-panel");
    const quest = session.quest;

    panel.hidden = !quest.boss;

    if (!quest.boss) return;

    const total = quest.questions.length;

    $("boss-hp-fill").style.width =
        `${100 - (session.correct / total) * 100}%`;

}

// ---- Sistem 5 bintang ----

function starsMarkup(count, extraClass = "") {

    let html = "";

    for (let i = 0; i < MAX_STARS; i++) {
        html += i < count
            ? `<span class="star ${extraClass}">★</span>`
            : `<span class="star lost ${extraClass}">☆</span>`;
    }

    return html;
}

function renderStars() {

    const box = $("quiz-stars");

    box.innerHTML = "";

    for (let i = 0; i < MAX_STARS; i++) {

        const star = document.createElement("span");
        const alive = i < session.stars;

        star.className = alive ? "star" : "star lost";
        star.textContent = alive ? "★" : "☆";

        box.appendChild(star);
    }

    box.setAttribute(
        "aria-label",
        `${session.stars} dari ${MAX_STARS} bintang tersisa`
    );
}

let starAudioCtx = null;

function playStarBreakSound() {
    try {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return;

        if (!starAudioCtx) starAudioCtx = new AudioContextClass();
        if (starAudioCtx.state === "suspended") starAudioCtx.resume();

        const now = starAudioCtx.currentTime;

        // Master volume agar suara pecahnya jelas tapi tidak terlalu berisik
        const masterGain = starAudioCtx.createGain();
        masterGain.gain.setValueAtTime(0.22, now);
        masterGain.connect(starAudioCtx.destination);

        // 1. Suara hentakan awal ("KRAK" saat bintang mulai retak)
        const impactOsc = starAudioCtx.createOscillator();
        const impactGain = starAudioCtx.createGain();
        impactOsc.type = "triangle";
        impactOsc.frequency.setValueAtTime(220, now);
        impactOsc.frequency.exponentialRampToValueAtTime(55, now + 0.06);

        impactGain.gain.setValueAtTime(0.45, now);
        impactGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

        impactOsc.connect(impactGain);
        impactGain.connect(masterGain);
        impactOsc.start(now);
        impactOsc.stop(now + 0.065);

        // 2. Suara retakan & gesekan pecahan kasar (High-pass noise putus-putus)
        const duration = 0.24;
        const bufferSize = Math.floor(starAudioCtx.sampleRate * duration);
        const buffer = starAudioCtx.createBuffer(1, bufferSize, starAudioCtx.sampleRate);
        const data = buffer.getChannelData(0);

        for (let i = 0; i < bufferSize; i++) {
            const t = i / bufferSize;
            // Buat pola retakan beruntun (crackle) yang cepat memudar
            const crackle = Math.random() > 0.35 ? (Math.random() * 2 - 1) : 0;
            data[i] = crackle * Math.pow(1 - t, 2.2);
        }

        const noise = starAudioCtx.createBufferSource();
        noise.buffer = buffer;

        const highpass = starAudioCtx.createBiquadFilter();
        highpass.type = "highpass";
        highpass.frequency.setValueAtTime(2600, now);

        const noiseGain = starAudioCtx.createGain();
        noiseGain.gain.setValueAtTime(0.65, now);
        noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

        noise.connect(highpass);
        highpass.connect(noiseGain);
        noiseGain.connect(masterGain);
        noise.start(now);

        // 3. Denting 12 serpihan kristal kecil yang berjatuhan secara acak
        const shardCount = 12;
        for (let i = 0; i < shardCount; i++) {
            // Waktu jatuh tiap serpihan menyebar dari 0.01s sampai 0.22s
            const delay = 0.01 + Math.random() * 0.21;
            const start = now + delay;
            const shardDur = 0.025 + Math.random() * 0.045;

            const osc = starAudioCtx.createOscillator();
            const gain = starAudioCtx.createGain();

            // Frekuensi tinggi acak (2500 Hz - 6800 Hz) khas pecahan kaca kecil
            const freq = 2500 + Math.random() * 4300;
            osc.type = i % 2 === 0 ? "triangle" : "sine";
            osc.frequency.setValueAtTime(freq, start);
            osc.frequency.exponentialRampToValueAtTime(freq * 0.85, start + shardDur);

            // Serpihan awal lebih keras, serpihan akhir makin pelan
            const vol = (0.28 * (1 - delay / 0.25)) + 0.04;
            gain.gain.setValueAtTime(vol, start);
            gain.gain.exponentialRampToValueAtTime(0.0008, start + shardDur);

            osc.connect(gain);
            gain.connect(masterGain);

            osc.start(start);
            osc.stop(start + shardDur + 0.005);
        }
    } catch (error) {
        // Abaikan jika browser tidak mendukung audio
    }
}

// Dipanggil tepat satu kali per jawaban salah (dijaga oleh session.answered).
function loseStar() {

    if (session.stars <= 0) return;

    session.stars--;
    session.wrong++;

    playStarBreakSound();

    const box = $("quiz-stars");
    const star = Array.from(box.children)[session.stars];

    if (star) {
        star.className = "star lost";
        star.textContent = "☆";

        // Belahan kiri dan kanan bintang yang terpisah dan jatuh
        const leftShard = document.createElement("span");
        leftShard.className = "star-shard left";
        leftShard.textContent = "★";

        const rightShard = document.createElement("span");
        rightShard.className = "star-shard right";
        rightShard.textContent = "★";

        star.append(leftShard, rightShard);

        // 4 titik serpihan kecil yang memencar
        [
            { dx: "-14px", dy: "-12px" },
            { dx: "14px",  dy: "-10px" },
            { dx: "-10px", dy: "14px"  },
            { dx: "12px",  dy: "14px"  }
        ].forEach(({ dx, dy }) => {
            const spark = document.createElement("span");
            spark.className = "star-spark";
            spark.style.setProperty("--dx", dx);
            spark.style.setProperty("--dy", dy);
            star.appendChild(spark);
        });

        // Hapus elemen pecahan dari DOM setelah animasi selesai
        setTimeout(() => {
            leftShard.remove();
            rightShard.remove();
            star.querySelectorAll(".star-spark").forEach(el => el.remove());
        }, 800);
    }

    box.setAttribute(
        "aria-label",
        `${session.stars} dari ${MAX_STARS} bintang tersisa`
    );

    // kilatan merah pada kartu soal
    const card = $("quiz-card");
    card.classList.remove("star-hit");
    void card.offsetWidth;
    card.classList.add("star-hit");

    if (session.stars <= 0) session.failed = true;
}


function renderQuestion() {

    const quest = session.quest;
    const total = quest.questions.length;
    const question = quest.questions[session.index];

    session.answered = false;

    $("question-number").textContent =
        `QUESTION ${session.index + 1} / ${total}`;

    $("quiz-score").textContent = `⭐ ${session.correct * 100} XP`;

    $("quiz-progress-bar").style.width =
        `${(session.index / total) * 100}%`;

    $("question-text").innerHTML = richText(question.question);

    const feedback = $("quiz-feedback");
    feedback.textContent = "";
    feedback.className = "";

    $("question-visual").innerHTML = "";

    const options = $("answer-options");
    options.innerHTML = "";
    options.className = "answer-options";

    if (question.type === "graph") {
        renderGraphQuestion(question);
    } else if (question.type === "area") {
        renderAreaQuestion(question);
    } else {
        renderChoiceQuestion(question);
    }

    const nextButton = $("next-question");

    nextButton.disabled = true;
    nextButton.textContent =
        session.index === total - 1
            ? "FINISH QUEST →"
            : "NEXT QUESTION →";

    updateBossUI();

    window.dispatchEvent(new CustomEvent("questionrender"));
}


// ---- Pilihan ganda ----

function renderChoiceQuestion(question) {

    const container = $("answer-options");

    const options = shuffled(
        question.options.map((text, index) => ({
            text: text,
            correct: index === question.answer
        }))
    );

    options.forEach((option, index) => {

        const button = document.createElement("button");

        button.type = "button";
        button.className = "answer-option";
        button.dataset.correct = String(option.correct);
        button.innerHTML =
            `<span class="opt-letter">${letter(index)}.</span>` +
            `<span class="opt-body">${richText(option.text)}</span>`;

        button.addEventListener("click", () => {
            chooseOption(button, option.correct, question.explanation);
        });

        container.appendChild(button);
    });
}


// ---- Tebak grafik turunan ----

function renderGraphQuestion(question) {

    const visual = $("question-visual");

    visual.innerHTML =
        `<canvas id="question-canvas" class="plot-canvas" width="560" height="300"></canvas>`;

    drawPlot($("question-canvas"), {
        xmin: question.xmin,
        xmax: question.xmax,
        gridStep: question.gridStep,
        curves: [{ fn: question.fn, color: COLORS.gold }]
    });

    const container = $("answer-options");

    container.classList.add("graph-options");

    const options = shuffled(
        question.options.map((option, index) => ({
            fn: option.fn,
            correct: index === question.answer
        }))
    );

    options.forEach((option, index) => {

        const button = document.createElement("button");

        button.type = "button";
        button.className = "answer-option graph-option";
        button.dataset.correct = String(option.correct);
        button.setAttribute("aria-label", `Grafik pilihan ${letter(index)}`);

        button.innerHTML = `
            <span class="graph-letter">${letter(index)}</span>
            <canvas class="plot-canvas" width="280" height="180"></canvas>
        `;

        drawPlot(button.querySelector("canvas"), {
            xmin: question.xmin,
            xmax: question.xmax,
            gridStep: question.gridStep,
            compact: true,
            curves: [{ fn: option.fn, color: COLORS.green }]
        });

        button.addEventListener("click", () => {
            chooseOption(button, option.correct, question.explanation);
        });

        container.appendChild(button);
    });
}


// ---- Puzzle luas (integral) ----

function renderAreaQuestion(question) {

    // batas bawah (a) opsional; default 0
    const lo = question.a || 0;

    $("question-visual").innerHTML = `
        <canvas id="question-canvas" class="plot-canvas" width="560" height="300"></canvas>

        <div class="area-controls">

            <label for="area-slider">
                Batas atas ${renderTex("b")}: <strong id="area-b">${lo.toFixed(1)}</strong>
            </label>

            <input id="area-slider" type="range"
                min="${lo}" max="${question.max}" step="0.1" value="${lo}">

            <p>
                Luas daerah = <strong id="area-value">0.00</strong>
                &nbsp;·&nbsp; Target: <strong>${question.target}</strong>
            </p>

            <button type="button" id="area-submit" class="primary-btn">
                SUBMIT ANSWER
            </button>

        </div>
    `;

    const slider = $("area-slider");

    const update = () => {

        const b = Number(slider.value);

        $("area-b").textContent = b.toFixed(1);
        $("area-value").textContent =
            (question.F(b) - question.F(lo)).toFixed(2);

        drawPlot($("question-canvas"), {
            xmin: 0,
            xmax: question.max,
            curves: [{ fn: question.fn, color: COLORS.gold }],
            shade: { fn: question.fn, a: lo, b: b, color: "#77dba255" },
            points: b > 0
                ? [{ x: b, y: question.fn(b), color: COLORS.green }]
                : []
        });
    };

    slider.addEventListener("input", update);

    update();

    $("area-submit").addEventListener("click", () => {

        if (session.answered) return;

        const b = Number(slider.value);
        const correct = Math.abs(b - question.answer) < 0.051;

        slider.disabled = true;
        $("area-submit").disabled = true;

        resolveAnswer(correct, question.explanation);
    });
}


// ---- Penilaian jawaban ----

function chooseOption(selected, isCorrect, explanation) {

    if (session.answered) return;

    document.querySelectorAll(".answer-option").forEach(button => {

        button.disabled = true;

        if (button.dataset.correct === "true") {
            button.classList.add("correct");
        }
    });

    if (!isCorrect) selected.classList.add("wrong");

    resolveAnswer(isCorrect, explanation);
}

function resolveAnswer(isCorrect, explanation) {

    if (session.answered) return;

    session.answered = true;

    const quest = session.quest;
    const feedback = $("quiz-feedback");

    if (isCorrect) {

        session.correct++;

        feedback.innerHTML = `✓ Correct answer! ${richText(explanation)}`;
        feedback.className = "good";

    } else {

        feedback.className = "bad";

        loseStar();

        feedback.innerHTML =
            `✗ Not quite! <span class="star-loss-note">−1 ★ · ${session.stars} tersisa</span> ` +
            richText(explanation);
    }

    $("quiz-score").textContent = `⭐ ${session.correct * 100} XP`;

    updateBossUI();

    const nextButton = $("next-question");

    nextButton.disabled = false;

    if (session.failed) {

        nextButton.textContent = "SEE RESULT →";

        // Level gagal seketika: tidak ada soal lagi. Layar gagal muncul
        // otomatis setelah animasi bintang terakhir pecah.
        const thisSession = session;

        session.failTimer = setTimeout(() => {
            if (session === thisSession) finishQuiz();
        }, FAIL_DELAY);
    }
}

function finishQuiz() {

    if (!session || session.finished) return;

    session.finished = true;
    clearTimeout(session.failTimer);

    showResult();
}

function nextQuestion() {

    if (!session || !session.answered || session.finished) return;

    const total = session.quest.questions.length;

    if (session.failed || session.index >= total - 1) {
        finishQuiz();
    } else {
        session.index++;
        renderQuestion();
    }
}


// =============================================
// 14. RESULT AND REWARD
// =============================================

function showResult() {

    const quest = session.quest;
    const total = quest.questions.length;
    const correct = session.correct;
    const wrong = session.wrong;

    // Level selesai hanya jika semua soal terjawab dan minimal 1 bintang tersisa.
    const passed = !session.failed && session.stars > 0;
    const perfect = passed && correct === total;
    const alreadyDone = isQuestDone(quest.id);

    const score = correct * 100 + (perfect ? PERFECT_BONUS : 0);

    pendingReward = passed && !alreadyDone ? score : 0;

    $("quiz-progress-bar").style.width = "100%";
    $("result-xp").textContent = `${pendingReward} XP`;

    const primary = $("claim-reward-button");

    if (passed) {

        $("result-icon").textContent = "🏆";
        $("result-eyebrow").textContent = "LEVEL COMPLETED";
        $("result-title").textContent =
            perfect ? "PERFECT ADVENTURE!" : "LEVEL COMPLETED!";

        $("result-description").textContent =
            `${correct} dari ${total} pertanyaan berhasil dijawab dengan benar, ${wrong} salah. ` +
            `Kamu menyelesaikan level dengan ${session.stars} bintang tersisa.` +
            (perfect && !alreadyDone ? ` Bonus ${PERFECT_BONUS} XP untuk skor sempurna!` : "") +
            (alreadyDone ? " Reward quest ini sudah pernah diklaim." : "");

        resultMode = alreadyDone ? "back" : "claim";

        primary.textContent = alreadyDone
            ? "BACK TO QUEST →"
            : "CLAIM REWARD →";

        $("result-back-button").textContent = "← BACK TO QUEST";

    } else {

        const answered = correct + wrong;

        $("result-icon").textContent = "💔";
        $("result-eyebrow").textContent = "GAME OVER";
        $("result-title").textContent = "LEVEL FAILED";

        $("result-description").textContent =
            `Kelima bintangmu telah habis. Kamu menjawab ${answered} dari ${total} soal ` +
            `(${correct} benar, ${wrong} salah) sebelum level berakhir. ` +
            `Coba lagi dari soal pertama dengan 5 bintang baru.`;

        resultMode = "retry";

        primary.textContent = "RETRY LEVEL ↻";

        $("result-back-button").textContent = "← BACK TO LEVEL SELECTION";
    }

    // Ringkasan bintang, jawaban benar/salah, dan skor
    $("result-stars").innerHTML = starsMarkup(session.stars);
    $("result-stars").setAttribute(
        "aria-label",
        `${session.stars} dari ${MAX_STARS} bintang tersisa`
    );

    $("result-breakdown").textContent =
        `Benar: ${correct}  ·  Salah: ${wrong}  ·  Skor: ${score} XP`;

    // Replay quest yang sudah selesai: tombol utama sudah "BACK TO QUEST",
    // jadi tombol kembali kedua disembunyikan agar tidak dobel.
    $("result-back-button").style.display =
        resultMode === "back" ? "none" : "";

    showScreen("result-screen");
}

function resultPrimary() {

    if (resultMode === "claim") claimQuestReward();
    else if (resultMode === "retry") beginQuiz();
    else backToQuest();
}

function claimQuestReward() {

    if (!session || isQuestDone(currentQuestId)) {
        backToQuest();
        return;
    }

    const reward = pendingReward;

    gameData.xp += reward;
    gameData.completedQuests.push(currentQuestId);

    saveProgress();

    const worldDone = isWorldComplete(currentWorld);

    showScreen("quest-screen");

    if (!worldDone) {
        showToast(`Reward diklaim: +${reward} XP · Total ${gameData.xp} XP`);
        return;
    }

    const world = WORLDS[currentWorld];
    const nextWorldId = WORLD_ORDER[WORLD_ORDER.indexOf(currentWorld) + 1];

    if (nextWorldId) {

        showMessage(
            `${world.icon} ${world.title} RESTORED!`,
            `Kamu mendapat +${reward} XP. ${WORLDS[nextWorldId].title} kini terbuka. Total XP: ${gameData.xp}.`,
            "CONTINUE"
        );

    } else {

        showMessage(
            "🏆 THE WORLD IS RESTORED!",
            `Kamu telah menguasai Limit, Turunan, dan Integral. Total XP: ${gameData.xp}. Selamat, Calculus Master!`,
            "CELEBRATE"
        );
    }
}


// =============================================
// 15. INITIALIZATION
// =============================================

document.addEventListener("DOMContentLoaded", () => {

    saveProgress();
    refreshXP();
    showScreen("main-menu");
});

// =============================================
// 16. HERO SHOWCASE CAROUSEL (6-SECOND CYCLE)
// =============================================
(function initHeroShowcase() {
    const slides = document.querySelectorAll(".hero-slide");
    if (slides.length < 2) return;

    let currentIndex = 0;

    setInterval(() => {
        const currentSlide = slides[currentIndex];
        const nextIndex = (currentIndex + 1) % slides.length;
        const nextSlide = slides[nextIndex];

        // Slide current asset out to the left
        currentSlide.classList.remove("active");
        currentSlide.classList.add("exit-left");

        // Prepare next asset on the right, then slide it into the center
        nextSlide.classList.remove("exit-left");
        void nextSlide.offsetWidth; // force reflow so transition triggers cleanly
        nextSlide.classList.add("active");

        // Clean up exit class after the 0.9s CSS transition finishes
        setTimeout(() => {
            currentSlide.classList.remove("exit-left");
        }, 950);

        currentIndex = nextIndex;
    }, 6000);
})();
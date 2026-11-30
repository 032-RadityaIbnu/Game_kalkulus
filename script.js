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

const XP_PER_LEVEL = 500;
const PERFECT_BONUS = 50;

function shuffled(list) {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

const letter = index => String.fromCharCode(65 + index);

const formula = (main, sub = "") =>
    `<div class="formula-box">${main}${sub ? `<small>${sub}</small>` : ""}</div>`;

const tip = (label, text) =>
    `<div class="lesson-tip">💡 <strong>${label}</strong> ${text}</div>`;

const lessonLabel = text =>
    `<span class="lesson-label">${text}</span>`;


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
        number: "WORLD 01",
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
            "Welcome, adventurer! Our forest has lost its mathematical balance. Master the power of limits to restore it.",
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
                passScore: 2,

                lesson: () => `
                    ${lessonLabel("📖 LEARNING MATERIAL")}

                    <h2>What is a Limit?</h2>

                    <p>
                        Dalam kalkulus, limit merupakan nilai yang
                        didekati oleh suatu fungsi ketika variabel
                        mendekati nilai tertentu.
                    </p>

                    ${formula("lim f(x) = L", "x → a")}

                    <h3>Understanding the Concept</h3>

                    <p>
                        Bayangkan kamu berjalan menuju sebuah pohon.
                        Semakin dekat kamu dengan pohon tersebut,
                        semakin kecil jarakmu.
                    </p>

                    <div class="example-box">
                        ${lessonLabel("WORKED EXAMPLE")}
                        <h3>Find the value of:</h3>
                        ${formula("lim (x + 3)", "x → 2")}
                        <p><b>Step 1:</b> Substitusikan x = 2.</p>
                        <p><b>Step 2:</b> Hitung 2 + 3.</p>
                        <h3 class="answer-text">Answer = 5</h3>
                    </div>

                    ${tip("Remember:", "Jika fungsi kontinu pada titik tersebut, kita dapat menghitung limit dengan substitusi langsung.")}
                `,

                questions: [
                    {
                        question: "Tentukan nilai lim (x + 3) ketika x mendekati 2.",
                        options: ["3", "5", "6", "7"],
                        answer: 1,
                        explanation: "Substitusi langsung: 2 + 3 = 5."
                    },
                    {
                        question: "Berapakah nilai lim (2x + 4) ketika x mendekati 3?",
                        options: ["6", "8", "10", "12"],
                        answer: 2,
                        explanation: "Substitusi x = 3: 2(3) + 4 = 10."
                    },
                    {
                        question: "Tentukan nilai lim (x²) ketika x mendekati 4.",
                        options: ["8", "12", "16", "20"],
                        answer: 2,
                        explanation: "Substitusi x = 4: 4² = 16."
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
                passScore: 2,

                lesson: () => `
                    ${lessonLabel("📖 INTERACTIVE LEARNING")}

                    <h2>Approaching a Point from Both Sides</h2>

                    <p>
                        Limit dapat diamati dari dua arah:
                        ketika x mendekati a dari kiri dan dari kanan.
                        Limit dua sisi ada jika kedua pendekatan
                        menghasilkan nilai yang sama.
                    </p>

                    ${formula("lim f(x) = L", "x → a")}

                    <h3>Example: f(x) = x², when x approaches 2</h3>

                    <div class="table-wrap">
                        <table class="value-table">
                            <thead>
                                <tr>
                                    <th>x dari kiri</th>
                                    <th>f(x) = x²</th>
                                    <th>x dari kanan</th>
                                    <th>f(x) = x²</th>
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
                    </p>

                    <div class="interactive-example">

                        <h3>Try it yourself</h3>

                        <p>Geser nilai x dan lihat titik pada grafik f(x) = x² mendekati titik hijau (2, 4).</p>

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

                    ${tip("Remember:", "Limit kiri harus sama dengan limit kanan agar limit dua sisi ada.")}
                `,

                onRender: () => updateApproachDemo(2.5),

                questions: [
                    {
                        question: "Untuk f(x) = x + 2, berapa nilai f(x) saat x mendekati 3 dari kiri?",
                        options: ["3", "4", "5", "6"],
                        answer: 2,
                        explanation: "Saat x mendekati 3, x + 2 mendekati 5."
                    },
                    {
                        question: "Jika nilai dari kiri dan kanan sama-sama mendekati 7, berapakah limitnya?",
                        options: ["0", "7", "Tidak ada", "14"],
                        answer: 1,
                        explanation: "Limit ada jika limit kiri dan kanan sama. Nilainya 7."
                    },
                    {
                        question: "Untuk f(x) = x², nilai yang didekati saat x mendekati 2 adalah ...",
                        options: ["2", "3", "4", "8"],
                        answer: 2,
                        explanation: "Ketika x mendekati 2, x² mendekati 2² = 4."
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
                passScore: 3,

                lesson: () => `
                    ${lessonLabel("⚔ FINAL TRIAL")}

                    <h2>The Guardian's Test</h2>

                    <p>
                        Eldric menantangmu menggunakan seluruh
                        pengetahuan tentang limit. Kamu punya 3 nyawa.
                    </p>

                    <p>
                        Ingat tiga hal:
                        substitusi langsung untuk fungsi kontinu,
                        faktorisasi untuk bentuk tak tentu 0/0,
                        dan perbandingan limit kiri serta kanan.
                    </p>

                    ${tip("Boss tip:", "Jika substitusi menghasilkan 0/0, jangan langsung menyimpulkan limit tidak ada. Coba sederhanakan bentuk aljabarnya terlebih dahulu.")}
                `,

                questions: [
                    {
                        question: "Hitung lim (x² - 4)/(x - 2) saat x mendekati 2.",
                        options: ["0", "2", "4", "Tidak ada"],
                        answer: 2,
                        explanation: "Faktorkan x² - 4 = (x - 2)(x + 2). Setelah disederhanakan, limitnya 2 + 2 = 4."
                    },
                    {
                        question: "Jika limit kiri = 3 dan limit kanan = 5, maka limit dua sisi ...",
                        options: ["3", "5", "4", "Tidak ada"],
                        answer: 3,
                        explanation: "Limit dua sisi tidak ada karena limit kiri dan kanan berbeda."
                    },
                    {
                        question: "Nilai lim (3x² - 2x + 1) saat x mendekati 2 adalah ...",
                        options: ["5", "7", "9", "13"],
                        answer: 2,
                        explanation: "Substitusi x = 2: 3(4) - 4 + 1 = 9."
                    },
                    {
                        question: "Hitung lim (x² - 9)/(x - 3) saat x mendekati 3.",
                        options: ["0", "3", "6", "Tidak ada"],
                        answer: 2,
                        explanation: "x² - 9 = (x - 3)(x + 3). Setelah disederhanakan, limitnya 3 + 3 = 6."
                    },
                    {
                        question: "Hitung lim (x² + x - 6)/(x - 2) saat x mendekati 2.",
                        options: ["0", "2", "5", "Tidak ada"],
                        answer: 2,
                        explanation: "x² + x - 6 = (x + 3)(x - 2). Setelah disederhanakan, limitnya 2 + 3 = 5."
                    }
                ]
            }
        ]
    },


    // -----------------------------------------
    // WORLD 02 - DERIVATIVE MOUNTAINS
    // -----------------------------------------
    derivative: {
        number: "WORLD 02",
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
                passScore: 2,

                lesson: () => `
                    ${lessonLabel("📖 INTERACTIVE LEARNING")}

                    <h2>What is a Derivative?</h2>

                    <p>
                        Turunan (derivatif) mengukur seberapa cepat nilai
                        suatu fungsi berubah. Secara geometri, turunan di
                        titik x adalah <b>kemiringan garis singgung</b>
                        kurva di titik tersebut.
                    </p>

                    ${formula("f′(x) = lim [f(x + h) − f(x)] / h", "h → 0")}

                    <h3>The Power Rule</h3>

                    ${formula("d/dx ( xⁿ ) = n · xⁿ⁻¹", "turunan konstanta = 0")}

                    <div class="example-box">
                        ${lessonLabel("WORKED EXAMPLE")}
                        <h3>Find the derivative of f(x) = x³ + 2x</h3>
                        <p><b>Step 1:</b> Turunkan x³ menjadi 3x².</p>
                        <p><b>Step 2:</b> Turunkan 2x menjadi 2.</p>
                        <h3 class="answer-text">f′(x) = 3x² + 2</h3>
                    </div>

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

                    ${tip("Remember:", "Turunkan setiap suku satu per satu: pangkat turun menjadi pengali, lalu pangkat dikurangi 1.")}
                `,

                onRender: () => updateTangentDemo(1),

                questions: [
                    {
                        question: "Tentukan turunan dari f(x) = x³.",
                        options: ["x²", "3x²", "3x", "x³/3"],
                        answer: 1,
                        explanation: "Aturan pangkat: d/dx x³ = 3x²."
                    },
                    {
                        question: "Turunan dari f(x) = 5x² adalah ...",
                        options: ["5x", "10x", "10x²", "25x"],
                        answer: 1,
                        explanation: "5 · 2x = 10x."
                    },
                    {
                        question: "Jika f(x) = x² + 3x, berapakah f′(2)?",
                        options: ["4", "5", "7", "10"],
                        answer: 2,
                        explanation: "f′(x) = 2x + 3, sehingga f′(2) = 2(2) + 3 = 7."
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
                passScore: 2,

                lesson: () => `
                    ${lessonLabel("📖 INTERACTIVE LEARNING")}

                    <h2>Reading the Slope of a Graph</h2>

                    <p>
                        Grafik turunan f′(x) menunjukkan <b>kemiringan</b>
                        grafik f(x) di setiap titik:
                    </p>

                    <p>
                        • Jika f(x) naik, maka f′(x) positif.<br>
                        • Jika f(x) turun, maka f′(x) negatif.<br>
                        • Di puncak atau lembah (kemiringan datar), f′(x) = 0.
                    </p>

                    <canvas id="lesson-canvas" class="plot-canvas" width="560" height="300"></canvas>

                    <p class="hint-text">
                        🟡 f(x) = x² &nbsp;&nbsp; 🟢 f′(x) = 2x.
                        Lihat bahwa f′(x) memotong sumbu x tepat di lembah f(x).
                    </p>

                    ${tip("Remember:", "Cek tanda kemiringan di beberapa titik, misalnya saat x negatif, x = 0, dan x positif, lalu cocokkan dengan grafik pilihan.")}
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
                        question: "Grafik berikut adalah f(x) = x². Grafik manakah yang menggambarkan f′(x)?",
                        fn: x => x * x,
                        xmin: -3, xmax: 3, gridStep: 1,
                        options: [
                            { fn: x => 2 * x },
                            { fn: x => x * x },
                            { fn: x => -2 * x },
                            { fn: () => 2 }
                        ],
                        answer: 0,
                        explanation: "Kemiringan x² negatif saat x < 0, nol di x = 0, dan positif saat x > 0, sama seperti garis f′(x) = 2x."
                    },
                    {
                        type: "graph",
                        question: "Grafik berikut adalah f(x) = x³/3. Grafik manakah yang menggambarkan f′(x)?",
                        fn: x => x * x * x / 3,
                        xmin: -3, xmax: 3, gridStep: 1,
                        options: [
                            { fn: x => x * x },
                            { fn: x => x * x * x / 3 },
                            { fn: x => 2 * x },
                            { fn: x => -x * x }
                        ],
                        answer: 0,
                        explanation: "f(x) selalu naik dan hanya mendatar di x = 0, jadi f′(x) = x² tidak pernah negatif dan bernilai 0 di x = 0."
                    },
                    {
                        type: "graph",
                        question: "Grafik berikut adalah f(x) = sin x. Grafik manakah yang menggambarkan f′(x)?",
                        fn: x => Math.sin(x),
                        xmin: -2 * Math.PI, xmax: 2 * Math.PI, gridStep: Math.PI / 2,
                        options: [
                            { fn: x => Math.cos(x) },
                            { fn: x => -Math.cos(x) },
                            { fn: x => Math.sin(x) },
                            { fn: x => -Math.sin(x) }
                        ],
                        answer: 0,
                        explanation: "Di x = 0, sin x naik dengan kemiringan 1 dan f′(0) = cos 0 = 1. Jadi f′(x) = cos x."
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
                passScore: 3,

                lesson: () => `
                    ${lessonLabel("⚔ FINAL TRIAL")}

                    <h2>The Flamekeeper's Test</h2>

                    <p>
                        Ignis menguji seluruh pengetahuanmu tentang turunan.
                        Kamu punya 3 nyawa.
                    </p>

                    ${formula("d/dx ( xⁿ ) = n · xⁿ⁻¹")}

                    <p>
                        • Turunan konstanta adalah 0.<br>
                        • Turunan jumlah adalah jumlah turunan.<br>
                        • Nilai maksimum atau minimum terjadi saat f′(x) = 0.<br>
                        • Kecepatan adalah turunan dari posisi terhadap waktu.
                    </p>

                    ${tip("Boss tip:", "Untuk mencari titik minimum, cari x yang membuat f′(x) = 0.")}
                `,

                questions: [
                    {
                        question: "Tentukan turunan dari f(x) = x⁴.",
                        options: ["x³", "4x³", "4x⁴", "x⁴/4"],
                        answer: 1,
                        explanation: "Aturan pangkat: d/dx x⁴ = 4x³."
                    },
                    {
                        question: "Jika f(x) = 7x³ − 2x + 5, maka f′(x) = ...",
                        options: ["21x² − 2", "21x² − 2x", "7x² − 2", "21x² + 5"],
                        answer: 0,
                        explanation: "7 · 3x² = 21x², turunan −2x adalah −2, dan turunan konstanta 5 adalah 0."
                    },
                    {
                        question: "Posisi sebuah benda adalah s(t) = t² + 2t (meter). Berapa kecepatan sesaatnya saat t = 3 detik?",
                        options: ["6", "8", "9", "15"],
                        answer: 1,
                        explanation: "v(t) = s′(t) = 2t + 2, sehingga v(3) = 8 m/detik."
                    },
                    {
                        question: "Fungsi f(x) = x² − 6x + 5 mencapai nilai minimum di x = ...",
                        options: ["1", "3", "5", "6"],
                        answer: 1,
                        explanation: "f′(x) = 2x − 6 = 0, sehingga x = 3."
                    },
                    {
                        question: "Turunan dari fungsi konstan f(x) = 10 adalah ...",
                        options: ["10", "1", "0", "x"],
                        answer: 2,
                        explanation: "Fungsi konstan tidak berubah, sehingga turunannya 0."
                    }
                ]
            }
        ]
    },


    // -----------------------------------------
    // WORLD 03 - INTEGRAL KINGDOM
    // -----------------------------------------
    integral: {
        number: "WORLD 03",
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
                passScore: 2,

                lesson: () => `
                    ${lessonLabel("📖 LEARNING MATERIAL")}

                    <h2>The Integral: Reverse of the Derivative</h2>

                    <p>
                        Integral tak tentu mencari fungsi yang jika
                        diturunkan menghasilkan fungsi semula.
                        Karena turunan konstanta adalah 0, hasilnya selalu
                        ditambah konstanta C.
                    </p>

                    ${formula("∫ xⁿ dx = xⁿ⁺¹ / (n + 1) + C", "n ≠ −1")}

                    <div class="example-box">
                        ${lessonLabel("WORKED EXAMPLE")}
                        <h3>Find ∫ 2x dx</h3>
                        <p><b>Step 1:</b> Naikkan pangkat x menjadi 2, lalu bagi dengan pangkat baru: x²/2.</p>
                        <p><b>Step 2:</b> Kalikan dengan 2, sehingga 2 · x²/2 = x².</p>
                        <h3 class="answer-text">∫ 2x dx = x² + C</h3>
                    </div>

                    ${tip("Remember:", "Cek jawabanmu dengan menurunkan hasil integral. Kamu harus kembali ke fungsi semula.")}
                `,

                questions: [
                    {
                        question: "Tentukan ∫ 2x dx.",
                        options: ["x² + C", "2x² + C", "x + C", "2 + C"],
                        answer: 0,
                        explanation: "Turunan x² adalah 2x, sehingga ∫ 2x dx = x² + C."
                    },
                    {
                        question: "Tentukan ∫ 3x² dx.",
                        options: ["x³ + C", "3x³ + C", "6x + C", "x² + C"],
                        answer: 0,
                        explanation: "3 · x³/3 = x³, sehingga hasilnya x³ + C."
                    },
                    {
                        question: "Tentukan ∫ (4x + 1) dx.",
                        options: ["2x² + x + C", "4x² + x + C", "2x² + C", "4 + C"],
                        answer: 0,
                        explanation: "∫ 4x dx = 2x² dan ∫ 1 dx = x, sehingga hasilnya 2x² + x + C."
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
                passScore: 2,

                lesson: () => `
                    ${lessonLabel("📖 INTERACTIVE LEARNING")}

                    <h2>Area Under a Curve</h2>

                    <p>
                        Integral tentu menghitung luas daerah di bawah kurva
                        f(x) dari x = a sampai x = b.
                    </p>

                    ${formula("∫ f(x) dx = F(b) − F(a)", "dari x = a sampai x = b, dengan F′(x) = f(x)")}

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

                    ${tip("Puzzle tip:", "Tulis rumus luas terlebih dahulu, misalnya F(b) − F(0), lalu cari b yang membuat luasnya sama dengan target.")}
                `,

                onRender: () => updateAreaDemo(1.5),

                questions: [
                    {
                        type: "area",
                        question: "Geser batas atas b sampai luas daerah di bawah y = x dari x = 0 sampai x = b sama dengan 8.",
                        fn: x => x,
                        F: x => x * x / 2,
                        target: 8,
                        answer: 4,
                        max: 6,
                        explanation: "Luas = b²/2. Agar sama dengan 8, b² = 16 sehingga b = 4."
                    },
                    {
                        type: "area",
                        question: "Geser batas atas b sampai luas daerah di bawah y = 2 dari x = 0 sampai x = b sama dengan 10.",
                        fn: () => 2,
                        F: x => 2 * x,
                        target: 10,
                        answer: 5,
                        max: 6,
                        explanation: "Luas = 2b. Agar sama dengan 10, b = 5."
                    },
                    {
                        type: "area",
                        question: "Geser batas atas b sampai luas daerah di bawah y = x² dari x = 0 sampai x = b sama dengan 9.",
                        fn: x => x * x,
                        F: x => x * x * x / 3,
                        target: 9,
                        answer: 3,
                        max: 4,
                        explanation: "Luas = b³/3. Agar sama dengan 9, b³ = 27 sehingga b = 3."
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
                passScore: 3,

                lesson: () => `
                    ${lessonLabel("⚔ FINAL TRIAL")}

                    <h2>The Crystal Keeper's Test</h2>

                    <p>
                        Aurelia menguji kemampuanmu menghitung integral tentu.
                        Kamu punya 3 nyawa.
                    </p>

                    ${formula("∫ f(x) dx = F(b) − F(a)", "Teorema Dasar Kalkulus")}

                    <div class="example-box">
                        ${lessonLabel("WORKED EXAMPLE")}
                        <h3>Hitung ∫ x dx dari 0 sampai 2</h3>
                        <p><b>Step 1:</b> F(x) = x²/2.</p>
                        <p><b>Step 2:</b> F(2) − F(0) = 2 − 0.</p>
                        <h3 class="answer-text">Answer = 2</h3>
                    </div>

                    ${tip("Boss tip:", "Cari antiturunan F(x) dahulu, lalu hitung F(b) − F(a). Konstanta C tidak diperlukan pada integral tentu.")}
                `,

                questions: [
                    {
                        question: "Hitung ∫ x dx dari x = 0 sampai x = 2.",
                        options: ["1", "2", "4", "8"],
                        answer: 1,
                        explanation: "F(x) = x²/2, sehingga F(2) − F(0) = 2."
                    },
                    {
                        question: "Hitung ∫ 2 dx dari x = 0 sampai x = 3.",
                        options: ["2", "3", "6", "9"],
                        answer: 2,
                        explanation: "F(x) = 2x, sehingga F(3) − F(0) = 6."
                    },
                    {
                        question: "Hitung ∫ 3x² dx dari x = 0 sampai x = 1.",
                        options: ["1/3", "1", "3", "6"],
                        answer: 1,
                        explanation: "F(x) = x³, sehingga F(1) − F(0) = 1."
                    },
                    {
                        question: "Hitung ∫ 2x dx dari x = 1 sampai x = 3.",
                        options: ["6", "8", "9", "10"],
                        answer: 1,
                        explanation: "F(x) = x², sehingga F(3) − F(1) = 9 − 1 = 8."
                    },
                    {
                        question: "Hitung ∫ (3x² + 1) dx dari x = 0 sampai x = 2.",
                        options: ["8", "9", "10", "14"],
                        answer: 2,
                        explanation: "F(x) = x³ + x, sehingga F(2) − F(0) = 10."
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
        element.textContent = `⚔ LV ${level} ${LEVEL_TITLES[level - 1]}`;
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
                : "🔒 LOCKED";

        const buttonLabel = complete
            ? "REVISIT WORLD →"
            : unlocked
                ? "EXPLORE WORLD →"
                : `COMPLETE WORLD 0${index} FIRST`;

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
    $("lesson-content").innerHTML = quest.lesson();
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
        lives: 3,
        answered: false,
        defeated: false
    };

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
        "Keluar dari tantangan? Progres kuis ini akan hilang."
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

    $("quiz-lives").textContent =
        "❤️".repeat(Math.max(0, session.lives)) +
        "🖤".repeat(3 - Math.max(0, session.lives));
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

    $("question-text").textContent = question.question;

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
        button.textContent = `${letter(index)}. ${option.text}`;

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

    $("question-visual").innerHTML = `
        <canvas id="question-canvas" class="plot-canvas" width="560" height="300"></canvas>

        <div class="area-controls">

            <label for="area-slider">
                Batas atas b: <strong id="area-b">0.0</strong>
            </label>

            <input id="area-slider" type="range"
                min="0" max="${question.max}" step="0.1" value="0">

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
            (question.F(b) - question.F(0)).toFixed(2);

        drawPlot($("question-canvas"), {
            xmin: 0,
            xmax: question.max,
            curves: [{ fn: question.fn, color: COLORS.gold }],
            shade: { fn: question.fn, a: 0, b: b, color: "#77dba255" },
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

        feedback.textContent = `✓ Correct answer! ${explanation}`;
        feedback.className = "good";

    } else {

        feedback.textContent = `✗ Not quite! ${explanation}`;
        feedback.className = "bad";

        if (quest.boss) {

            session.lives--;

            if (session.lives <= 0) session.defeated = true;
        }
    }

    $("quiz-score").textContent = `⭐ ${session.correct * 100} XP`;

    updateBossUI();

    const nextButton = $("next-question");

    nextButton.disabled = false;

    if (session.defeated) {
        nextButton.textContent = "SEE RESULT →";
    }
}

function nextQuestion() {

    if (!session || !session.answered) return;

    const total = session.quest.questions.length;

    if (session.defeated || session.index >= total - 1) {
        showResult();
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

    const passed = !session.defeated && correct >= quest.passScore;
    const perfect = passed && correct === total;
    const alreadyDone = isQuestDone(quest.id);

    pendingReward = passed && !alreadyDone
        ? correct * 100 + (perfect ? PERFECT_BONUS : 0)
        : 0;

    $("quiz-progress-bar").style.width = "100%";
    $("result-xp").textContent = `${pendingReward} XP`;

    const primary = $("claim-reward-button");

    if (passed) {

        $("result-icon").textContent = "🏆";
        $("result-eyebrow").textContent = "QUEST COMPLETED";
        $("result-title").textContent =
            perfect ? "PERFECT ADVENTURE!" : "QUEST COMPLETED!";

        $("result-description").textContent =
            `${correct} dari ${total} pertanyaan berhasil dijawab dengan benar.` +
            (perfect && !alreadyDone ? ` Bonus ${PERFECT_BONUS} XP untuk skor sempurna!` : "") +
            (alreadyDone ? " Reward quest ini sudah pernah diklaim." : "");

        resultMode = alreadyDone ? "back" : "claim";

        primary.textContent = alreadyDone
            ? "BACK TO QUEST →"
            : "CLAIM REWARD →";

    } else {

        $("result-icon").textContent = session.defeated ? "💀" : "📚";
        $("result-eyebrow").textContent = "QUEST FAILED";
        $("result-title").textContent = "TRY AGAIN, ADVENTURER";

        $("result-description").textContent =
            `${correct} dari ${total} jawaban benar. ` +
            `Kamu butuh minimal ${quest.passScore} jawaban benar untuk lulus.` +
            (session.defeated ? " Nyawamu habis!" : "");

        resultMode = "retry";

        primary.textContent = "RETRY QUEST ↻";
    }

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
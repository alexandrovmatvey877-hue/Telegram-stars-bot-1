const API = "https://white-stars-api.onrender.com";

const viewport = document.getElementById("rouletteViewport");
const track = document.getElementById("rouletteTrack");
const spinBtn = document.getElementById("spinBtn");
const buyBtn = document.getElementById("buySpinBtn");

const tg = window.Telegram?.WebApp || null;
if (tg) {
    try {
        tg.ready?.();
        tg.expand?.();
    } catch (e) {
        console.error("Telegram init error:", e);
    }
}

let prizes = [];
let spinning = false;
const ITEM_WIDTH = 110;
const ITEM_GAP = 10;
const STEP = ITEM_WIDTH + ITEM_GAP;
const TOTAL_CARDS = 56;
const TARGET_INDEX = 44;

function getUser() {
    return tg?.initDataUnsafe?.user ?? null;
}

async function api(url, options = {}) {
    const res = await fetch(url, options);
    if (!res.ok) {
        throw new Error(`${res.status} ${res.statusText}`);
    }
    return res.json();
}

function createCardElement(prize, idx) {
    const card = document.createElement("div");
    card.className = "roulette-item";
    card.dataset.index = String(idx);
    card.style.setProperty("--prize-color", prize.color || "#ffffff");

    const title = document.createElement("div");
    title.className = "roulette-item-title";
    title.textContent = prize.name || "Приз";

    const val = document.createElement("div");
    val.className = "roulette-item-value";
    val.textContent = prize.value ? `+${prize.value}` : (prize.type || "");

    card.appendChild(title);
    card.appendChild(val);
    return card;
}

function buildIdleTrack() {
    if (!track || !prizes.length) return;
    track.style.transition = "none";
    track.style.transform = "translateX(0px)";
    track.innerHTML = "";

    for (let i = 0; i < TOTAL_CARDS; i++) {
        const prize = prizes[i % prizes.length];
        track.appendChild(createCardElement(prize, i));
    }
}

function renderPrizeList() {
    const box = document.getElementById("prizeList");
    if (!box) return;
    box.innerHTML = "";

    prizes.forEach((p, i) => {
        const item = document.createElement("div");
        item.className = "prize-item";
        item.onclick = () => showPrize(i);

        item.innerHTML = `
            <div class="color-box" style="background:${p.color || "#ffffff"}"></div>
            <div>
                <b>${p.name}</b><br>
                <small>Шанс: ${p.chance}%</small>
            </div>
        `;
        box.appendChild(item);
    });
}

function showPrize(index) {
    const p = prizes[index];
    if (!p) return;
    alert(`🎁 ${p.name}\nШанс: ${p.chance}%\nТип: ${p.type}\nНаграда: ${p.value}`);
}

async function loadWheel() {
    if (!track) return;

    try {
        const data = await api(`${API}/api/wheel`);
        if (!data.success || !Array.isArray(data.prizes)) {
            throw new Error(data.message || "Invalid wheel response");
        }

        prizes = data.prizes;
        if (!prizes.length) {
            track.innerHTML = `<div style="padding:16px">Нет доступных призов</div>`;
            return;
        }

        buildIdleTrack();
        renderPrizeList();
    } catch (err) {
        console.error("loadWheel:", err);
        track.innerHTML = `<div style="padding:16px">❌ Не удалось загрузить ленту призов</div>`;
    }
}

function spinTrackToPrize(winningPrize) {
    return new Promise((resolve) => {
        if (!viewport || !track) {
            resolve();
            return;
        }

        track.innerHTML = "";
        for (let i = 0; i < TOTAL_CARDS; i++) {
            const p = i === TARGET_INDEX
                ? winningPrize
                : prizes[Math.floor(Math.random() * prizes.length)];
            track.appendChild(createCardElement(p, i));
        }

        track.style.transition = "none";
        track.style.transform = "translateX(0px)";
        track.getBoundingClientRect();

        const viewportCenter = viewport.clientWidth / 2;
        const jitter = (Math.random() - 0.5) * (ITEM_WIDTH * 0.45);
        const cardCenter = TARGET_INDEX * STEP + ITEM_WIDTH / 2 + jitter;
        const offsetX = viewportCenter - cardCenter;

        requestAnimationFrame(() => {
            track.style.transition = "transform 4.2s cubic-bezier(0.12, 0.85, 0.2, 1)";
            track.style.transform = `translateX(${offsetX}px)`;
        });

        setTimeout(() => {
            const winCard = track.querySelector(`[data-index="${TARGET_INDEX}"]`);
            if (winCard) {
                winCard.classList.add("is-winner");
            }
            resolve();
        }, 4300);
    });
}

function setSpinButton(enabled, text) {
    if (!spinBtn) return;
    spinBtn.disabled = !enabled;
    spinBtn.innerText = text;
}

if (spinBtn) {
    spinBtn.onclick = async () => {
        if (spinning || !prizes.length) return;

        const user = getUser();
        if (!user) {
            alert("Откройте рулетку через Telegram.");
            return;
        }

        spinning = true;
        setSpinButton(false, "🎡 Крутим...");

        try {
            const data = await api(`${API}/api/wheel/spin`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ telegram_id: user.id })
            });

            if (!data.success || !data.prize) {
                alert(data.message || "Ошибка прокрутки");
                spinning = false;
                await loadInfo();
                return;
            }

            await spinTrackToPrize(data.prize);

            const lastPrizeEl = document.getElementById("lastPrize");
            if (lastPrizeEl) {
                lastPrizeEl.innerText = data.prize.name;
            }

            const resultBox = document.getElementById("result");
            if (resultBox) {
                resultBox.innerText = `🎉 Выпало: ${data.prize.name}`;
            }

            alert(`🎉 Вы выиграли: ${data.prize.name}`);
        } catch (err) {
            console.error("spin error:", err);
            alert("Ошибка при прокрутке рулетки");
        } finally {
            spinning = false;
            await loadInfo();
        }
    };
}

if (buyBtn) {
    buyBtn.onclick = async () => {
        const user = getUser();
        if (!user) {
            alert("Откройте рулетку через Telegram.");
            return;
        }

        try {
            const data = await api(`${API}/api/wheel/buy`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ telegram_id: user.id })
            });

            alert(data.success ? "Спин куплен!" : (data.message || "Не удалось купить спин"));
            await loadInfo();
        } catch (err) {
            console.error("buySpin error:", err);
            alert("Ошибка покупки спина");
        }
    };
}

async function loadInfo() {
    const user = getUser();
    if (!user) return;

    try {
        const data = await api(`${API}/api/wheel/info/${user.id}`);
        if (!data.success) return;

        const spinsEl = document.getElementById("spins");
        if (spinsEl) spinsEl.innerText = data.spins ?? 0;

        const cooldownEl = document.getElementById("cooldown");
        if (cooldownEl) {
            if (!data.cooldown || data.cooldown === 0) {
                cooldownEl.innerText = "Доступен";
            } else {
                const h = Math.floor(data.cooldown / 3600);
                const m = Math.floor((data.cooldown % 3600) / 60);
                cooldownEl.innerText = `Через ${h}ч ${m}м`;
            }
        }

        const canSpin = (Number(data.spins) || 0) > 0 || Number(data.cooldown) === 0;
        if (!spinning) {
            setSpinButton(canSpin, canSpin ? "🎡 Крутить" : "Нет спинов");
        }
    } catch (err) {
        console.error("loadInfo error:", err);
    }
}

(async () => {
    await loadWheel();
    await loadInfo();
})();

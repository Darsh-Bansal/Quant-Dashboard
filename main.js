// ===== QUANT DASHBOARD — main.js =====
// Alpha Vantage API Key
const STOCK_API_KEY = "GUQMKDHZ7Q3AG32F";

// ===== DATA STORES =====
let allCards = [];        // { symbol, type, price, change, data, element }
let watchlist = JSON.parse(localStorage.getItem("quant_watchlist") || "[]");
let currentFilter = "all";
let currentSort = "default";
let searchQuery = "";
let loadedCount = 0;

// ===== STOCKS & CRYPTOS =====
const stocks = [
    { id: "IBM",         symbol: "IBM"         },
    { id: "AAPL",        symbol: "AAPL"        },
    { id: "MSFT",        symbol: "MSFT"        },
    { id: "GOOGL",       symbol: "GOOGL"       },
    { id: "AMZN",        symbol: "AMZN"        },
    { id: "TSLA",        symbol: "TSLA"        },
    { id: "JPM",         symbol: "JPM"         },
    { id: "GS",          symbol: "GS"          },
    { id: "NVDA",        symbol: "NVDA"        },
    { id: "RELIANCE.NS", symbol: "RELIANCE.NS" },
    { id: "TCS.NS",      symbol: "TCS.NS"      },
    { id: "INFY.NS",     symbol: "INFY.NS"     },
];

const cryptos = [
    { id: "bitcoin",  symbol: "BTC" },
    { id: "ethereum", symbol: "ETH" },
    { id: "solana",   symbol: "SOL" },
    { id: "binancecoin", symbol: "BNB" },
    { id: "ripple",   symbol: "XRP" },
];

// ===== LIVE CLOCK =====
function startClock() {
    const el = document.getElementById("liveClock");
    const tick = () => {
        const now = new Date();
        el.textContent = now.toLocaleTimeString("en-US", { hour12: false });
    };
    tick();
    setInterval(tick, 1000);
}

// ===== TOAST =====
function showToast(msg) {
    const toast = document.getElementById("toast");
    toast.textContent = msg;
    toast.classList.add("show");
    setTimeout(() => toast.classList.remove("show"), 2500);
}

// ===== WATCHLIST =====
function toggleWatchlist(symbol) {
    if (watchlist.includes(symbol)) {
        watchlist = watchlist.filter(s => s !== symbol);
        showToast(`★ REMOVED ${symbol} FROM WATCHLIST`);
    } else {
        watchlist.push(symbol);
        showToast(`★ ADDED ${symbol} TO WATCHLIST`);
    }
    localStorage.setItem("quant_watchlist", JSON.stringify(watchlist));
    // update button states
    allCards.forEach(c => {
        if (c.symbol === symbol) {
            const btn = c.element.querySelector(".watchlist-btn");
            if (btn) {
                btn.classList.toggle("active", watchlist.includes(symbol));
                c.element.classList.toggle("watchlisted", watchlist.includes(symbol));
            }
        }
    });
    applyFiltersAndSort();
}

// ===== SPARKLINE SVG =====
function buildSparkline(values) {
    const w = 280, h = 40, pad = 2;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || 1;
    const points = values.map((v, i) => {
        const x = pad + (i / (values.length - 1)) * (w - pad * 2);
        const y = h - pad - ((v - min) / range) * (h - pad * 2);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(" ");
    const isUp = values[values.length - 1] >= values[0];
    const color = isUp ? "var(--accent)" : "var(--red)";
    return `
    <svg class="sparkline" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
        <polyline points="${points}" fill="none" stroke="${color}" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/>
    </svg>`;
}

// ===== FORMAT HELPERS =====
function fmtPrice(n) {
    if (n === null || n === undefined || isNaN(n)) return "--";
    if (n >= 1000) return "$" + Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (n >= 1) return "$" + Number(n).toFixed(2);
    return "$" + Number(n).toFixed(6);
}

function fmtLargeNum(n) {
    if (!n) return "--";
    if (n >= 1e12) return "$" + (n / 1e12).toFixed(2) + "T";
    if (n >= 1e9)  return "$" + (n / 1e9).toFixed(2) + "B";
    if (n >= 1e6)  return "$" + (n / 1e6).toFixed(2) + "M";
    return "$" + Number(n).toLocaleString();
}

function fmtChange(pct) {
    if (pct === null || isNaN(pct)) return { text: "--", cls: "" };
    const sign = pct >= 0 ? "▲ +" : "▼ ";
    return { text: sign + Math.abs(pct).toFixed(2) + "%", cls: pct >= 0 ? "change-up" : "change-down" };
}

// ===== UPDATE STATS =====
function updateStats() {
    document.getElementById("totalAssets").textContent = `ASSETS: ${allCards.length}`;
    document.getElementById("loadedCount").textContent = `LOADED: ${loadedCount}`;
}

// ===== FILTER & SORT =====
function applyFiltersAndSort() {
    let visible = allCards.filter(c => {
        if (currentFilter === "stock" && c.type !== "stock") return false;
        if (currentFilter === "crypto" && c.type !== "crypto") return false;
        if (currentFilter === "watchlist" && !watchlist.includes(c.symbol)) return false;
        if (searchQuery) {
            const q = searchQuery.toLowerCase();
            if (!c.symbol.toLowerCase().includes(q) && !(c.name || "").toLowerCase().includes(q)) return false;
        }
        return true;
    });

    // sort
    if (currentSort === "price-asc")    visible.sort((a, b) => a.price - b.price);
    if (currentSort === "price-desc")   visible.sort((a, b) => b.price - a.price);
    if (currentSort === "change-asc")   visible.sort((a, b) => a.change - b.change);
    if (currentSort === "change-desc")  visible.sort((a, b) => b.change - a.change);

    const container = document.getElementById("mainContainer");
    container.innerHTML = "";

    if (visible.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <span class="big">∅</span>
                NO ASSETS MATCH YOUR QUERY
            </div>`;
        return;
    }

    visible.forEach((c, i) => {
        c.element.style.animationDelay = `${i * 0.04}s`;
        container.appendChild(c.element);
    });
}

// ===== STOCK CARD =====
async function getStockData(symbol) {
    const url = `https://www.alphavantage.co/query?function=TIME_SERIES_DAILY&symbol=${symbol}&apikey=${STOCK_API_KEY}`;
    try {
        let response = await fetch(url);
        let data = await response.json();
        let timeSeries = data["Time Series (Daily)"];

        if (!timeSeries) throw new Error("No data");

        const dates = Object.keys(timeSeries);
        const ld    = parseFloat(timeSeries[dates[0]]?.["4. close"]);
        const prev  = parseFloat(timeSeries[dates[1]]?.["4. close"]);
        const onem  = parseFloat(timeSeries[dates[Math.min(29, dates.length-1)]]?.["4. close"]);
        const twom  = parseFloat(timeSeries[dates[Math.min(59, dates.length-1)]]?.["4. close"]);
        const threem = parseFloat(timeSeries[dates[Math.min(89, dates.length-1)]]?.["4. close"]);
        const vol   = timeSeries[dates[0]]?.["5. volume"];

        const changePct = ((ld - prev) / prev) * 100;
        const chg = fmtChange(changePct);

        // sparkline: last 15 closes reversed
        const sparkValues = dates.slice(0, 15).reverse().map(d => parseFloat(timeSeries[d]["4. close"]));

        let card = document.createElement("div");
        card.className = "card stock-card";
        card.innerHTML = `
            <div class="card-header">
                <span class="card-symbol">${symbol}</span>
                <span class="card-type-badge badge-stock">STOCK</span>
                <button class="watchlist-btn ${watchlist.includes(symbol) ? "active" : ""}" data-symbol="${symbol}" title="Toggle Watchlist">★</button>
            </div>
            <div class="card-price-row">
                <span class="card-price">${fmtPrice(ld)}</span>
                <span class="card-change ${chg.cls}">${chg.text}</span>
            </div>
            <div class="sparkline-wrap">
                <div class="sparkline-label">15-DAY TREND</div>
                ${buildSparkline(sparkValues)}
            </div>
            <div class="card-body">
                <div class="card-row">
                    <span class="row-label">1M AGO</span>
                    <span class="row-value">${fmtPrice(onem)}</span>
                </div>
                <div class="card-row">
                    <span class="row-label">2M AGO</span>
                    <span class="row-value">${fmtPrice(twom)}</span>
                </div>
                <div class="card-row">
                    <span class="row-label">3M AGO</span>
                    <span class="row-value">${fmtPrice(threem)}</span>
                </div>
                <div class="card-row">
                    <span class="row-label">VOLUME</span>
                    <span class="row-value">${vol ? Number(vol).toLocaleString() : "--"}</span>
                </div>
            </div>
        `;

        if (watchlist.includes(symbol)) card.classList.add("watchlisted");
        card.querySelector(".watchlist-btn").addEventListener("click", () => toggleWatchlist(symbol));

        allCards.push({ symbol, type: "stock", price: ld, change: changePct, element: card });
        loadedCount++;
        updateStats();
        applyFiltersAndSort();

    } catch (e) {
        let card = document.createElement("div");
        card.className = "card stock-card";
        card.innerHTML = `
            <div class="card-header">
                <span class="card-symbol">${symbol}</span>
                <span class="card-type-badge badge-stock">STOCK</span>
            </div>
            <div class="card-error">⚠ FAILED TO LOAD DATA<br><small>${e.message}</small></div>
        `;
        allCards.push({ symbol, type: "stock", price: 0, change: 0, element: card });
        loadedCount++;
        updateStats();
        applyFiltersAndSort();
    }
}

// ===== CRYPTO CARD =====
async function getCryptoData(coinId, symbol) {
    const url = `https://api.coingecko.com/api/v3/coins/${coinId}?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false`;
    try {
        let response = await fetch(url);
        let data = await response.json();
        const md = data.market_data;

        const price    = md.current_price.usd;
        const changePct = md.price_change_percentage_24h;
        const marketCap = md.market_cap.usd;
        const volume   = md.total_volume.usd;
        const high24   = md.high_24h.usd;
        const low24    = md.low_24h.usd;
        const name     = data.name;

        const chg = fmtChange(changePct);

        // sparkline from 7d sparkline data if available
        let sparkHtml = "";
        if (md.sparkline_7d?.price?.length) {
            const sp = md.sparkline_7d.price.filter((_, i) => i % 4 === 0); // downsample
            sparkHtml = `
            <div class="sparkline-wrap">
                <div class="sparkline-label">7-DAY TREND</div>
                ${buildSparkline(sp)}
            </div>`;
        }

        let card = document.createElement("div");
        card.className = "card crypto-card";
        card.innerHTML = `
            <div class="card-header">
                <span class="card-symbol">${symbol}</span>
                <span class="card-type-badge badge-crypto">CRYPTO</span>
                <button class="watchlist-btn ${watchlist.includes(symbol) ? "active" : ""}" data-symbol="${symbol}" title="Toggle Watchlist">★</button>
            </div>
            <div class="card-name">${name.toUpperCase()}</div>
            <div class="card-price-row">
                <span class="card-price">${fmtPrice(price)}</span>
                <span class="card-change ${chg.cls}">${chg.text}</span>
            </div>
            ${sparkHtml}
            <div class="card-body">
                <div class="card-row">
                    <span class="row-label">MARKET CAP</span>
                    <span class="row-value">${fmtLargeNum(marketCap)}</span>
                </div>
                <div class="card-row">
                    <span class="row-label">24H VOLUME</span>
                    <span class="row-value">${fmtLargeNum(volume)}</span>
                </div>
                <div class="card-row">
                    <span class="row-label">24H HIGH</span>
                    <span class="row-value">${fmtPrice(high24)}</span>
                </div>
                <div class="card-row">
                    <span class="row-label">24H LOW</span>
                    <span class="row-value">${fmtPrice(low24)}</span>
                </div>
            </div>
        `;

        if (watchlist.includes(symbol)) card.classList.add("watchlisted");
        card.querySelector(".watchlist-btn").addEventListener("click", () => toggleWatchlist(symbol));

        allCards.push({ symbol, name, type: "crypto", price, change: changePct, element: card });
        loadedCount++;
        updateStats();
        applyFiltersAndSort();

    } catch (e) {
        let card = document.createElement("div");
        card.className = "card crypto-card";
        card.innerHTML = `
            <div class="card-header">
                <span class="card-symbol">${symbol}</span>
                <span class="card-type-badge badge-crypto">CRYPTO</span>
            </div>
            <div class="card-error">⚠ FAILED TO LOAD DATA<br><small>${e.message}</small></div>
        `;
        allCards.push({ symbol, type: "crypto", price: 0, change: 0, element: card });
        loadedCount++;
        updateStats();
        applyFiltersAndSort();
    }
}

// ===== CONTROLS SETUP =====
function setupControls() {
    // search
    document.getElementById("searchInput").addEventListener("input", e => {
        searchQuery = e.target.value.trim();
        applyFiltersAndSort();
    });

    // filter buttons
    document.querySelectorAll(".filter-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            const f = btn.dataset.filter;
            if (f === "watchlist") {
                const isActive = btn.classList.contains("active");
                btn.classList.toggle("active");
                currentFilter = isActive ? "all" : "watchlist";
                // deactivate other filter btns
                document.querySelectorAll(".filter-btn:not(#watchlistToggle)").forEach(b => b.classList.remove("active"));
                if (currentFilter === "all") {
                    document.querySelector(".filter-btn[data-filter='all']").classList.add("active");
                }
            } else {
                currentFilter = f;
                document.querySelectorAll(".filter-btn:not(#watchlistToggle)").forEach(b => b.classList.remove("active"));
                document.getElementById("watchlistToggle").classList.remove("active");
                btn.classList.add("active");
            }
            applyFiltersAndSort();
        });
    });

    // sort buttons
    document.querySelectorAll(".sort-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            currentSort = btn.dataset.sort;
            document.querySelectorAll(".sort-btn").forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            applyFiltersAndSort();
        });
    });

    // theme toggle
    document.getElementById("themeToggle").addEventListener("click", () => {
        const html = document.documentElement;
        const isDark = html.getAttribute("data-theme") === "dark";
        html.setAttribute("data-theme", isDark ? "light" : "dark");
        document.getElementById("themeToggle").textContent = isDark ? "◑ LIGHT" : "◑ DARK";
    });
}

// ===== INIT =====
function init() {
    startClock();
    setupControls();
    updateStats();

    // fetch all stocks
    stocks.forEach(s => getStockData(s.id));

    // fetch all cryptos
    cryptos.forEach(c => getCryptoData(c.id, c.symbol));
}

init();
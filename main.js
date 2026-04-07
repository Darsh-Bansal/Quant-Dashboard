// ===== QUANT DASHBOARD — main.js =====
// A financial market terminal for stocks and crypto.
// APIs: Alpha Vantage (stocks), CoinGecko (crypto)

const STOCK_API_KEY = "GUQMKDHZ7Q3AG32F";

// ----- app state -----
let allCards = [];
let watchlist = JSON.parse(localStorage.getItem("quant_watchlist") || "[]");
let currentFilter = "all";
let currentSort = "default";
let searchQuery = "";
let priceRange = "all";
let loadedCount = 0;
let totalToLoad = 0;

// pagination
const PAGE_SIZE = 12;
let currentPage = 1;

// debounce timer handle
let searchDebounceTimer = null;

// ----- asset lists -----
const stocks = [
    { id: "IBM",         symbol: "IBM" },
    { id: "AAPL",        symbol: "AAPL" },
    { id: "MSFT",        symbol: "MSFT" },
    { id: "GOOGL",       symbol: "GOOGL" },
    { id: "AMZN",        symbol: "AMZN" },
    { id: "TSLA",        symbol: "TSLA" },
    { id: "JPM",         symbol: "JPM" },
    { id: "GS",          symbol: "GS" },
    { id: "NVDA",        symbol: "NVDA" },
    { id: "RELIANCE.NS", symbol: "RELIANCE.NS" },
    { id: "TCS.NS",      symbol: "TCS.NS" },
    { id: "INFY.NS",     symbol: "INFY.NS" },
];

const cryptos = [
    { id: "bitcoin",     symbol: "BTC" },
    { id: "ethereum",    symbol: "ETH" },
    { id: "solana",      symbol: "SOL" },
    { id: "binancecoin", symbol: "BNB" },
    { id: "ripple",      symbol: "XRP" },
];

// ----- clock -----
function startClock() {
    const el = document.getElementById("liveClock");
    function tick() {
        const now = new Date();
        el.textContent = now.toLocaleTimeString("en-US", { hour12: false });
    }
    tick();
    setInterval(tick, 1000);
}

// ----- toast -----
function showToast(msg) {
    const toast = document.getElementById("toast");
    toast.textContent = msg;
    toast.classList.add("show");
    setTimeout(() => toast.classList.remove("show"), 2500);
}

// ----- watchlist -----
function toggleWatchlist(symbol) {
    if (watchlist.includes(symbol)) {
        watchlist = watchlist.filter(s => s !== symbol);
        showToast("★ REMOVED " + symbol + " FROM WATCHLIST");
    } else {
        watchlist.push(symbol);
        showToast("★ ADDED " + symbol + " TO WATCHLIST");
    }
    localStorage.setItem("quant_watchlist", JSON.stringify(watchlist));

    // update the star button and card border for every card with this symbol
    allCards.forEach(c => {
        if (c.symbol !== symbol) return;
        const btn = c.element.querySelector(".watchlist-btn");
        if (btn) btn.classList.toggle("active", watchlist.includes(symbol));
        c.element.classList.toggle("watchlisted", watchlist.includes(symbol));
    });

    applyFiltersAndSort();
}

// ----- sparkline -----
function buildSparkline(values) {
    const w = 280, h = 40, pad = 2;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || 1;

    const points = values.map((v, i) => {
        const x = pad + (i / (values.length - 1)) * (w - pad * 2);
        const y = h - pad - ((v - min) / range) * (h - pad * 2);
        return x.toFixed(1) + "," + y.toFixed(1);
    }).join(" ");

    const isUp = values[values.length - 1] >= values[0];
    const color = isUp ? "var(--accent)" : "var(--red)";

    return `<svg class="sparkline" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
        <polyline points="${points}" fill="none" stroke="${color}" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/>
    </svg>`;
}

// ----- number formatters -----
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
    return {
        text: sign + Math.abs(pct).toFixed(2) + "%",
        cls: pct >= 0 ? "change-up" : "change-down"
    };
}

// ----- progress bar -----
function updateProgress() {
    if (totalToLoad === 0) return;
    const pct = Math.round((loadedCount / totalToLoad) * 100);
    const wrap = document.getElementById("progressWrap");
    const bar  = document.getElementById("progressBar");

    wrap.classList.add("active");
    bar.style.width = pct + "%";

    if (loadedCount >= totalToLoad) {
        setTimeout(() => {
            wrap.classList.remove("active");
            bar.style.width = "0%";
        }, 600);
    }
}

// ----- stats bar -----
function updateStats(visibleCount) {
    document.getElementById("totalAssets").textContent = "ASSETS: " + allCards.length;
    document.getElementById("loadedCount").textContent = "LOADED: " + loadedCount;
    if (visibleCount !== undefined) {
        document.getElementById("visibleCount").textContent = "SHOWING: " + visibleCount;
    }
}

// ----- price range helper -----
function matchesPriceRange(price) {
    if (priceRange === "all") return true;
    if (priceRange === "under100")   return price < 100;
    if (priceRange === "100to1000")  return price >= 100 && price <= 1000;
    if (priceRange === "over1000")   return price > 1000;
    return true;
}

// ----- filter + sort + paginate -----
function applyFiltersAndSort() {
    // step 1: filter using array HOFs
    let visible = allCards.filter(c => {
        if (currentFilter === "stock" && c.type !== "stock") return false;
        if (currentFilter === "crypto" && c.type !== "crypto") return false;
        if (currentFilter === "watchlist" && !watchlist.includes(c.symbol)) return false;
        if (!matchesPriceRange(c.price)) return false;

        if (searchQuery) {
            const q = searchQuery.toLowerCase();
            const matchSymbol = c.symbol.toLowerCase().includes(q);
            const matchName   = (c.name || "").toLowerCase().includes(q);
            if (!matchSymbol && !matchName) return false;
        }

        return true;
    });

    // step 2: sort
    if (currentSort === "price-asc")    visible.sort((a, b) => a.price - b.price);
    if (currentSort === "price-desc")   visible.sort((a, b) => b.price - a.price);
    if (currentSort === "change-asc")   visible.sort((a, b) => a.change - b.change);
    if (currentSort === "change-desc")  visible.sort((a, b) => b.change - a.change);
    if (currentSort === "volume-desc")  visible.sort((a, b) => (b.volume || 0) - (a.volume || 0));

    updateStats(visible.length);

    // step 3: paginate
    const totalPages = Math.ceil(visible.length / PAGE_SIZE);
    if (currentPage > totalPages) currentPage = Math.max(1, totalPages);

    const start = (currentPage - 1) * PAGE_SIZE;
    const pageItems = visible.slice(start, start + PAGE_SIZE);

    // step 4: render
    const container = document.getElementById("mainContainer");
    container.innerHTML = "";

    if (visible.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <span class="big">∅</span>
                NO ASSETS MATCH YOUR QUERY
            </div>`;
        renderPagination(0, 0);
        return;
    }

    pageItems.forEach((c, i) => {
        c.element.style.animationDelay = (i * 0.04) + "s";
        container.appendChild(c.element);
    });

    renderPagination(totalPages, visible.length);
}

// ----- pagination renderer -----
function renderPagination(totalPages, totalVisible) {
    const pag = document.getElementById("pagination");
    pag.innerHTML = "";

    if (totalPages <= 1) return;

    // prev button
    const prev = document.createElement("button");
    prev.className = "page-btn";
    prev.textContent = "← PREV";
    prev.disabled = currentPage === 1;
    prev.addEventListener("click", () => {
        currentPage--;
        applyFiltersAndSort();
        window.scrollTo({ top: 0, behavior: "smooth" });
    });
    pag.appendChild(prev);

    // page number buttons — show max 5 around current
    const range = getPaginationRange(currentPage, totalPages);
    range.forEach(pg => {
        if (pg === "...") {
            const dots = document.createElement("span");
            dots.className = "page-info";
            dots.textContent = "...";
            pag.appendChild(dots);
            return;
        }

        const btn = document.createElement("button");
        btn.className = "page-btn" + (pg === currentPage ? " active" : "");
        btn.textContent = pg;
        btn.addEventListener("click", () => {
            currentPage = pg;
            applyFiltersAndSort();
            window.scrollTo({ top: 0, behavior: "smooth" });
        });
        pag.appendChild(btn);
    });

    // next button
    const next = document.createElement("button");
    next.className = "page-btn";
    next.textContent = "NEXT →";
    next.disabled = currentPage === totalPages;
    next.addEventListener("click", () => {
        currentPage++;
        applyFiltersAndSort();
        window.scrollTo({ top: 0, behavior: "smooth" });
    });
    pag.appendChild(next);

    // page info
    const info = document.createElement("span");
    info.className = "page-info";
    info.textContent = "PAGE " + currentPage + " / " + totalPages;
    pag.appendChild(info);
}

// helper to compute which page numbers to show
function getPaginationRange(current, total) {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);

    const result = [];
    result.push(1);

    if (current > 3) result.push("...");

    const lo = Math.max(2, current - 1);
    const hi = Math.min(total - 1, current + 1);
    for (let i = lo; i <= hi; i++) result.push(i);

    if (current < total - 2) result.push("...");
    result.push(total);

    return result;
}

// ----- stock card -----
async function getStockData(symbol) {
    const url = "https://www.alphavantage.co/query?function=TIME_SERIES_DAILY&symbol=" + symbol + "&apikey=" + STOCK_API_KEY;

    try {
        const response  = await fetch(url);
        const data      = await response.json();
        const timeSeries = data["Time Series (Daily)"];

        if (!timeSeries) throw new Error("No data returned");

        const dates = Object.keys(timeSeries);
        const latest = parseFloat(timeSeries[dates[0]]?.["4. close"]);
        const prev   = parseFloat(timeSeries[dates[1]]?.["4. close"]);
        const oneM   = parseFloat(timeSeries[dates[Math.min(29, dates.length - 1)]]?.["4. close"]);
        const twoM   = parseFloat(timeSeries[dates[Math.min(59, dates.length - 1)]]?.["4. close"]);
        const threeM = parseFloat(timeSeries[dates[Math.min(89, dates.length - 1)]]?.["4. close"]);
        const vol    = timeSeries[dates[0]]?.["5. volume"];

        const changePct = ((latest - prev) / prev) * 100;
        const chg = fmtChange(changePct);

        // last 15 closes for the sparkline (oldest → newest)
        const sparkValues = dates.slice(0, 15).reverse().map(d => parseFloat(timeSeries[d]["4. close"]));

        const card = document.createElement("div");
        card.className = "card stock-card";
        if (watchlist.includes(symbol)) card.classList.add("watchlisted");

        card.innerHTML = `
            <div class="card-header">
                <span class="card-symbol">${symbol}</span>
                <span class="card-type-badge badge-stock">STOCK</span>
                <button class="watchlist-btn ${watchlist.includes(symbol) ? "active" : ""}" title="Toggle Watchlist">★</button>
            </div>
            <div class="card-price-row">
                <span class="card-price">${fmtPrice(latest)}</span>
                <span class="card-change ${chg.cls}">${chg.text}</span>
            </div>
            <div class="sparkline-wrap">
                <div class="sparkline-label">15-DAY TREND</div>
                ${buildSparkline(sparkValues)}
            </div>
            <div class="card-body">
                <div class="card-row">
                    <span class="row-label">1M AGO</span>
                    <span class="row-value">${fmtPrice(oneM)}</span>
                </div>
                <div class="card-row">
                    <span class="row-label">2M AGO</span>
                    <span class="row-value">${fmtPrice(twoM)}</span>
                </div>
                <div class="card-row">
                    <span class="row-label">3M AGO</span>
                    <span class="row-value">${fmtPrice(threeM)}</span>
                </div>
                <div class="card-row">
                    <span class="row-label">VOLUME</span>
                    <span class="row-value">${vol ? Number(vol).toLocaleString() : "--"}</span>
                </div>
            </div>
        `;

        card.querySelector(".watchlist-btn").addEventListener("click", () => toggleWatchlist(symbol));

        const volumeNum = vol ? Number(vol) : 0;
        allCards.push({ symbol, type: "stock", price: latest, change: changePct, volume: volumeNum, element: card });

    } catch (err) {
        const card = document.createElement("div");
        card.className = "card stock-card";
        card.innerHTML = `
            <div class="card-header">
                <span class="card-symbol">${symbol}</span>
                <span class="card-type-badge badge-stock">STOCK</span>
            </div>
            <div class="card-error">⚠ FAILED TO LOAD DATA<br><small>${err.message}</small></div>
        `;
        allCards.push({ symbol, type: "stock", price: 0, change: 0, volume: 0, element: card });
    }

    loadedCount++;
    updateProgress();
    updateStats();
    applyFiltersAndSort();
}

// ----- crypto card -----
async function getCryptoData(coinId, symbol) {
    const url = "https://api.coingecko.com/api/v3/coins/" + coinId + "?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false&sparkline=true";

    try {
        const response = await fetch(url);
        const data = await response.json();
        const md = data.market_data;

        const price     = md.current_price.usd;
        const changePct = md.price_change_percentage_24h;
        const marketCap = md.market_cap.usd;
        const volume    = md.total_volume.usd;
        const high24    = md.high_24h.usd;
        const low24     = md.low_24h.usd;
        const name      = data.name;

        const chg = fmtChange(changePct);

        let sparkHtml = "";
        if (md.sparkline_7d?.price?.length) {
            // downsample a bit so the line isn't too noisy
            const sp = md.sparkline_7d.price.filter((_, i) => i % 4 === 0);
            sparkHtml = `
            <div class="sparkline-wrap">
                <div class="sparkline-label">7-DAY TREND</div>
                ${buildSparkline(sp)}
            </div>`;
        }

        const card = document.createElement("div");
        card.className = "card crypto-card";
        if (watchlist.includes(symbol)) card.classList.add("watchlisted");

        card.innerHTML = `
            <div class="card-header">
                <span class="card-symbol">${symbol}</span>
                <span class="card-type-badge badge-crypto">CRYPTO</span>
                <button class="watchlist-btn ${watchlist.includes(symbol) ? "active" : ""}" title="Toggle Watchlist">★</button>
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

        card.querySelector(".watchlist-btn").addEventListener("click", () => toggleWatchlist(symbol));

        allCards.push({ symbol, name, type: "crypto", price, change: changePct, volume, element: card });

    } catch (err) {
        const card = document.createElement("div");
        card.className = "card crypto-card";
        card.innerHTML = `
            <div class="card-header">
                <span class="card-symbol">${symbol}</span>
                <span class="card-type-badge badge-crypto">CRYPTO</span>
            </div>
            <div class="card-error">⚠ FAILED TO LOAD DATA<br><small>${err.message}</small></div>
        `;
        allCards.push({ symbol, type: "crypto", price: 0, change: 0, volume: 0, element: card });
    }

    loadedCount++;
    updateProgress();
    updateStats();
    applyFiltersAndSort();
}

// ----- controls wiring -----
function setupControls() {

    // search with debounce — avoids re-filtering on every keystroke
    const searchInput = document.getElementById("searchInput");
    const searchClear = document.getElementById("searchClear");

    searchInput.addEventListener("input", e => {
        const val = e.target.value.trim();
        searchClear.classList.toggle("visible", val.length > 0);

        clearTimeout(searchDebounceTimer);
        searchDebounceTimer = setTimeout(() => {
            searchQuery = val;
            currentPage = 1;
            applyFiltersAndSort();
        }, 300);
    });

    searchClear.addEventListener("click", () => {
        searchInput.value = "";
        searchClear.classList.remove("visible");
        searchQuery = "";
        currentPage = 1;
        applyFiltersAndSort();
    });

    // type filter buttons
    document.querySelectorAll(".filter-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            const f = btn.dataset.filter;

            if (f === "watchlist") {
                const wasActive = btn.classList.contains("active");
                btn.classList.toggle("active");
                currentFilter = wasActive ? "all" : "watchlist";
                // clear the all/stock/crypto active state when switching to watchlist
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

            currentPage = 1;
            applyFiltersAndSort();
        });
    });

    // sort buttons
    document.querySelectorAll(".sort-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            currentSort = btn.dataset.sort;
            document.querySelectorAll(".sort-btn").forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            currentPage = 1;
            applyFiltersAndSort();
        });
    });

    // price range filter
    document.getElementById("priceRangeFilter").addEventListener("change", e => {
        priceRange = e.target.value;
        currentPage = 1;
        applyFiltersAndSort();
    });

    // theme toggle — also persists preference to localStorage
    const themeToggle = document.getElementById("themeToggle");
    const savedTheme = localStorage.getItem("quant_theme");
    if (savedTheme) {
        document.documentElement.setAttribute("data-theme", savedTheme);
        themeToggle.textContent = savedTheme === "dark" ? "◑ DARK" : "◑ LIGHT";
    }

    themeToggle.addEventListener("click", () => {
        const html = document.documentElement;
        const isDark = html.getAttribute("data-theme") === "dark";
        const next = isDark ? "light" : "dark";
        html.setAttribute("data-theme", next);
        themeToggle.textContent = next === "dark" ? "◑ DARK" : "◑ LIGHT";
        localStorage.setItem("quant_theme", next);
    });
}

// ----- init -----
function init() {
    totalToLoad = stocks.length + cryptos.length;

    startClock();
    setupControls();
    updateStats();

    // kick off all fetches — cards appear as they load
    stocks.forEach(s => getStockData(s.id));
    cryptos.forEach(c => getCryptoData(c.id, c.symbol));
}

init();
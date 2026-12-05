const BINANCE_REST = "https://api.binance.com/api/v3";
const BINANCE_WS = "wss://stream.binance.com:9443/ws";
const STORAGE_KEY = "tradeguard-ai-state-v1";

const assets = {
  BTCUSDT: { label: "BTC/USDT", name: "Bitcoin", decimals: 2, seed: 1.2 },
  ETHUSDT: { label: "ETH/USDT", name: "Ethereum", decimals: 2, seed: 2.8 },
  PAXGUSDT: { label: "PAXG/USDT", name: "Ouro digital", decimals: 2, seed: 4.6 },
  EURUSDT: { label: "EUR/USDT", name: "Euro / dólar", decimals: 4, seed: 7.1 },
};

const defaultState = {
  symbol: "BTCUSDT",
  interval: "5m",
  bankroll: 1000,
  currency: "BRL",
  riskPct: 1.5,
  dailyLimitPct: 3.5,
  stopWinPct: 5,
  dailyPnl: 0,
  tradeCount: 0,
  checklist: [false, false, false],
};

const state = { ...defaultState, ...(loadPersisted() || {}) };
state.currency = state.currency === "USD" ? "USD" : "BRL";
state.checklist = Array.isArray(state.checklist) ? [0, 1, 2].map((index) => Boolean(state.checklist[index])) : [...defaultState.checklist];
state.bankroll = Number.isFinite(Number(state.bankroll)) ? Math.max(0, Number(state.bankroll)) : defaultState.bankroll;
state.riskPct = Number.isFinite(Number(state.riskPct)) ? Math.min(Math.max(Number(state.riskPct), 1), 2) : defaultState.riskPct;
state.dailyLimitPct = Number.isFinite(Number(state.dailyLimitPct)) ? Math.min(Math.max(Number(state.dailyLimitPct), 3), 4) : defaultState.dailyLimitPct;
state.stopWinPct = Number.isFinite(Number(state.stopWinPct)) ? Math.min(Math.max(Number(state.stopWinPct), 4), 6) : defaultState.stopWinPct;
state.dailyPnl = Number.isFinite(Number(state.dailyPnl)) ? Number(state.dailyPnl) : 0;
state.tradeCount = Number.isFinite(Number(state.tradeCount)) ? Math.max(0, Number(state.tradeCount)) : 0;
let chart;
let candleSeries;
let ema9Series;
let ema21Series;
let upperSeries;
let middleSeries;
let lowerSeries;
let socket;
let socketReconnect;
let currentCandles = [];
let currentAnalysis = null;
let watchData = {};
let toastTimer;

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const money = (value, currency = state.currency) => new Intl.NumberFormat("pt-BR", { style: "currency", currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value) || 0);
const compactNumber = (value) => new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(Number(value) || 0);
const priceFormat = (value, symbol = state.symbol) => {
  const decimals = assets[symbol]?.decimals ?? 2;
  return new Intl.NumberFormat("pt-BR", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(Number(value) || 0);
};
const percentFormat = (value, digits = 2) => `${Number(value || 0).toFixed(digits).replace(".", ",")}%`;
const clamp = (number, min, max) => Math.min(Math.max(number, min), max);

function loadPersisted() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "null"); } catch { return null; }
}

function persist() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state })); } catch { /* localStorage can be unavailable in private contexts */ }
}

function seededRandom(seed) {
  let value = Math.sin(seed) * 10000;
  return value - Math.floor(value);
}

function demoCandles(symbol, interval, limit = 180) {
  const asset = assets[symbol] || assets.BTCUSDT;
  const starts = { "5m": 300000, "15m": 900000, "1h": 3600000 };
  const step = starts[interval] || starts["5m"];
  const bases = { BTCUSDT: 69420, ETHUSDT: 3520, PAXGUSDT: 2650, EURUSDT: 1.08 };
  let price = bases[symbol] || 100;
  const now = Math.floor(Date.now() / step) * step;
  const output = [];
  for (let i = limit; i > 0; i -= 1) {
    const index = limit - i;
    const wave = Math.sin((index + asset.seed * 5) / 11) * price * 0.0023;
    const drift = Math.cos((index + asset.seed) / 23) * price * 0.0011;
    const noise = (seededRandom(index * 19.31 + asset.seed) - .5) * price * .0028;
    const open = price;
    const close = Math.max(price * .94, price + wave + drift + noise);
    const high = Math.max(open, close) + Math.abs(noise) + price * (.0008 + seededRandom(index * 2.1) * .002);
    const low = Math.min(open, close) - Math.abs(noise) - price * (.0008 + seededRandom(index * 3.8) * .002);
    const volume = (bases[symbol] > 100 ? 80 : 1800) * (1 + seededRandom(index * 6.3 + asset.seed) * 2.5) * (1 + Math.abs(close - open) / price * 80);
    output.push({ time: Math.floor((now - i * step) / 1000), open, high, low, close, volume, closed: true });
    price = close;
  }
  return output;
}

function normalizeKline(row) {
  return { time: Math.floor(Number(row[0]) / 1000), open: Number(row[1]), high: Number(row[2]), low: Number(row[3]), close: Number(row[4]), volume: Number(row[5]), closed: true };
}

async function fetchCandles(symbol = state.symbol, interval = state.interval) {
  const url = `${BINANCE_REST}/klines?symbol=${symbol}&interval=${interval}&limit=180`;
  try {
    const response = await fetch(url, { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error(`Binance respondeu ${response.status}`);
    const rows = await response.json();
    if (!Array.isArray(rows) || rows.length < 40) throw new Error("Série insuficiente");
    return { candles: rows.map(normalizeKline), live: true };
  } catch (error) {
    console.info("Usando série demonstrativa:", error.message);
    return { candles: demoCandles(symbol, interval), live: false };
  }
}

function ema(values, period) {
  const result = Array(values.length).fill(null);
  if (values.length < period) return result;
  const multiplier = 2 / (period + 1);
  let average = values.slice(0, period).reduce((sum, value) => sum + value, 0) / period;
  result[period - 1] = average;
  for (let i = period; i < values.length; i += 1) {
    average = (values[i] - average) * multiplier + average;
    result[i] = average;
  }
  return result;
}

function rsi(values, period = 14) {
  const result = Array(values.length).fill(null);
  if (values.length <= period) return result;
  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i += 1) {
    const change = values[i] - values[i - 1];
    gains += Math.max(change, 0);
    losses += Math.max(-change, 0);
  }
  let avgGain = gains / period;
  let avgLoss = losses / period;
  result[period] = avgLoss === 0 ? 100 : 100 - (100 / (1 + avgGain / avgLoss));
  for (let i = period + 1; i < values.length; i += 1) {
    const change = values[i] - values[i - 1];
    avgGain = ((avgGain * (period - 1)) + Math.max(change, 0)) / period;
    avgLoss = ((avgLoss * (period - 1)) + Math.max(-change, 0)) / period;
    result[i] = avgLoss === 0 ? 100 : 100 - (100 / (1 + avgGain / avgLoss));
  }
  return result;
}

function bollinger(values, period = 20, multiplier = 2) {
  const middle = Array(values.length).fill(null);
  const upper = Array(values.length).fill(null);
  const lower = Array(values.length).fill(null);
  for (let i = period - 1; i < values.length; i += 1) {
    const slice = values.slice(i - period + 1, i + 1);
    const average = slice.reduce((sum, value) => sum + value, 0) / period;
    const variance = slice.reduce((sum, value) => sum + (value - average) ** 2, 0) / period;
    const deviation = Math.sqrt(variance);
    middle[i] = average;
    upper[i] = average + deviation * multiplier;
    lower[i] = average - deviation * multiplier;
  }
  return { middle, upper, lower };
}

function atr(candles, period = 14) {
  const trueRanges = candles.map((candle, index) => {
    if (index === 0) return candle.high - candle.low;
    const previous = candles[index - 1].close;
    return Math.max(candle.high - candle.low, Math.abs(candle.high - previous), Math.abs(candle.low - previous));
  });
  const result = Array(candles.length).fill(null);
  if (trueRanges.length < period) return result;
  let average = trueRanges.slice(0, period).reduce((sum, value) => sum + value, 0) / period;
  result[period - 1] = average;
  for (let i = period; i < trueRanges.length; i += 1) {
    average = ((average * (period - 1)) + trueRanges[i]) / period;
    result[i] = average;
  }
  return result;
}

function average(values) { return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0; }

function analyze(candles) {
  const closes = candles.map((candle) => candle.close);
  const volumes = candles.map((candle) => candle.volume);
  const ema9 = ema(closes, 9);
  const ema21 = ema(closes, 21);
  const rsiValues = rsi(closes, 14);
  const bands = bollinger(closes, 20, 2);
  const atrValues = atr(candles, 14);
  const index = candles.length - 1;
  const previousIndex = Math.max(0, index - 1);
  const last = candles[index];
  const previous = candles[previousIndex];
  const recent = candles.slice(-20);
  const avgVolume = average(volumes.slice(-21, -1));
  const volumeRatio = avgVolume ? last.volume / avgVolume : 1;
  const trendUp = ema9[index] > ema21[index];
  const trendDown = ema9[index] < ema21[index];
  const latestRsi = rsiValues[index] || 50;
  const upper = bands.upper[index] || last.close;
  const middle = bands.middle[index] || last.close;
  const lower = bands.lower[index] || last.close;
  const pricePosition = upper !== lower ? (last.close - lower) / (upper - lower) : .5;
  const nearLowerOrMiddle = last.close <= middle * 1.008 && last.close >= lower * .985;
  const nearMiddleOrUpper = last.close >= middle * .992 && last.close <= upper * 1.02;
  const volumeGrowing = volumeRatio > 1.04;
  const bullishCandle = last.close >= last.open || last.close > previous.close;
  const bearishCandle = last.close <= last.open || last.close < previous.close;
  const compression = Math.abs(ema9[index] - ema21[index]) / last.close < .0012;
  const rejectionUp = nearMiddleOrUpper && bearishCandle;
  const buyScore = [trendUp, latestRsi >= 40 && latestRsi <= 65, nearLowerOrMiddle, volumeGrowing && bullishCandle].filter(Boolean).length;
  const sellScore = [trendDown, latestRsi >= 35 && latestRsi <= 60, rejectionUp, volumeGrowing && bearishCandle].filter(Boolean).length;
  let type = "neutral";
  if (!compression && buyScore >= 3 && latestRsi <= 70) type = "buy";
  if (!compression && sellScore >= 3 && latestRsi >= 30) type = "sell";
  if (latestRsi > 75 || latestRsi < 25 || (buyScore >= 2 && sellScore >= 2)) type = "neutral";

  const recentLow = Math.min(...recent.map((candle) => candle.low));
  const recentHigh = Math.max(...recent.map((candle) => candle.high));
  const range = atrValues[index] || Math.abs(last.high - last.low) || last.close * .008;
  const entry = last.close;
  let stop = entry - range * 1.2;
  let target = entry + (entry - stop) * 2;
  if (type === "sell") {
    stop = entry + range * 1.2;
    target = entry - (stop - entry) * 2;
  }
  if (type === "buy") stop = Math.min(stop, recentLow - range * .08);
  if (type === "sell") stop = Math.max(stop, recentHigh + range * .08);
  const riskDistance = Math.max(Math.abs(entry - stop), entry * .002);
  stop = type === "sell" ? entry + riskDistance : entry - riskDistance;
  target = type === "sell" ? entry - riskDistance * 2 : entry + riskDistance * 2;
  const confidence = type === "buy" ? 68 + buyScore * 6 : type === "sell" ? 68 + sellScore * 6 : 48 + Math.max(buyScore, sellScore) * 4;

  let reason;
  if (type === "buy") reason = `Tendência de alta confirmada pela EMA 9 acima da 21, RSI saudável em ${Math.round(latestRsi)} e ${volumeGrowing ? "volume participando" : "preço respeitando a estrutura"}.`;
  else if (type === "sell") reason = `Tendência de baixa com rejeição na região superior, RSI em ${Math.round(latestRsi)} e ${volumeGrowing ? "volume vendedor acima da média" : "candle ainda pedindo confirmação"}.`;
  else if (latestRsi > 75) reason = `RSI em ${Math.round(latestRsi)} indica sobrecompra. Mesmo com tendência, a regra de proteção pede esperar um respiro.`;
  else if (latestRsi < 30) reason = `RSI em ${Math.round(latestRsi)} indica sobrevenda. O preço pode reagir, mas ainda não há confluência suficiente para arriscar.`;
  else if (compression) reason = "As médias estão muito próximas e o mercado parece lateralizado. Sem vantagem clara, a melhor entrada é nenhuma entrada.";
  else reason = `Os indicadores estão conflitantes: EMA ${trendUp ? "aponta alta" : "aponta baixa"}, mas preço e volume não confirmam a região de entrada.`;

  return { ema9, ema21, rsiValues, bands, atrValues, latestRsi, volumeRatio, pricePosition, trendUp, trendDown, upper, middle, lower, recentLow, recentHigh, entry, stop, target, type, confidence: clamp(confidence, 45, 94), buyScore, sellScore, reason, last, previous, compression };
}

function initChart() {
  const container = $("#price-chart");
  if (!container || !window.LightweightCharts) return;
  chart = LightweightCharts.createChart(container, {
    width: container.clientWidth,
    height: container.clientHeight,
    layout: { background: { color: "transparent" }, textColor: "#71829d", fontFamily: "IBM Plex Mono, monospace", fontSize: 9 },
    grid: { vertLines: { color: "rgba(145,174,220,.045)" }, horzLines: { color: "rgba(145,174,220,.06)" } },
    rightPriceScale: { borderColor: "rgba(145,174,220,.12)", scaleMargins: { top: .1, bottom: .12 } },
    timeScale: { borderColor: "rgba(145,174,220,.12)", timeVisible: true, secondsVisible: false, rightOffset: 5, barSpacing: 7 },
    crosshair: { mode: LightweightCharts.CrosshairMode.Normal, vertLine: { color: "rgba(110,168,255,.35)", labelBackgroundColor: "#203a62" }, horzLine: { color: "rgba(110,168,255,.35)", labelBackgroundColor: "#203a62" } },
  });
  candleSeries = chart.addCandlestickSeries({ upColor: "#74e6a4", downColor: "#ff7e8b", borderUpColor: "#74e6a4", borderDownColor: "#ff7e8b", wickUpColor: "#74e6a4", wickDownColor: "#ff7e8b", priceLineVisible: false });
  ema9Series = chart.addLineSeries({ color: "#6ea8ff", lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false });
  ema21Series = chart.addLineSeries({ color: "#f2c873", lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false });
  upperSeries = chart.addLineSeries({ color: "rgba(84,225,208,.55)", lineWidth: 1, lineStyle: LightweightCharts.LineStyle.Dotted, priceLineVisible: false, lastValueVisible: false });
  middleSeries = chart.addLineSeries({ color: "rgba(84,225,208,.35)", lineWidth: 1, priceLineVisible: false, lastValueVisible: false });
  lowerSeries = chart.addLineSeries({ color: "rgba(84,225,208,.55)", lineWidth: 1, lineStyle: LightweightCharts.LineStyle.Dotted, priceLineVisible: false, lastValueVisible: false });
  const resizeObserver = new ResizeObserver(() => chart.applyOptions({ width: container.clientWidth, height: container.clientHeight }));
  resizeObserver.observe(container);
}

function lineData(values, candles) { return values.map((value, index) => value === null ? null : ({ time: candles[index].time, value })).filter(Boolean); }

function updateChart(candles, analysis) {
  if (!chart || !candleSeries) return;
  candleSeries.setData(candles.map(({ time, open, high, low, close }) => ({ time, open, high, low, close })));
  ema9Series.setData(lineData(analysis.ema9, candles));
  ema21Series.setData(lineData(analysis.ema21, candles));
  upperSeries.setData(lineData(analysis.bands.upper, candles));
  middleSeries.setData(lineData(analysis.bands.middle, candles));
  lowerSeries.setData(lineData(analysis.bands.lower, candles));
  chart.timeScale().fitContent();
}

function setText(selector, value) { const element = $(selector); if (element) element.textContent = value; }
function setWidth(selector, value) { const element = $(selector); if (element) element.style.width = `${clamp(value, 0, 100)}%`; }
function riskLockReason() {
  const dailyLimit = state.bankroll * state.dailyLimitPct / 100;
  const stopWin = state.bankroll * state.stopWinPct / 100;
  if (dailyLimit > 0 && Math.max(0, -state.dailyPnl) >= dailyLimit) return "O stop loss diário foi atingido. Feche a corretora e encerre a sessão.";
  if (stopWin > 0 && state.dailyPnl >= stopWin) return "A meta de stop win foi atingida. Considere encerrar e proteger o lucro.";
  if (state.checklist.some((checked) => !checked)) return "Complete o checklist mental para liberar a leitura acionável.";
  return "";
}
function setSignalTheme(type) {
  const card = $("#decision-card");
  const label = $("#decision-label");
  const badge = $("#signal-badge");
  const orb = $("#signal-orb");
  card?.classList.remove("signal-buy", "signal-sell", "signal-neutral");
  card?.classList.add(`signal-${type}`);
  if (type === "buy") { label.textContent = "COMPRA"; badge.textContent = "CALL / LONG"; orb.style.background = "var(--green)"; }
  else if (type === "sell") { label.textContent = "VENDA"; badge.textContent = "PUT / SHORT"; orb.style.background = "var(--red)"; }
  else { label.textContent = "AGUARDAR"; badge.textContent = "NEUTRO"; orb.style.background = "var(--amber)"; }
}

function updateDecision(analysis) {
  const { type, confidence, entry, stop, target, reason, latestRsi, volumeRatio, trendUp, pricePosition } = analysis;
  const lockReason = riskLockReason();
  const isLocked = Boolean(lockReason);
  setSignalTheme(isLocked ? "neutral" : type);
  setText("#decision-eyebrow", `SINAL ATUAL · ${assets[state.symbol].label} · ${state.interval}`);
  setText("#decision-description", isLocked ? lockReason : type === "buy" ? "Confluência de tendência, força e participação. A entrada só vale com risco aceito." : type === "sell" ? "A leitura favorece pressão vendedora, mas o tamanho do risco vem antes do clique." : "O mercado ainda não oferece vantagem estatística limpa. Preservar capital também é uma decisão.");
  setText("#confidence-pill", isLocked ? "leitura bloqueada" : `confiança ${confidence}%`);
  setText("#entry-value", isLocked ? "bloqueado" : priceFormat(entry));
  setText("#stop-value", isLocked ? "bloqueado" : priceFormat(stop));
  setText("#target-value", isLocked ? "bloqueado" : priceFormat(target));
  setText("#decision-reason", "");
  const reasonElement = $("#decision-reason");
  reasonElement.innerHTML = `<span class="reason-icon">↳</span><span>${isLocked ? lockReason : reason}</span>`;
  setText("#signal-timestamp", new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }));
  setWidth("#risk-rail-fill", type === "buy" ? 66 : type === "sell" ? 23 : 47);
  setText("#indicator-health", type === "neutral" ? "AGUARDAR" : type === "buy" ? "CONFLUÊNCIA LONG" : "CONFLUÊNCIA SHORT");
  setText("#ema-value", `${trendUp ? "9 > 21" : "9 < 21"}`);
  setText("#ema-status", trendUp ? "alta" : "baixa");
  setWidth("#ema-bar", trendUp ? 72 : 35);
  setText("#rsi-value", compactNumber(latestRsi));
  setText("#rsi-status", latestRsi > 70 ? "sobrecompra" : latestRsi < 30 ? "sobrevenda" : "saudável");
  setWidth("#rsi-bar", latestRsi);
  setText("#bb-value", `${Math.round(pricePosition * 100)}%`);
  setText("#bb-status", pricePosition > .75 ? "faixa alta" : pricePosition < .25 ? "faixa baixa" : "faixa média");
  setWidth("#bb-bar", pricePosition * 100);
  setText("#volume-value", `${volumeRatio.toFixed(2).replace(".", ",")}×`);
  setText("#volume-status", volumeRatio > 1.04 ? "crescente" : "normal");
  setWidth("#volume-bar", clamp(volumeRatio * 48, 8, 100));
  setText("#resistance-value", priceFormat(analysis.recentHigh));
  setText("#support-value", priceFormat(analysis.recentLow));
}

function updateRiskPanel() {
  const bankroll = Math.max(0, Number(state.bankroll) || 0);
  const dailyLimit = bankroll * (Number(state.dailyLimitPct) || 0) / 100;
  const stopWin = bankroll * (Number(state.stopWinPct) || 0) / 100;
  const tradeRisk = bankroll * (Number(state.riskPct) || 0) / 100;
  const lossUsed = Math.max(0, -state.dailyPnl);
  const usedPct = dailyLimit ? lossUsed / dailyLimit * 100 : 0;
  const winPct = stopWin ? Math.max(0, state.dailyPnl) / stopWin * 100 : 0;
  const blocked = lossUsed >= dailyLimit && dailyLimit > 0;
  const profitableStop = state.dailyPnl >= stopWin && stopWin > 0;
  const currencySymbol = state.currency === "USD" ? "$" : "R$";
  setText("#currency-prefix", currencySymbol); setText("#trade-currency-prefix", currencySymbol);
  setText("#bankroll-value", money(bankroll));
  setText("#daily-pnl-value", `${money(state.dailyPnl)} / ${money(dailyLimit)}`);
  setText("#daily-limit-label", `limite ${String(state.dailyLimitPct).replace(".", ",")}%`);
  setText("#trade-risk-value", money(tradeRisk)); setText("#trade-risk-pct", `${String(state.riskPct).replace(".", ",")}% da banca`);
  setText("#stop-win-value", `+${money(stopWin)}`); setText("#stop-win-pct", `meta de +${String(state.stopWinPct).replace(".", ",")}%`);
  setText("#risk-foot-copy", `Você pode perder até 10 trades iguais sem quebrar a banca.`);
  setWidth("#daily-meter-fill", usedPct); $("#daily-meter-fill")?.classList.toggle("is-danger", usedPct >= 72);
  setText("#journal-pnl", money(state.dailyPnl)); setText("#journal-pnl-copy", state.tradeCount ? `${state.tradeCount} resultado${state.tradeCount > 1 ? "s" : ""} registrado${state.tradeCount > 1 ? "s" : ""}` : "Nenhum resultado registrado");
  const remaining = clamp(100 - usedPct, 0, 100);
  setText("#journal-progress-label", blocked ? "limite atingido" : `${Math.round(remaining)}% de margem`);
  setWidth("#journal-progress-fill", state.dailyPnl >= 0 ? Math.min(100, winPct) : usedPct);
  $("#journal-progress-fill")?.classList.toggle("is-danger", blocked || usedPct > 0);
  setText("#journal-limit-copy", `Limite de perda: ${money(dailyLimit)}`); setText("#journal-stopwin-copy", `Stop win: +${money(stopWin)}`);
  $("#balance-badge").textContent = blocked ? "BLOQUEADA" : profitableStop ? "STOP WIN" : "PROTEGIDA";
  $("#balance-badge").classList.toggle("is-locked", blocked);
  $("#lockout-alert").hidden = !blocked;
  if (blocked) { $("#balance-badge").style.color = "var(--red)"; } else { $("#balance-badge").style.color = profitableStop ? "var(--amber)" : "var(--green)"; }
  setText("#settings-risk-copy", `${String(state.riskPct).replace(".", ",")}%`); setText("#ten-losses-copy", `${String((state.riskPct * 10).toFixed(1)).replace(".", ",")}%`);
  $("#bankroll-input").value = state.bankroll; $("#currency-input").value = state.currency; $("#risk-pct-input").value = state.riskPct; $("#daily-limit-input").value = state.dailyLimitPct; $("#stop-win-input").value = state.stopWinPct;
  $("#trade-amount").value = Number($("#trade-amount").value) || tradeRisk;
}

function updateChecklist() {
  const checked = state.checklist.filter(Boolean).length;
  setText("#checklist-status", `${checked} / 3`);
  const button = $("#validate-analysis");
  const lockReason = riskLockReason();
  button.disabled = checked !== 3 || Boolean(lockReason);
  button.innerHTML = lockReason && checked === 3 ? "Leitura bloqueada pelo limite <span>!</span>" : "Validar checklist e liberar leitura <span>→</span>";
  $$('[data-check]').forEach((input, index) => { input.checked = Boolean(state.checklist[index]); });
}

function updateWatchItem(symbol, price, change, isLive = true) {
  watchData[symbol] = { price, change, isLive };
  setText(`[data-watch-price="${symbol}"]`, priceFormat(price, symbol));
  const changeElement = $(`[data-watch-change="${symbol}"]`);
  if (changeElement) { changeElement.textContent = `${change >= 0 ? "+" : ""}${Number(change).toFixed(2).replace(".", ",")}%`; changeElement.classList.toggle("is-positive", change >= 0); changeElement.classList.toggle("is-negative", change < 0); }
}

function updateMarketMeta(candles, isLive) {
  const analysis = currentAnalysis;
  const first = candles[0]?.close || analysis?.last.close || 0;
  const last = analysis?.last.close || first;
  const change = first ? ((last - first) / first) * 100 : 0;
  setText("#live-price", priceFormat(last));
  setText("#price-change", `${change >= 0 ? "+" : ""}${change.toFixed(2).replace(".", ",")}% no período`);
  setText("#market-status", isLive ? "Binance conectada" : "Modo demonstrativo ativo");
  setText("#last-update", `Última leitura ${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`);
  setText("#candle-count", `${candles.length} candles`);
  setText("#chart-asset", `${assets[state.symbol].label} `);
  const chartAsset = $("#chart-asset");
  if (chartAsset) chartAsset.innerHTML = `${assets[state.symbol].label} <span>· Binance spot</span>`;
}

function closeSocket() { if (socket) { socket.onclose = null; socket.close(); socket = null; } if (socketReconnect) clearTimeout(socketReconnect); }

function openSocket() {
  closeSocket();
  const stream = `${state.symbol.toLowerCase()}@kline_${state.interval}`;
  try {
    socket = new WebSocket(`${BINANCE_WS}/${stream}`);
    socket.onmessage = (event) => {
      const payload = JSON.parse(event.data);
      const kline = payload.k;
      if (!kline || kline.s !== state.symbol) return;
      const candle = { time: Math.floor(kline.t / 1000), open: Number(kline.o), high: Number(kline.h), low: Number(kline.l), close: Number(kline.c), volume: Number(kline.v), closed: Boolean(kline.x) };
      const lastIndex = currentCandles.length - 1;
      if (currentCandles[lastIndex]?.time === candle.time) currentCandles[lastIndex] = candle; else currentCandles.push(candle);
      if (currentCandles.length > 180) currentCandles.shift();
      currentAnalysis = analyze(currentCandles);
      updateChart(currentCandles, currentAnalysis); updateDecision(currentAnalysis); updateMarketMeta(currentCandles, true);
      updateWatchItem(state.symbol, candle.close, ((candle.close - candle.open) / candle.open) * 100, true);
    };
    socket.onerror = () => socket.close();
    socket.onclose = () => { setText("#market-status", "Reconectando dados públicos…"); socketReconnect = setTimeout(() => { if (state.symbol && document.visibilityState !== "hidden") openSocket(); }, 5000); };
  } catch { /* fallback remains available */ }
}

async function loadMarket() {
  $("#chart-loading").classList.remove("is-hidden");
  closeSocket();
  const requestSymbol = state.symbol;
  const requestInterval = state.interval;
  const result = await fetchCandles(requestSymbol, requestInterval);
  if (requestSymbol !== state.symbol || requestInterval !== state.interval) return;
  currentCandles = result.candles;
  currentAnalysis = analyze(currentCandles);
  updateChart(currentCandles, currentAnalysis); updateDecision(currentAnalysis); updateMarketMeta(currentCandles, result.live);
  updateWatchItem(state.symbol, currentAnalysis.last.close, ((currentAnalysis.last.close - currentAnalysis.previous.close) / currentAnalysis.previous.close) * 100, result.live);
  $("#chart-loading").classList.add("is-hidden");
  if (result.live) openSocket();
}

async function loadWatchlist() {
  const symbols = Object.keys(assets);
  await Promise.all(symbols.map(async (symbol) => {
    try {
      const response = await fetch(`${BINANCE_REST}/ticker/24hr?symbol=${symbol}`);
      if (!response.ok) throw new Error("ticker indisponível");
      const data = await response.json(); updateWatchItem(symbol, Number(data.lastPrice), Number(data.priceChangePercent), true);
    } catch {
      const candles = demoCandles(symbol, "5m", 5); const last = candles.at(-1); const previous = candles.at(-2); updateWatchItem(symbol, last.close, ((last.close - previous.close) / previous.close) * 100, false);
    }
  }));
}

function setActiveSymbol(symbol) {
  state.symbol = symbol;
  $$("[data-symbol]").forEach((button) => button.classList.toggle("is-selected", button.dataset.symbol === symbol));
  loadMarket(); persist();
}

function setActiveInterval(interval) {
  state.interval = interval;
  $$("[data-interval]").forEach((button) => button.classList.toggle("is-active", button.dataset.interval === interval));
  loadMarket(); persist();
}

function showToast(message, tone = "success") {
  const toast = $("#toast"); const copy = $("#toast-copy"); if (!toast || !copy) return;
  copy.textContent = message; toast.style.borderColor = tone === "error" ? "rgba(255,126,139,.4)" : "rgba(116,230,164,.3)"; toast.style.color = tone === "error" ? "var(--red)" : "var(--green)"; toast.classList.add("is-visible"); clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 3600);
}

function registerResult(kind) {
  const lockReason = riskLockReason();
  if (lockReason && !lockReason.startsWith("Complete")) { showToast(lockReason, "error"); return; }
  const rawAmount = Number($("#trade-amount").value);
  const amount = Number.isFinite(rawAmount) ? Math.max(0, rawAmount) : 0;
  if (!amount) { showToast("Informe um valor para registrar o resultado.", "error"); return; }
  state.dailyPnl += kind === "win" ? amount : -amount; state.tradeCount += 1; persist(); updateRiskPanel(); if (currentAnalysis) updateDecision(currentAnalysis);
  if (kind === "loss" && Math.max(0, -state.dailyPnl) >= state.bankroll * state.dailyLimitPct / 100) showToast("Limite atingido. Encerre a sessão agora.", "error");
  else showToast(`${kind === "win" ? "Win" : "Loss"} de ${money(amount)} registrado.`);
}

function bindEvents() {
  $$('[data-symbol]').forEach((button) => button.addEventListener("click", () => setActiveSymbol(button.dataset.symbol)));
  $$('[data-interval]').forEach((button) => button.addEventListener("click", () => setActiveInterval(button.dataset.interval)));
  $("#refresh-data").addEventListener("click", () => { loadMarket(); loadWatchlist(); showToast("Leitura atualizada com dados públicos."); });
  $$('[data-scroll]').forEach((link) => link.addEventListener("click", () => { const target = document.getElementById(link.dataset.scroll); if (target) { $$(".rail-link").forEach((item) => item.classList.toggle("is-active", item.dataset.scroll === link.dataset.scroll)); } }));
  ["bankroll-input", "risk-pct-input", "daily-limit-input", "stop-win-input"].forEach((id) => $("#" + id).addEventListener("change", (event) => {
    const parsed = Number(event.target.value);
    const value = Number.isFinite(parsed) ? parsed : 0;
    if (id === "bankroll-input") state.bankroll = Math.max(0, value);
    if (id === "risk-pct-input") state.riskPct = clamp(value, 1, 2);
    if (id === "daily-limit-input") state.dailyLimitPct = clamp(value, 3, 4);
    if (id === "stop-win-input") state.stopWinPct = clamp(value, 4, 6);
    persist(); updateRiskPanel(); if (currentAnalysis) updateDecision(currentAnalysis); showToast("Parâmetros de proteção salvos.");
  }));
  $("#currency-input").addEventListener("change", (event) => { state.currency = event.target.value === "USD" ? "USD" : "BRL"; persist(); updateRiskPanel(); showToast("Moeda de referência atualizada."); });
  $$('[data-check]').forEach((input) => input.addEventListener("change", () => { state.checklist[Number(input.dataset.check)] = input.checked; persist(); updateChecklist(); if (currentAnalysis) updateDecision(currentAnalysis); }));
  $("#validate-analysis").addEventListener("click", () => showToast("Checklist validado. A leitura está liberada — siga o risco calculado."));
  $("#register-win").addEventListener("click", () => registerResult("win"));
  $("#register-loss").addEventListener("click", () => registerResult("loss"));
  $("#reset-day").addEventListener("click", () => { state.dailyPnl = 0; state.tradeCount = 0; persist(); updateRiskPanel(); if (currentAnalysis) updateDecision(currentAnalysis); showToast("Sessão zerada. Novo dia, mesma disciplina."); });
  $("#dismiss-alert").addEventListener("click", () => { $("#lockout-alert").hidden = true; });
  $$(".rule-toggle").forEach((button) => button.addEventListener("click", () => { const item = button.closest(".rule-item"); const open = item.classList.toggle("is-open"); button.setAttribute("aria-expanded", String(open)); }));
}

function updateDate() { setText("#current-date", new Date().toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" }).replace(".", "").toUpperCase()); }

function start() {
  updateDate(); bindEvents(); initChart(); updateRiskPanel(); updateChecklist();
  loadWatchlist(); loadMarket();
}

start();

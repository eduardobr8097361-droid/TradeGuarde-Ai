const isNativeApp = Boolean(
  window.Capacitor?.isNativePlatform?.() ||
  window.Capacitor?.getPlatform?.() && window.Capacitor.getPlatform() !== "web" ||
  /Capacitor/i.test(navigator.userAgent),
);
if (isNativeApp) document.documentElement.classList.add("is-native-app");

const REST = "https://api.binance.com/api/v3";
const STORAGE_KEY = "tradeguard-ai-saas-v2";
const assets = {
  BTCUSDT: { label: "BTC/USDT", name: "Bitcoin", icon: "₿", seed: 1.2, decimals: 2 },
  ETHUSDT: { label: "ETH/USDT", name: "Ethereum", icon: "◆", seed: 2.8, decimals: 2 },
  SOLUSDT: { label: "SOL/USDT", name: "Solana", icon: "S", seed: 3.7, decimals: 2 },
  PAXGUSDT: { label: "PAXG/USDT", name: "Ouro digital", icon: "P", seed: 4.6, decimals: 2 },
  EURUSDT: { label: "EUR/USDT", name: "Euro / dólar", icon: "€", seed: 7.1, decimals: 4 },
};
function getDayKey() { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`; }
const defaultState = { horizon: "5m", autoHorizon: "5m", assetSelection: "AUTO", minConfidence: 88, minConfluence: 8, autoMarginPct: 0.04, riskMode: "INDIVIDUAL", stopLossPct: 0.10, takeProfitPct: 0.20, riskPresetActive: true, riskPresetHorizon: "5m", bankroll: 500, currency: "BRL", dailyPnl: 0, tradeCount: 0, lastScan: null, dayKey: getDayKey() };
const state = { ...defaultState, ...(readState() || {}) };
if (state.dayKey !== getDayKey()) { state.dailyPnl = 0; state.tradeCount = 0; state.dayKey = getDayKey(); }
state.horizon = ["AUTO", "2m", "3m", "4m", "5m", "10m", "15m", "30m"].includes(state.horizon) ? state.horizon : "5m";
state.autoHorizon = ["2m", "3m", "4m", "5m"].includes(state.autoHorizon) ? state.autoHorizon : "5m";
state.assetSelection = ["AUTO", ...Object.keys(assets)].includes(state.assetSelection) ? state.assetSelection : "AUTO";
state.minConfidence = [80, 85, 88, 90, 92].includes(Number(state.minConfidence)) ? Number(state.minConfidence) : 88;
state.minConfluence = [8, 9, 10].includes(Number(state.minConfluence)) ? Number(state.minConfluence) : 8;
state.autoMarginPct = [0, 0.04, 0.08, 0.12, 0.20].includes(Number(state.autoMarginPct)) ? Number(state.autoMarginPct) : 0.04;
state.stopLossPct = Number.isFinite(Number(state.stopLossPct)) && Number(state.stopLossPct) > 0 ? Number(state.stopLossPct) : 0.10;
state.takeProfitPct = Number.isFinite(Number(state.takeProfitPct)) && Number(state.takeProfitPct) > 0 ? Number(state.takeProfitPct) : 0.20;
state.riskPresetActive = state.riskPresetActive !== false;
state.riskPresetHorizon = ["2m", "3m", "4m", "5m", "10m", "15m", "30m"].includes(state.riskPresetHorizon) ? state.riskPresetHorizon : "5m";
state.riskMode = "INDIVIDUAL";
state.shortRewardRisk = 4;
state.currency = state.currency === "USD" ? "USD" : "BRL";
state.bankroll = Number.isFinite(Number(state.bankroll)) ? Math.max(0, Number(state.bankroll)) : 500;
state.dailyPnl = Number.isFinite(Number(state.dailyPnl)) ? Number(state.dailyPnl) : 0;
state.tradeCount = Number.isFinite(Number(state.tradeCount)) ? Math.max(0, Number(state.tradeCount)) : 0;
const historyPnl = (item) => { const direct = Number(item?.pnl); if (Number.isFinite(direct)) return direct; const estimated = Number(item?.estimatedPnl); if (Number.isFinite(estimated)) return estimated; const amount = Math.abs(Number(item?.amount) || 0); return item?.kind === "loss" ? -amount : item?.kind === "gain" ? amount : 0; };
state.tradeHistory = Array.isArray(state.tradeHistory) ? state.tradeHistory.filter((item) => item && ["gain", "loss", "neutral"].includes(item.kind)).slice(0, 50).map((item) => { const pnl = historyPnl(item); return { ...item, pnl, estimatedPnl: Number.isFinite(Number(item.estimatedPnl)) ? Number(item.estimatedPnl) : pnl, amount: Math.abs(Number(item.amount) || Math.abs(pnl)) }; }) : [];
let activeTab = "radar";
let scanTimer;
let countdownTimer;
let scanResults = [];
let selectedResult = null;
let scanCandles = null;
let audioContext;
const SYNC_WINDOW_SECONDS = 105;
const ENTRY_SYNC_MS = SYNC_WINDOW_SECONDS * 1000;
const EXIT_SYNC_MS = 15 * 1000;
let lastStopAlertTarget = null;
let lastExitWindowTarget = null;
let currentOutcomeRecorded = false;
let scanActive = false;
let lastScanBest = null;

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const NETWORK_TIMEOUT_MS = 12000;
function decisionProfile(minutes) {
  if (minutes <= 5) return { key: "short", label: "curto · fluxo, momentum e estrutura limpa", required: [1, 2, 3, 8] };
  if (minutes <= 15) return { key: "medium", label: "intermediário · tendência e confirmação de estrutura", required: [0, 1, 4, 6, 7] };
  return { key: "long", label: "amplo · contexto maior, tendência e níveis-chave", required: [0, 1, 4, 6, 7] };
}
function fetchWithTimeout(url, options = {}, timeoutMs = NETWORK_TIMEOUT_MS) { const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), timeoutMs); return fetch(url, { ...options, signal: controller.signal }).finally(() => clearTimeout(timer)); }
const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
const money = (value) => { const numeric = Number(value) || 0; const absolute = Math.abs(numeric); const precision = numeric !== 0 && absolute < 0.01 ? Math.min(6, Math.max(3, Math.ceil(-Math.log10(absolute)) + 1)) : 2; return new Intl.NumberFormat("pt-BR", { style: "currency", currency: state.currency, minimumFractionDigits: precision, maximumFractionDigits: precision }).format(numeric); };
const price = (value, symbol = selectedResult?.symbol || "BTCUSDT") => new Intl.NumberFormat("pt-BR", { minimumFractionDigits: assets[symbol]?.decimals ?? 2, maximumFractionDigits: assets[symbol]?.decimals ?? 2 }).format(Number(value) || 0);
const plainPrice = (value, symbol = selectedResult?.symbol || "BTCUSDT") => Number(value).toFixed(assets[symbol]?.decimals ?? 2);
const pct = (value) => `${Number(value || 0).toFixed(0)}%`;

function readState() { try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "null"); } catch { return null; } }
function saveState() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* private browser context */ } }
function setText(selector, value) { const element = $(selector); if (element) element.textContent = value; }
function syncRiskSelect(selector, value, kind) { const select = $(selector); if (!select) return; const numeric = Number(value); const match = [...select.options].find((option) => Number(option.value) === numeric); if (match) { select.value = match.value; return; } if (!Number.isFinite(numeric) || numeric <= 0) return; const formatted = numeric.toFixed(2).replace(".", ","); const option = document.createElement("option"); option.value = String(numeric); option.textContent = `${kind === "stop" ? "-" : "+"}${formatted}%`; select.append(option); select.value = option.value; }
function show(selector) { const element = $(selector); if (element) element.hidden = false; }
function hide(selector) { const element = $(selector); if (element) element.hidden = true; }
function formatSeconds(seconds) { return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`; }
function soundEnabled() { return Boolean($("#sound-alert-operation")?.checked || $("#sound-alert")?.checked); }
async function copyPrice(key, button) {
  const value = selectedResult?.[key];
  if (!Number.isFinite(Number(value))) { showToast("Faça uma análise antes de copiar.", "error"); return; }
  const text = plainPrice(value, selectedResult.symbol);
  let copied = false;
  try {
    if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); copied = true; }
  } catch { /* fallback abaixo */ }
  if (!copied) {
    const field = document.createElement("textarea"); field.value = text; field.setAttribute("readonly", ""); field.style.position = "fixed"; field.style.opacity = "0"; document.body.appendChild(field); field.select();
    try { copied = document.execCommand("copy"); } catch { copied = false; }
    field.remove();
  }
  if (!copied) { showToast("Não foi possível copiar neste navegador.", "error"); return; }
  const label = button.querySelector(".copy-label"); const original = label?.textContent || "Copiar";
  if (label) label.textContent = "Copiado!"; button.classList.add("is-copied");
  showToast(`${text} copiado para a área de transferência.`);
  clearTimeout(button.copyTimer); button.copyTimer = setTimeout(() => { if (label) label.textContent = original; button.classList.remove("is-copied"); }, 1600);
}
function triggerAlert() { if (soundEnabled()) beep(); try { navigator.vibrate?.([140, 80, 180]); } catch { /* vibração é opcional */ } }
function assessMoment(volatilityPct, volumeRatio) { const volatility = Number(volatilityPct); const volume = Number(volumeRatio); const reasons = []; if (volatility < .15) reasons.push("volatilidade abaixo de 0,15%"); if (volatility > 1.2) reasons.push("volatilidade acima de 1,20%"); else if (volatility > .85) reasons.push("volatilidade acima de 0,85%"); if (volume < .85) reasons.push("volume abaixo de 0,85x"); if (volume > 2.8) reasons.push("volume acima de 2,80x"); const bad = volatility > 1.2 || volatility < .08 || volume > 2.8; const caution = !bad && (volatility > .85 || volatility < .15 || volume < .85); const status = bad ? "RUIM" : caution ? "CAUTELA / INSTÁVEL" : "BOM"; return { status, bad, caution, blocked: status !== "BOM", reason: reasons.length ? reasons.join(" · ") : "volatilidade e volume dentro da faixa operacional" }; }

function seededRandom(seed) { const value = Math.sin(seed) * 10000; return value - Math.floor(value); }
function demoCandles(symbol, interval, limit = 180) {
  const asset = assets[symbol]; const step = Number.parseInt(interval, 10) * 60000;
  const base = { BTCUSDT: 69420, ETHUSDT: 3520, SOLUSDT: 168, PAXGUSDT: 2650, EURUSDT: 1.08 }[symbol] || 100;
  let close = base; const output = []; const now = Math.floor(Date.now() / step) * step;
  for (let i = limit; i > 0; i -= 1) {
    const n = limit - i; const wave = Math.sin((n + asset.seed * 5) / 11) * close * .0023; const drift = Math.cos((n + asset.seed) / 23) * close * .0011; const noise = (seededRandom(n * 19.31 + asset.seed) - .5) * close * .0028;
    const open = close; close = Math.max(base * .88, close + wave + drift + noise); const high = Math.max(open, close) + Math.abs(noise) + close * (.0008 + seededRandom(n * 2.1) * .002); const low = Math.min(open, close) - Math.abs(noise) - close * (.0008 + seededRandom(n * 3.8) * .002);
    output.push({ time: Math.floor((now - i * step) / 1000), open, high, low, close, volume: 100 + seededRandom(n * 6.3 + asset.seed) * 250, closed: true });
  }
  return output;
}
function normalizeKline(row) { return { time: Math.floor(Number(row[0]) / 1000), open: Number(row[1]), high: Number(row[2]), low: Number(row[3]), close: Number(row[4]), volume: Number(row[5]), closed: true }; }
function aggregateCandles(candles, minutes) {
  const bucketMs = minutes * 60000; const buckets = new Map();
  candles.forEach((candle) => { const bucket = Math.floor((candle.time * 1000) / bucketMs) * bucketMs / 1000; const current = buckets.get(bucket); if (!current) buckets.set(bucket, { time: bucket, open: candle.open, high: candle.high, low: candle.low, close: candle.close, volume: candle.volume, closed: true }); else { current.high = Math.max(current.high, candle.high); current.low = Math.min(current.low, candle.low); current.close = candle.close; current.volume += candle.volume; } });
  return [...buckets.values()].sort((a, b) => a.time - b.time);
}
async function fetchCandles(symbol, horizon) {
  const minutes = Number.parseInt(horizon, 10); const aggregated = [2, 4, 10].includes(minutes); const sourceInterval = [2, 4].includes(minutes) ? "1m" : minutes === 10 ? "5m" : horizon; const limit = aggregated ? 240 : 180;
  try {
    const response = await fetchWithTimeout(`${REST}/klines?symbol=${symbol}&interval=${sourceInterval}&limit=${limit}`, { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error(`status ${response.status}`);
    const rows = await response.json(); if (!Array.isArray(rows) || rows.length < 40) throw new Error("série curta");
    const candles = rows.map(normalizeKline); return { candles: aggregated ? aggregateCandles(candles, minutes) : candles, live: true };
  } catch (error) { console.info("Fallback demonstrativo", symbol, error.message); const source = demoCandles(symbol, sourceInterval, limit); return { candles: aggregated ? aggregateCandles(source, minutes) : source, live: false }; }
}
async function fetchTickerPrice(symbol) {
  const response = await fetchWithTimeout(`${REST}/ticker/price?symbol=${symbol}`, { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`ticker status ${response.status}`);
  const payload = await response.json(); const value = Number(payload?.price);
  if (!Number.isFinite(value) || value <= 0) throw new Error("preço inválido");
  return value;
}
function setTradePriceDisplay(result, exitPrice = null) {
  setText("#trade-entry-price", Number.isFinite(result?.entryPrice) ? price(result.entryPrice, result.symbol) : "--");
  setText("#trade-exit-price", Number.isFinite(exitPrice) ? price(exitPrice, result.symbol) : "--");
  if (!Number.isFinite(result?.entryPrice) || !Number.isFinite(exitPrice)) { setText("#trade-price-change", "--"); return; }
  const changePct = (exitPrice - result.entryPrice) / result.entryPrice * 100; const favorablePct = result.type === "sell" ? -changePct : changePct; const sign = changePct > 0 ? "+" : ""; const favorableSign = favorablePct > 0 ? "+" : ""; setText("#trade-price-change", `${sign}${changePct.toFixed(2)}%`); setText("#trade-final-favorable", `${favorableSign}${favorablePct.toFixed(2)}%`);
}
function updateLiveTradeDisplay(result, currentPrice) {
  if (!result || !Number.isFinite(currentPrice)) return;
  result.livePrice = currentPrice; setText("#trade-live-price", price(currentPrice, result.symbol));
  const entry = Number(result.entryPrice || result.entry); const changePct = entry ? (currentPrice - entry) / entry * 100 : 0; const favorablePct = result.type === "sell" ? -changePct : changePct; const sign = changePct > 0 ? "+" : ""; const favorableSign = favorablePct > 0 ? "+" : "";
  setText("#trade-live-change", `${sign}${changePct.toFixed(2)}%`); setText("#trade-live-favorable", `${favorableSign}${favorablePct.toFixed(2)}%`); setText("#trade-live-target", `Alvo: ${price(result.target, result.symbol)}`); setText("#trade-live-stop", `Stop: ${price(result.stop, result.symbol)}`); setText("#trade-live-remaining", `Tempo restante: ${formatSeconds(Math.max(0, Math.ceil((result.operationEndAt - Date.now()) / 1000)))}`);
}
function activeHorizon() { return state.horizon === "AUTO" ? state.autoHorizon : state.horizon; }
const riskPresets = { "2m": { stop: 0.08, target: 0.16 }, "3m": { stop: 0.09, target: 0.18 }, "4m": { stop: 0.10, target: 0.20 }, "5m": { stop: 0.10, target: 0.20 }, "10m": { stop: 0.16, target: 0.32 }, "15m": { stop: 0.22, target: 0.44 }, "30m": { stop: 0.30, target: 0.60 } };
function riskPresetFor(horizon = activeHorizon()) { return riskPresets[horizon] || riskPresets["5m"]; }
function updateRiskOptionLabels() { ["#stop-loss-pct", "#take-profit-pct"].forEach((selector) => { const select = $(selector); if (!select) return; [...select.options].forEach((option) => { const base = option.dataset.baseLabel || option.textContent.replace(/ \(Recomendado\)$/, ""); option.dataset.baseLabel = base; const isRecommended = state.riskPresetActive && Number(option.value) === Number(selector === "#stop-loss-pct" ? state.stopLossPct : state.takeProfitPct); option.textContent = isRecommended ? `${base} (Recomendado)` : base; }); }); }
function applyRecommendedRisk(horizon = activeHorizon()) { const preset = riskPresetFor(horizon); state.stopLossPct = preset.stop; state.takeProfitPct = preset.target; state.riskPresetActive = true; state.riskPresetHorizon = horizon; updateRiskOptionLabels(); saveState(); }
function markManualRisk() { state.riskPresetActive = false; state.riskPresetHorizon = activeHorizon(); updateRiskOptionLabels(); }
function riskPlan(entry, volatilityRange) {
  const minutes = Number.parseInt(activeHorizon(), 10);
  const professional = minutes >= 5;
  const riskPct = Number(state.stopLossPct);
  const rewardPct = Number(state.takeProfitPct);
  const rewardRisk = riskPct > 0 ? rewardPct / riskPct : 0;
  const riskDistance = entry * riskPct / 100;
  const rewardDistance = entry * rewardPct / 100;
  return { professional, manual: true, rewardRisk, riskDistance, rewardDistance, riskPct, rewardPct };
}
function recalculateTradeLevels(result, entryPrice) {
  const entry = Number(entryPrice); if (!Number.isFinite(entry) || entry <= 0) return;
  const plan = riskPlan(entry, result.volatilityRange || (Number(result.riskDistance) || entry * .002) / 1.2); const riskDistance = plan.riskDistance; const rewardDistance = plan.rewardDistance;
  result.entry = entry; result.entryPrice = entry; result.stop = result.type === "sell" ? entry + riskDistance : entry - riskDistance; result.target = result.type === "sell" ? entry - rewardDistance : entry + rewardDistance; result.riskDistance = riskDistance; result.riskPct = plan.riskPct; result.rewardPct = plan.rewardPct; result.rewardRiskRatio = plan.rewardRisk; result.riskProfile = `configuração individual · Stop ${plan.riskPct.toFixed(2)}% · Alvo ${plan.rewardPct.toFixed(2)}% · R/R 1:${plan.rewardRisk.toFixed(2)}`;
  setText("#result-entry", price(result.entry, result.symbol)); setText("#result-stop", price(result.stop, result.symbol)); setText("#result-target", price(result.target, result.symbol)); setText("#result-risk-reward", `R/R 1:${plan.rewardRisk.toFixed(2)}`); setText("#result-stop-pct", `Stop: -${result.riskPct.toFixed(2)}%`); setText("#result-target-pct", `Alvo: +${result.rewardPct.toFixed(2)}%`); updateRiskSettingsUI(result);
}
function updateRiskSettingsUI(result = null) { const formatPct = (value) => Number(value).toFixed(2).replace(".", ","); const configuredRatio = Number(state.takeProfitPct) / Number(state.stopLossPct || 1); const horizonLabel = `${Number.parseInt(activeHorizon(), 10)} min`; const modeCopy = state.riskPresetActive ? `Recomendado para ${horizonLabel}` : "ajuste manual"; const copy = result ? `Aplicado nesta operação: Stop -${formatPct(result.riskPct)}% | Alvo +${formatPct(result.rewardPct)}% (R/R 1:${Number(result.rewardRiskRatio).toFixed(2)}).` : `Stop -${formatPct(state.stopLossPct)}% | Alvo +${formatPct(state.takeProfitPct)}% (R/R 1:${configuredRatio.toFixed(2)}) · ${modeCopy}.`; setText("#risk-settings-copy", copy); if (!result) { setText("#result-risk-reward", `R/R 1:${configuredRatio.toFixed(2)}`); setText("#result-stop-pct", `Stop: -${formatPct(state.stopLossPct)}%`); setText("#result-target-pct", `Alvo: +${formatPct(state.takeProfitPct)}%`); } }
function updateLevelDisplayMode(result) { const definitive = Boolean(result?.entryCaptured); $("#result-levels")?.classList.toggle("is-preview", !definitive); setText("#levels-caption", definitive ? "NÍVEIS DEFINITIVOS · ENTRADA CAPTURADA" : "PRÉVIA / ESTIMATIVA · FIXAÇÃO NO 00:00"); }
function captureEntryPrice(result) {
  if (result.entryCapturePromise || result.entryCaptured) return result.entryCapturePromise;
  result.entryCaptureStartedAt = Date.now();
  result.entryCapturePromise = fetchTickerPrice(result.symbol).then((value) => { recalculateTradeLevels(result, value); result.entryCaptured = true; result.livePrice = value; updateLevelDisplayMode(result); result.operationStartedAt = Date.now(); result.operationEndAt = result.operationStartedAt + horizonMs(); result.operationExitSyncAt = result.operationEndAt - EXIT_SYNC_MS; setTradePriceDisplay(result); show("#trade-live-status"); show("#trade-outcome-card"); setText("#trade-live-title", "EM ANDAMENTO NO TEMPO ESCOLHIDO"); setText("#trade-live-copy", "Entrada capturada após 01:45 · monitorando Alvo e Stop em tempo real"); updateLiveTradeDisplay(result, value); startLivePriceStream(result); return value; }).catch(() => { const fallback = Number(result.entry); recalculateTradeLevels(result, fallback); result.entryCaptured = true; result.livePrice = fallback; updateLevelDisplayMode(result); result.operationStartedAt = Date.now(); result.operationEndAt = result.operationStartedAt + horizonMs(); result.operationExitSyncAt = result.operationEndAt - EXIT_SYNC_MS; setTradePriceDisplay(result); show("#trade-live-status"); show("#trade-outcome-card"); setText("#trade-live-title", "EM ANDAMENTO NO TEMPO ESCOLHIDO"); setText("#trade-live-copy", "Entrada de referência após 01:45 · tentando preço ao vivo"); updateLiveTradeDisplay(result, fallback); startLivePriceStream(result); return fallback; });
  return result.entryCapturePromise;
}
function stopLivePriceStream(result) { if (!result) return; if (result.livePollingTimer) { clearInterval(result.livePollingTimer); result.livePollingTimer = null; } if (!result.liveSocket) return; try { result.liveSocket.close(); } catch {} result.liveSocket = null; }
function processLivePrice(result, currentPrice) {
  if (!result || result.evaluated || result.operationEndAt && Date.now() >= result.operationEndAt) return;
  const numericPrice = Number(currentPrice); const numericTarget = Number(result.target); const numericStop = Number(result.stop);
  if (!Number.isFinite(numericPrice) || !Number.isFinite(numericTarget) || !Number.isFinite(numericStop)) return;
  result.lastLiveTickAt = Date.now(); result.livePrice = numericPrice; updateLiveTradeDisplay(result, numericPrice);
  const targetHit = result.type === "sell" ? numericPrice <= numericTarget : numericPrice >= numericTarget; const stopHit = result.type === "sell" ? numericPrice >= numericStop : numericPrice <= numericStop;
  if (targetHit || stopHit) { result.observedExitPrice = numericPrice; closeOperationAtLevel(result, targetHit ? numericTarget : numericStop, targetHit ? "target" : "stop"); }
}
function startLivePriceStream(result) {
  if (!result || result.livePollingTimer) return;
  result.livePollingTimer = setInterval(() => { monitorLiveExit(result); }, 500);
  if (result.liveSocket || typeof WebSocket === "undefined") return;
  try {
    const socket = new WebSocket(`wss://stream.binance.com:9443/ws/${result.symbol.toLowerCase()}@ticker`);
    result.liveSocket = socket;
    socket.onmessage = (event) => { try { const payload = JSON.parse(event.data); processLivePrice(result, payload?.c); } catch {} };
    socket.onerror = () => { try { socket.close(); } catch {} };
    socket.onclose = () => { if (result.liveSocket === socket) result.liveSocket = null; };
  } catch { result.liveSocket = null; }
}
async function monitorLiveExit(result) {
  if (!result || result.evaluated || result.livePricePromise || result.liveMonitorPending || !result.entryCaptured) return;
  const now = Date.now(); if (result.liveSocket?.readyState === 1 && now - (result.lastLiveTickAt || 0) < 1500) return; if (now - (result.lastLiveCheck || 0) < 450) return;
  result.liveMonitorPending = true; result.lastLiveCheck = now;
  if (result.entryCapturePromise) await result.entryCapturePromise;
  if (result.evaluated) { result.liveMonitorPending = false; return; }
  result.livePricePromise = fetchTickerPrice(result.symbol).then((currentPrice) => processLivePrice(result, currentPrice)).catch(() => { setText("#trade-live-copy", "Preço ao vivo indisponível · tentando novamente..."); }).finally(() => { result.livePricePromise = null; result.liveMonitorPending = false; });
}
function closeOperationAtLevel(result, exitPrice, reason) {
  if (!result || result.evaluated) return; stopLivePriceStream(result); result.autoExitReason = reason; result.operationEndAt = Date.now(); lastStopAlertTarget = result.operationEndAt;
  const kind = reason === "stop" ? "loss" : "gain"; recordAutomaticOutcome(result, exitPrice, kind); triggerAlert();
}
function showAutomaticEvaluation(result, exitPrice, kind, changePct, signedPnl) {
  result.exitPrice = exitPrice; result.evaluated = true; currentOutcomeRecorded = true;
  const exitLabel = result.autoExitReason === "target" ? "Alvo atingido" : result.autoExitReason === "stop" ? "Stop Loss atingido" : "Fim do tempo";
  const label = result.autoExitReason === "target" ? "ALVO ATINGIDO — OPERAÇÃO ENCERRADA (SUCESSO)" : result.autoExitReason === "stop" ? "STOP LOSS ATINGIDO — OPERAÇÃO ENCERRADA (PERDA)" : kind === "gain" ? "SUCESSO / ACERTO" : kind === "loss" ? "PERDA / ERRO" : "NEUTRO / 0,00%";
  setText("#trade-outcome-title", label); setText("#trade-outcome-status", `Avaliação automática · ${signedPnl >= 0 ? "+" : "−"}${money(Math.abs(signedPnl))}`); setText("#trade-outcome-help", `${exitLabel}. ${result.autoExitReason ? "Preço monitorado comparado aos níveis definidos." : `Entrada ${result.type === "sell" ? "VENDA" : "COMPRA"} comparada ao preço capturado no encerramento.`}`); setTradePriceDisplay(result, exitPrice); setText("#trade-live-title", result.autoExitReason === "target" ? "OPERAÇÃO ENCERRADA · ALVO ATINGIDO" : result.autoExitReason === "stop" ? "OPERAÇÃO ENCERRADA · STOP LOSS" : "OPERAÇÃO ENCERRADA · FIM DO TEMPO"); setText("#trade-live-copy", `${exitLabel} · saída capturada em ${price(exitPrice, result.symbol)}`);
  hide("#exit-price-fallback"); renderTradeOutcomePanel();
}
function recordAutomaticOutcome(result, exitPrice, forcedKind = null) {
  const entryPrice = Number(result.entryPrice || result.entry); const change = exitPrice - entryPrice; const changePct = entryPrice ? change / entryPrice * 100 : 0; const epsilon = Math.max(entryPrice * 0.00001, 0.00000001);
  const kind = forcedKind || (Math.abs(change) <= epsilon ? "neutral" : result.type === "sell" ? change < 0 ? "gain" : "loss" : change > 0 ? "gain" : "loss");
  const positionSize = state.bankroll * .02; const signedPnl = kind === "neutral" ? 0 : positionSize * (changePct / 100) * (result.type === "sell" ? -1 : 1);
  state.dailyPnl += signedPnl; state.tradeCount += 1; state.tradeHistory.unshift({ kind, amount: Math.abs(signedPnl), pnl: signedPnl, estimatedPnl: signedPnl, confidence: result.confidence, confluence: result.confluence, criteriaTotal: result.criteriaTotal, confidenceCriteria: result.confidenceCriteria, exitReason: result.autoExitReason || "time", symbol: assets[result.symbol]?.label, market: result.symbol, type: result.type, entryPrice, exitPrice, observedExitPrice: result.observedExitPrice || exitPrice, priceChange: change, priceChangePct: changePct, createdAt: Date.now(), automatic: true }); state.tradeHistory = state.tradeHistory.slice(0, 50); saveState(); updateBank(); showAutomaticEvaluation(result, exitPrice, kind, changePct, signedPnl);
}
async function evaluateOperationAtClose(result) {
  if (result.evaluationPromise) return result.evaluationPromise;
  result.evaluationPromise = (async () => {
    if (result.entryCapturePromise) await result.entryCapturePromise;
    try { const exitPrice = await fetchTickerPrice(result.symbol); recordAutomaticOutcome(result, exitPrice); }
    catch { const fallback = Number(result.livePrice || result.entryPrice || result.entry); if (Number.isFinite(fallback) && fallback > 0) { recordAutomaticOutcome(result, fallback); } else { show("#exit-price-fallback"); setText("#trade-outcome-title", "Confirme o preço de saída"); setText("#trade-outcome-help", "Não foi possível consultar a Binance agora. Informe o preço final para avaliar automaticamente."); setText("#trade-outcome-status", "AGUARDANDO PREÇO DE SAÍDA"); renderTradeOutcomePanel(); } }
  })();
  return result.evaluationPromise;
}
function evaluateFallbackExitPrice() { const value = Number($("#trade-exit-price-input")?.value); if (!selectedResult || !Number.isFinite(value) || value <= 0) { showToast("Informe um preço de saída válido.", "error"); return; } if (!selectedResult.entryPrice) selectedResult.entryPrice = selectedResult.entry; recordAutomaticOutcome(selectedResult, value); }

function ema(values, period) { const result = Array(values.length).fill(null); if (values.length < period) return result; const factor = 2 / (period + 1); let average = values.slice(0, period).reduce((sum, value) => sum + value, 0) / period; result[period - 1] = average; for (let i = period; i < values.length; i += 1) { average = (values[i] - average) * factor + average; result[i] = average; } return result; }
function rsi(values, period = 14) { const result = Array(values.length).fill(null); if (values.length <= period) return result; let gains = 0; let losses = 0; for (let i = 1; i <= period; i += 1) { const change = values[i] - values[i - 1]; gains += Math.max(change, 0); losses += Math.max(-change, 0); } let avgGain = gains / period; let avgLoss = losses / period; result[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss); for (let i = period + 1; i < values.length; i += 1) { const change = values[i] - values[i - 1]; avgGain = (avgGain * (period - 1) + Math.max(change, 0)) / period; avgLoss = (avgLoss * (period - 1) + Math.max(-change, 0)) / period; result[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss); } return result; }
function bollinger(values, period = 20, multiplier = 2) { const middle = Array(values.length).fill(null); const upper = Array(values.length).fill(null); const lower = Array(values.length).fill(null); for (let i = period - 1; i < values.length; i += 1) { const slice = values.slice(i - period + 1, i + 1); const average = slice.reduce((sum, value) => sum + value, 0) / period; const deviation = Math.sqrt(slice.reduce((sum, value) => sum + (value - average) ** 2, 0) / period); middle[i] = average; upper[i] = average + deviation * multiplier; lower[i] = average - deviation * multiplier; } return { middle, upper, lower }; }
function atr(candles, period = 14) { const ranges = candles.map((candle, index) => index === 0 ? candle.high - candle.low : Math.max(candle.high - candle.low, Math.abs(candle.high - candles[index - 1].close), Math.abs(candle.low - candles[index - 1].close))); const result = Array(candles.length).fill(null); let average = ranges.slice(0, period).reduce((sum, value) => sum + value, 0) / period; result[period - 1] = average; for (let i = period; i < ranges.length; i += 1) { average = (average * (period - 1) + ranges[i]) / period; result[i] = average; } return result; }
function average(values) { return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0; }
function macd(values, fastPeriod = 12, slowPeriod = 26, signalPeriod = 9) { const fast = ema(values, fastPeriod); const slow = ema(values, slowPeriod); const line = values.map((_, index) => fast[index] !== null && slow[index] !== null ? fast[index] - slow[index] : null); const signal = ema(line.map((value) => value ?? 0), signalPeriod); return { line, signal }; }
function analyze(symbol, candles) {
  const closes = candles.map((candle) => candle.close); const volumes = candles.map((candle) => candle.volume); const index = candles.length - 1; const previous = candles[index - 1]; const last = candles[index];
  const fast = ema(closes, 9); const slow = ema(closes, 21); const rsiValues = rsi(closes); const bands = bollinger(closes); const atrValues = atr(candles); const macdValues = macd(closes); const latestRsi = rsiValues[index] || 50;
  const middle = bands.middle[index] || last.close; const upper = bands.upper[index] || last.close; const lower = bands.lower[index] || last.close; const volumeAverage = average(volumes.slice(-21, -1)); const volumeRatio = volumeAverage ? last.volume / volumeAverage : 1; const range = atrValues[index] || last.close * .006; const atrRatio = range / last.close;
  const trendUp = fast[index] > slow[index]; const trendDown = fast[index] < slow[index]; const slopeUp = fast[index] > fast[index - 3]; const slopeDown = fast[index] < fast[index - 3];
  const lookback = candles.slice(-12, -2); const priorHigh = Math.max(...lookback.map((candle) => candle.high)); const priorLow = Math.min(...lookback.map((candle) => candle.low)); const recent = candles.slice(-5); const recentHigh = Math.max(...recent.map((candle) => candle.high)); const recentLow = Math.min(...recent.map((candle) => candle.low));
  const structureBuy = recentHigh >= priorHigh && recentLow >= priorLow; const structureSell = recentHigh <= priorHigh && recentLow <= priorLow;
  const typical = candles.slice(-30); const vwap = typical.reduce((sum, candle) => sum + ((candle.high + candle.low + candle.close) / 3) * candle.volume, 0) / Math.max(average(typical.map((candle) => candle.volume)) * typical.length, 1);
  const bullish = last.close >= last.open || last.close > previous.close; const bearish = last.close <= last.open || last.close < previous.close; const body = Math.abs(last.close - last.open); const upperWick = last.high - Math.max(last.open, last.close); const lowerWick = Math.min(last.open, last.close) - last.low;
  const breakoutBuy = last.close > priorHigh || (last.close <= middle * 1.008 && last.close >= lower * .985 && lowerWick > body * 1.2); const breakoutSell = last.close < priorLow || (last.close >= middle * .992 && last.close <= upper * 1.02 && upperWick > body * 1.2);
  const higherCloses = candles.filter((_, candleIndex) => candleIndex % 2 === 1).map((candle) => candle.close); const higherFast = ema(higherCloses, 9); const higherSlow = ema(higherCloses, 21); const higherIndex = higherCloses.length - 1; const higherTrendBuy = last.close > higherCloses[Math.max(0, higherIndex - 6)] && higherFast[higherIndex] >= higherSlow[higherIndex]; const higherTrendSell = last.close < higherCloses[Math.max(0, higherIndex - 6)] && higherFast[higherIndex] <= higherSlow[higherIndex];
  const macdBuy = macdValues.line[index] > macdValues.signal[index] && macdValues.line[index] > 0; const macdSell = macdValues.line[index] < macdValues.signal[index] && macdValues.line[index] < 0;
  const healthyAtr = atrRatio >= .0015 && atrRatio <= .012; const liquidStable = Number.isFinite(last.close) && Number.isFinite(last.volume) && last.close > 0 && last.volume > 0 && volumeRatio < 4 && (last.high - last.low) / last.close < .03; const testFlow = volumeRatio >= .65; const volumeBuy = (volumeRatio > 1.04 || testFlow) && bullish; const volumeSell = (volumeRatio > 1.04 || testFlow) && bearish;
  const buyPrimary = [trendUp && slopeUp, structureBuy, macdBuy && latestRsi >= 40 && latestRsi <= 72, volumeBuy && liquidStable];
  const sellPrimary = [trendDown && slopeDown, structureSell, macdSell && latestRsi >= 28 && latestRsi <= 60, volumeSell && liquidStable];
  const buyComplementary = [higherTrendBuy, last.close >= vwap, bullish, breakoutBuy, healthyAtr, lowerWick > body * 1.2];
  const sellComplementary = [higherTrendSell, last.close <= vwap, bearish, breakoutSell, healthyAtr, upperWick > body * 1.2];
  const buyChecks = [...buyPrimary, ...buyComplementary]; const sellChecks = [...sellPrimary, ...sellComplementary];
  const entry = last.close; const plan = riskPlan(entry, range); const risk = plan.riskDistance; const reward = plan.rewardDistance; const minutes = Number.parseInt(activeHorizon(), 10); const profile = decisionProfile(minutes); const shortHorizon = profile.key === "short"; const moment = assessMoment(atrRatio * 100, volumeRatio); const momentBlocked = moment.bad; const healthyVolume = volumeRatio >= 1.04 && liquidStable; const buyBarrier = Math.max(priorHigh, recentHigh, upper); const sellBarrier = Math.min(priorLow, recentLow, lower); const buyRoom = buyBarrier > entry ? buyBarrier - entry >= reward * 1.1 : entry - priorHigh >= reward * .35; const sellRoom = sellBarrier < entry ? entry - sellBarrier >= reward * 1.1 : priorLow - entry >= reward * .35; const buyContradiction = higherTrendSell && last.close < vwap && bearish && upperWick > Math.max(body, entry * .0001) * 1.35; const sellContradiction = higherTrendBuy && last.close > vwap && bullish && lowerWick > Math.max(body, entry * .0001) * 1.35; const recentUpRun = recent.slice(-4).filter((candle) => candle.close > candle.open).length >= 3; const recentDownRun = recent.slice(-4).filter((candle) => candle.close < candle.open).length >= 3; const extensionLimit = profile.key === "short" ? .010 : profile.key === "medium" ? .017 : .026; const candleRange = Math.max(last.high - last.low, entry * .0001); const buyRejection = upperWick > Math.max(body, entry * .0001) * 1.8 && upperWick / candleRange > .55; const sellRejection = lowerWick > Math.max(body, entry * .0001) * 1.8 && lowerWick / candleRange > .55; const buyClearlyExtended = recentUpRun && ((last.close - vwap) / entry > extensionLimit || last.close - recentLow > range * 3.2); const sellClearlyExtended = recentDownRun && ((vwap - last.close) / entry > extensionLimit || recentHigh - last.close > range * 3.2); const buyExhaustion = (shortHorizon && latestRsi >= 75) || (last.close > upper * 1.001 && buyRejection) || (buyClearlyExtended && buyRejection); const sellExhaustion = (shortHorizon && latestRsi <= 25) || (last.close < lower * .999 && sellRejection) || (sellClearlyExtended && sellRejection); const buyDirectConflict = (trendDown && slopeDown) || structureSell || (macdSell && latestRsi < 50) || (last.close < vwap && bearish) || (volumeSell && healthyVolume) || higherTrendSell || (breakoutSell && bearish); const sellDirectConflict = (trendUp && slopeUp) || structureBuy || (macdBuy && latestRsi > 50) || (last.close > vwap && bullish) || (volumeBuy && healthyVolume) || higherTrendBuy || (breakoutBuy && bullish);
  const buyPrimaryAligned = buyPrimary.every(Boolean); const sellPrimaryAligned = sellPrimary.every(Boolean); const buyScore = buyChecks.filter(Boolean).length; const sellScore = sellChecks.filter(Boolean).length; const buyDirectionalBase = buyPrimary[2]; const sellDirectionalBase = sellPrimary[2]; const sellWickConfirmed = sellComplementary[5]; const buyDirectionalAlignment = profile.key === "short" ? buyDirectionalBase && buyPrimary[1] && buyPrimary[3] && (buyPrimary[2] || buyComplementary[2] || buyComplementary[3]) : buyDirectionalBase && (buyPrimary[0] || buyComplementary[0]) && buyPrimary[1] && (buyComplementary[2] || buyComplementary[3] || buyComplementary[5]); const sellDirectionalAlignment = profile.key === "short" ? sellDirectionalBase && sellPrimary[1] && sellPrimary[3] && (sellPrimary[0] || sellComplementary[2] || sellComplementary[3]) : sellDirectionalBase && (sellPrimary[0] || sellComplementary[0]) && sellPrimary[1] && (sellComplementary[2] || sellComplementary[3] || sellComplementary[5]); const shortFlowViable = liquidStable && testFlow; const buyDecisive = buyDirectionalAlignment && (!shortHorizon || shortFlowViable); const sellDecisive = sellWickConfirmed && sellDirectionalAlignment && (!shortHorizon || shortFlowViable); const coherentBuy = buyRoom && buyDecisive && !buyContradiction && !buyExhaustion && !buyDirectConflict && !momentBlocked; const coherentSell = sellRoom && sellDecisive && !sellContradiction && !sellExhaustion && !sellDirectConflict && !momentBlocked; const buyCandidate = coherentBuy && buyScore > sellScore; const sellCandidate = coherentSell && sellScore > buyScore; const type = buyCandidate ? "buy" : sellCandidate ? "sell" : "neutral"; const checks = type === "buy" ? buyChecks : type === "sell" ? sellChecks : buyScore >= sellScore ? buyChecks : sellChecks; const primaryAligned = type !== "neutral"; const directConflict = type === "buy" ? buyDirectConflict : type === "sell" ? sellDirectConflict : buyScore >= sellScore ? buyDirectConflict : sellDirectConflict; const coherenceBlocked = (buyScore >= sellScore && (!coherentBuy || buyDirectConflict)) || (sellScore > buyScore && (!coherentSell || sellDirectConflict)); const antiExhaustionBlocked = (buyScore >= sellScore && buyExhaustion) || (sellScore > buyScore && sellExhaustion); const rawScore = checks.filter(Boolean).length; const decisionApproved = type !== "neutral" && !directConflict && !momentBlocked && !antiExhaustionBlocked;
  const stop = type === "sell" ? entry + risk : entry - risk; const target = type === "sell" ? entry - reward : entry + reward;
  const criteria = ["Tendência direcional", "Estrutura / nível-chave", "Força / momentum", "Fluxo / volume", "Alinhamento multi-timeframe", "Posição vs. VWAP", "Ação do preço / candle", "Rompimento ou rejeição", "Volatilidade saudável", "Pavio / exaustão"];
  const riskPct = Math.abs(entry - stop) / entry * 100; const rewardPct = Math.abs(target - entry) / entry * 100; const rewardRiskRatio = riskPct > 0 ? rewardPct / riskPct : 0; const criteriaStates = checks.map((passed, criterionIndex) => ({ name: criteria[criterionIndex], passed, group: criterionIndex < 4 ? "principal" : "complementar" })); const alignedCriteria = criteriaStates.filter((item) => item.passed).map((item) => item.name); const confidence = clamp(Math.round(rawScore / 10 * 100), 0, 100); const volatilityPct = atrRatio * 100; const volatilityClass = volatilityPct < .15 ? "Baixa" : volatilityPct <= 1.2 ? "Ideal/Moderada" : "Alta/Agitada";
  return { symbol, candles, type, confidence, confidenceCriteria: rawScore, confluence: rawScore, confidenceCriteriaTotal: 10, criteriaTotal: 10, criteria, criteriaStates, primaryCriteriaCount: checks.slice(0, 4).filter(Boolean).length, complementaryCriteriaCount: checks.slice(4).filter(Boolean).length, primaryAligned, decisionApproved, decisionProfile: profile.label, decisiveCriteria: alignedCriteria, healthyVolume, directConflict, coherenceBlocked, antiExhaustionBlocked, momentBlocked, momentStatus: moment.status, momentReason: moment.reason, alignedCriteria, entry, stop, target, riskDistance: risk, volatilityRange: range, latestRsi, volumeRatio, trendUp, buyScore, sellScore, vwap, riskPct, rewardPct, rewardRiskRatio, volatilityPct, volatilityClass, assetMetrics: { volatilityPct, volumeRatio, atrRatio, range, latestRsi, trend: trendUp ? "alta" : trendDown ? "baixa" : "lateral", direction: type === "buy" ? "compradora" : type === "sell" ? "vendedora" : "indefinida" }, riskProfile: `configuração individual · Stop ${plan.riskPct.toFixed(2)}% · Alvo ${plan.rewardPct.toFixed(2)}% · R/R 1:${plan.rewardRisk.toFixed(2)}`, time: Date.now(), live: true };
}
function humanSummary(result) { const confirmed = (result.alignedCriteria || []).slice(0, 4); const basis = confirmed.length ? `Critérios confirmados: ${confirmed.join(" · ")}.` : "Sem critérios direcionais confirmados suficientes."; if (result.type === "buy") return `COMPRA baseada na leitura direcional do ativo. ${basis}`; if (result.type === "sell") return `VENDA baseada na leitura direcional do ativo. ${basis}`; return `Os ativos monitorados estão sem uma direção clara o bastante para justificar uma entrada. ${basis}`; }
function scoreResult(result) { return result.type === "neutral" ? 48 + (result.healthyVolume ? 8 : 0) : result.confidence + (result.healthyVolume ? 8 : 0) + (result.volatilityClass === "Ideal/Moderada" ? 3 : 0); }

function renderVolatility(results = []) {
  const grid = $("#volatility-grid"); if (!grid) return; grid.replaceChildren();
  const ranked = [...results].filter((result) => Number.isFinite(result.volatilityPct)).sort((a, b) => { const score = (result) => result.confluence * 10 + (result.healthyVolume ? 45 : result.volumeRatio >= .9 ? 12 : -25) + (result.volatilityClass === "Ideal/Moderada" ? 30 : result.volatilityClass === "Baixa" ? 5 : 0) - Math.abs(result.volatilityPct - .42) * 20; return score(b) - score(a); }); const recommended = ranked[0];
  if (recommended) { setText("#recommended-asset", `Mais recomendado: ${assets[recommended.symbol].label}`); setText("#recommended-reason", `Volatilidade ${recommended.volatilityClass.toLowerCase()} (${recommended.volatilityPct.toFixed(2)}%) e leitura ${recommended.confluence}/10 — melhor equilíbrio para ${Number.parseInt(activeHorizon(), 10)} min.`); }
  ranked.forEach((result) => { const chip = document.createElement("div"); chip.className = `volatility-chip ${result.volatilityClass === "Ideal/Moderada" ? "is-ideal" : result.volatilityClass === "Alta/Agitada" ? "is-high" : ""}`; const name = document.createElement("b"); name.textContent = assets[result.symbol].label; const value = document.createElement("small"); value.textContent = `${result.volatilityPct.toFixed(2)}% · ${result.volatilityClass}`; chip.append(name, value); grid.append(chip); });
  renderMarketMoment(recommended);
  return recommended;
}
function renderMarketMoment(best = null) { if (!best) return; const volatility = Number(best.volatilityPct); const volume = Number(best.volumeRatio); const assessment = assessMoment(volatility, volume); const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", hour: "numeric", hour12: false }).format(new Date())); const windows = [10.5, 13, 19]; const next = windows.find((start) => start > hour) ?? windows[0]; const nextLabel = `${String(Math.floor(next)).padStart(2, "0")}h${next % 1 ? "30" : "00"}`; const reason = assessment.status === "BOM" ? "Volatilidade e volume dentro da faixa operacional mais estável." : assessment.reason; setText("#market-moment-status", assessment.status); setText("#market-moment-reason", `${reason}. Leitura: ${volatility.toFixed(2)}% de volatilidade e volume ${volume.toFixed(2)}x.`); setText("#market-moment-next", assessment.status === "RUIM" ? `Melhor janela estimada: próxima faixa de liquidez, por volta de ${nextLabel} (Brasília).` : assessment.status === "CAUTELA / INSTÁVEL" ? "Modo de teste: o sinal pode ser liberado, mas exige cautela e acompanhamento reforçado." : "O momento atual está dentro da faixa considerada mais favorável pelo scanner."); $("#market-moment-card")?.classList.toggle("is-bad", assessment.bad); $("#market-moment-card")?.classList.toggle("is-caution", assessment.caution); }
async function chooseAutomaticHorizon(symbols) { const candidates = ["2m", "3m", "4m", "5m"]; const sample = symbols.slice(0, 3); const evaluations = await Promise.all(candidates.map(async (horizon) => { const sources = await Promise.all(sample.map((symbol) => fetchCandles(symbol, horizon))); const metrics = sources.map(({ candles }) => { const recent = candles.slice(-12); const close = recent.at(-1)?.close || 1; const range = recent.reduce((sum, candle) => sum + (candle.high - candle.low) / Math.max(candle.close, 1), 0) / Math.max(recent.length, 1); const volumeAvg = recent.reduce((sum, candle) => sum + candle.volume, 0) / Math.max(recent.length, 1); const lastVolume = recent.at(-1)?.volume || volumeAvg; return { range, volumeRatio: volumeAvg ? lastVolume / volumeAvg : 1 }; }); const range = metrics.reduce((sum, item) => sum + item.range, 0) / Math.max(metrics.length, 1); const volume = metrics.reduce((sum, item) => sum + item.volumeRatio, 0) / Math.max(metrics.length, 1); const score = Math.abs(range - 0.004) * 100 + Math.abs(volume - 1) * 0.4; return { horizon, score, range, volume }; })); const selected = evaluations.sort((a, b) => a.score - b.score)[0] || { horizon: "5m", range: 0, volume: 1 }; state.autoHorizon = selected.horizon; applyRecommendedRisk(selected.horizon); updateHorizonUI(); setText("#auto-time-reason", `Automático escolheu ${Number.parseInt(selected.horizon, 10)} min por combinar volatilidade média de ${(selected.range * 100).toFixed(2)}% e volume ${selected.volume.toFixed(2)}x.`); return selected.horizon; }

async function scanMarkets() {
  if (scanActive) return;
  scanActive = true; lastScanBest = null; clearInterval(scanTimer); clearInterval(countdownTimer); selectedResult = null; currentOutcomeRecorded = false; hide("#ready-card"); hide("#opportunity-card"); hide("#waiting-card"); hide("#trade-outcome-card"); show("#scan-state"); $("#scan-button").disabled = true; $("#stop-scan").disabled = false;
  let cycle = 0; let bestResult = null; const symbols = state.assetSelection === "AUTO" ? Object.keys(assets) : [state.assetSelection];
  scanTimer = setInterval(() => { const progress = (cycle % 10) * 10; $("#scan-progress").style.width = `${progress}%`; setText("#scan-percent", `${progress}%`); }, 120);
  try {
    if (state.horizon === "AUTO") { setText("#scan-message", "Comparando automaticamente os tempos de 2 a 5 min…"); await chooseAutomaticHorizon(symbols); if (!scanActive) return; }
    while (scanActive) {
      cycle += 1; setText("#scan-message", `Escaneando ciclo ${cycle}: conferindo 10 critérios em ${symbols.map((symbol) => assets[symbol].label).join(", ")}…`);
      const results = (await Promise.all(symbols.map(async (symbol) => { try { setText("#scan-message", `Checando ${assets[symbol].label}: 10 critérios, volatilidade e zonas…`); const source = await fetchCandles(symbol, activeHorizon()); const result = analyze(symbol, source.candles); result.live = source.live; return result; } catch (error) { console.warn(`Falha temporária em ${symbol}`, error); return null; } }))).filter(Boolean);
      if (!scanActive) break; if (!results.length) { setText("#scan-message", "Leitura temporariamente indisponível; os ativos serão consultados novamente no próximo ciclo…"); await wait(8000); continue; } scanResults = results.sort((a, b) => scoreResult(b) - scoreResult(a)); const momentReference = renderVolatility(scanResults); bestResult = momentReference || scanResults[0]; lastScanBest = bestResult; const qualified = scanResults.find((result) => result.decisionApproved);
      if (qualified) { selectedResult = qualified; renderMarketMoment(qualified); state.lastScan = Date.now(); saveState(); scanActive = false; clearInterval(scanTimer); $("#scan-progress").style.width = "100%"; setText("#scan-percent", "100%"); hide("#scan-state"); $("#scan-button").disabled = false; renderScanResult(); return; }
      setText("#scan-message", bestResult?.momentBlocked ? `Momento ${bestResult.momentStatus?.toLowerCase() || "inadequado"}: ${bestResult.momentReason}. Nova leitura em 8s…` : bestResult?.coherenceBlocked ? (bestResult?.antiExhaustionBlocked ? "A leitura está esticada ou exausta; aguardando uma estrutura mais saudável. Nova leitura em 8s…" : "Há contradição direcional ou barreira imediata; aguardando confirmação coerente. Nova leitura em 8s…") : bestResult?.momentStatus === "CAUTELA / INSTÁVEL" ? "Modo de teste: cautela liberada; a direção e o fluxo mínimo estão coerentes. Nova leitura em 8s…" : bestResult?.type !== "neutral" && !bestResult?.healthyVolume ? "Fluxo/volume fraco para operação curta; aguardando liquidez saudável. Nova leitura em 8s…" : bestResult?.type !== "neutral" ? `Critérios decisivos ainda não estão alinhados para o prazo ${bestResult?.decisionProfile || "selecionado"}. Nova leitura em 8s…` : "Nenhuma direção atende aos critérios decisivos do prazo. Nova leitura em 8s…"); await wait(8000);
    }
  } catch (error) { console.error("Falha inesperada na varredura", error); }
  clearInterval(scanTimer); scanActive = false; $("#scan-button").disabled = false; hide("#scan-state"); if (bestResult) { selectedResult = bestResult; renderScanResult(); } else { show("#ready-card"); showToast("Escaneamento interrompido.", "error"); }
}
function stopScanning() { if (!scanActive) return; scanActive = false; clearInterval(scanTimer); $("#scan-button").disabled = false; hide("#scan-state"); if (lastScanBest) { selectedResult = lastScanBest; renderScanResult(); } else { show("#ready-card"); showToast("Escaneamento interrompido.", "error"); } }
function horizonMs() { return Number.parseInt(activeHorizon(), 10) * 60000; }
function nextCandleDate() { const ms = horizonMs(); return new Date(Math.ceil(Date.now() / ms) * ms); }
function entryTargetDate() { return new Date(Date.now() + horizonMs()); }
function formatCountdown(target) { const seconds = Math.max(0, Math.ceil((target.getTime() - Date.now()) / 1000)); return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`; }
function updateHorizonUI() {
  const assetSelect = $("#asset-selection"); if (assetSelect) assetSelect.value = state.assetSelection; syncRiskSelect("#stop-loss-pct", state.stopLossPct, "stop"); syncRiskSelect("#take-profit-pct", state.takeProfitPct, "target"); updateRiskOptionLabels(); updateRiskSettingsUI();
  const effective = activeHorizon(); const label = state.horizon === "AUTO" ? `Automático · ${Number.parseInt(effective, 10)} min` : `${Number.parseInt(effective, 10)} min`;
  $$('[data-horizon]').forEach((button) => button.classList.toggle("is-active", button.dataset.horizon === state.horizon));
  setText("#broker-time-value", label);
  const extra = effective === "2m" ? " Os candles de 1 min são agrupados para formar 2 min." : effective === "4m" ? " Os candles de 1 min são agrupados para formar 4 min." : effective === "10m" ? " Os candles de 5 min são agrupados para formar 10 min." : state.horizon === "AUTO" ? " O app escolherá entre 2 e 5 min conforme o momento." : "";
  setText("#broker-time-help", `Na corretora, deixe o gráfico e a expiração configurados em ${label} para acompanhar esta operação.${extra}`); setText("#scan-message", `Pronto para avaliar 10 critérios em ${state.assetSelection === "AUTO" ? "todos os ativos" : assets[state.assetSelection]?.label || state.assetSelection}.`);
  setText("#result-broker-time", label);
  setText("#waiting-broker-time", `Tempo na corretora: ${label}`);
}
function preparationState(remainingMs, type) {
  const action = type === "sell" ? "VENDER" : "COMPRAR";
  if (remainingMs > 60000) return { cls: "is-prepare", badge: "Janela de preparação", hint: "Abra a corretora com calma", instruction: `Abra a corretora, escolha ${assets[selectedResult.symbol].label} e deixe o tempo em ${activeHorizon()}.` };
  if (remainingMs > 30000) return { cls: "is-attention", badge: "Prepare-se: menos de 1 min", hint: "Confira ativo e tempo", instruction: `Confira o ativo, o tempo de ${activeHorizon()} e deixe a ordem pronta no simulador.` };
  if (remainingMs > 0) return { cls: "is-imminent", badge: "Atenção: faltam menos de 30s", hint: "Deixe a ordem pronta", instruction: `Fique pronto: o momento exato de ${action} está chegando.` };
  if (remainingMs > -60000) return { cls: "is-now", badge: `HORA DE ENTRAR: ${action} AGORA`, hint: "Execute somente na conta Demo", instruction: `Clique em ${action} agora no simulador e registre o resultado na aba Banca.` };
  return { cls: "is-missed", badge: "Momento passou — nova análise", hint: "Janela expirada", instruction: "A janela ideal expirou. Toque em Nova análise para projetar a próxima entrada." };
}
let lastBeepTarget = null;
function startCountdown() {
  clearInterval(countdownTimer);
  const update = () => {
    const now = Date.now();
    if (selectedResult?.entryAt && !$("#opportunity-card").hidden) {
      const result = selectedResult;
      const remaining = result.entryAt - now;
      const entrySeconds = Math.max(0, Math.ceil(remaining / 1000));
      const entryReached = now >= result.entryAt;
      const entryCapturing = entryReached && !result.entryCaptured;
      const operationStarted = Boolean(result.entryCaptured && result.operationStartedAt && now >= result.operationStartedAt);
      const operationRemaining = operationStarted && result.operationEndAt ? result.operationEndAt - now : 0;
      const operationSeconds = Math.max(0, Math.ceil(operationRemaining / 1000));
      const entrySyncActive = !entryReached;
      const exitSyncActive = operationStarted && result.operationExitSyncAt && now >= result.operationExitSyncAt && now < result.operationEndAt;
      const entryMoment = !operationStarted && entryReached && now < result.entryAt + 1500;
      const operationExpired = Boolean(operationStarted && result.operationEndAt && now >= result.operationEndAt);
      if (entryReached && !result.entryCaptured) captureEntryPrice(result);
      if (operationStarted && !operationExpired && !result.evaluated) monitorLiveExit(result);
      if (exitSyncActive && lastExitWindowTarget !== result.operationEndAt) { triggerAlert(); lastExitWindowTarget = result.operationEndAt; }
      if (operationExpired && !result.evaluated && !result.evaluationPromise) { stopLivePriceStream(result); evaluateOperationAtClose(result); }
      let prep;
      if (operationExpired) prep = { cls: "is-stop", badge: "PARAR OPERAÇÃO AGORA", hint: "Feche no app de trading", instruction: "O tempo limite chegou. Feche a posição agora no app de trading e registre o resultado." };
      else if (entryCapturing) prep = { cls: "is-now", badge: "CAPTURANDO ENTRADA REAL", hint: "Consultando o preço neste instante", instruction: "A operação começará assim que o preço real for confirmado." };
      else if (entryMoment) prep = { cls: "is-now", badge: `HORA DE ENTRAR: ${result.type === "sell" ? "VENDER" : "COMPRAR"} AGORA`, hint: "Execute somente na conta Demo", instruction: `Clique em ${result.type === "sell" ? "VENDER" : "COMPRAR"} agora no simulador e acompanhe a operação.` };
      else if (operationStarted) prep = { cls: "is-active", badge: "OPERAÇÃO ATIVA", hint: `Encerrar até ${new Date(result.operationEndAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`, instruction: "Acompanhe a posição no simulador e respeite o Stop Loss e o Alvo definidos." };
      else prep = preparationState(remaining, result.type);
      const panel = $("#prep-panel");
      panel.classList.remove("is-prepare", "is-attention", "is-imminent", "is-now", "is-missed", "is-active", "is-stop");
      panel.classList.add(prep.cls);
      panel.classList.toggle("is-sell", result.type === "sell");
      setText("#prep-badge-label", prep.badge); setText("#prep-hint", prep.hint); setText("#prep-instruction", prep.instruction);
      setText("#prep-window", operationStarted ? formatSeconds(operationSeconds) : formatSeconds(entrySeconds));
      setText("#prep-window-copy", operationStarted ? "até o encerramento" : "para o momento da entrada");
      setText("#entry-countdown", operationStarted ? "ATIVA" : entryCapturing ? "CAPTURANDO" : formatSeconds(entrySeconds));
      setText("#action-label", operationStarted ? "ENCERRAR OPERAÇÃO ATÉ" : (result.type === "sell" ? "EXECUTAR VENDA ÀS" : "EXECUTAR COMPRA ÀS"));
      setText("#entry-time", new Date(operationStarted ? result.operationEndAt : result.entryAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
      setText("#entry-sync-countdown", operationExpired ? "0s" : entryCapturing ? "..." : entryMoment || operationStarted ? "0s" : entrySyncActive ? `${entrySeconds}s` : "--");
      setText("#entry-sync-state", operationExpired ? "CONCLUÍDA" : entryCapturing ? "CAPTURANDO" : entryMoment ? "ENTRAR AGORA" : operationStarted ? "CONFIRMADA" : entrySyncActive ? "ENTRADA EM" : "AGUARDE");
      setText("#entry-sync-copy", operationExpired || operationStarted ? "Entrada capturada no instante real de início." : entrySyncActive ? "Prepare a ordem: o trade começa somente quando 01:45 zerar." : `Organize a ordem durante os ${SYNC_WINDOW_SECONDS}s de preparação.`);
      setText("#exit-sync-countdown", operationExpired ? "0s" : exitSyncActive ? `${Math.max(0, Math.ceil(operationRemaining / 1000))}s` : "--");
      setText("#exit-sync-state", operationExpired ? "PARAR AGORA" : exitSyncActive ? "ENCERRANDO EM" : operationStarted ? "OPERAÇÃO ATIVA" : "AGUARDE");
      setText("#exit-sync-copy", operationExpired ? "Feche no app de trading agora." : exitSyncActive ? "Prepare-se para fechar a operação." : operationStarted ? `Encerrar até ${new Date(result.operationEndAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}.` : "A operação ainda não foi iniciada.");
      $("#entry-sync-card")?.classList.toggle("is-live", entrySyncActive || entryMoment || entryCapturing); if ($("#exit-sync-card")) $("#exit-sync-card").hidden = !operationStarted; $("#exit-sync-card")?.classList.toggle("is-live", exitSyncActive);
      $("#entry-sync-card")?.classList.toggle("is-done", operationStarted); $("#exit-sync-card")?.classList.toggle("is-stop", operationExpired);
      if (operationStarted && result.entryCaptured && result.entryPrice && !result.evaluated) { show("#trade-live-status"); show("#trade-outcome-card"); updateLiveTradeDisplay(result, result.livePrice || result.entryPrice); }
      setText("#operation-duration", `${Number.parseInt(activeHorizon(), 10)} min`); setText("#operation-deadline", operationStarted ? new Date(result.operationEndAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "após a entrada");
      $("#stop-alert-banner").hidden = !operationExpired;
      const lead = Math.max(result.leadMs || 1, 1); $("#prep-progress").style.width = `${operationStarted ? 100 : clamp(((lead - remaining) / lead) * 100, 0, 100)}%`;
      if (remaining <= 0 && lastBeepTarget !== result.entryAt) { if (remaining > -1500) triggerAlert(); lastBeepTarget = result.entryAt; }
      updateTradeOutcomePrompt(operationExpired);
      if (operationExpired && lastStopAlertTarget !== result.operationEndAt) { triggerAlert(); lastStopAlertTarget = result.operationEndAt; }
    }
    if (!$("#waiting-card").hidden) {
      const target = nextCandleDate(); const seconds = Math.max(0, Math.ceil((target.getTime() - now) / 1000));
      setText("#waiting-countdown", formatSeconds(seconds)); setText("#waiting-next-time", `próximo ciclo relevante às ${target.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`);
      if (seconds === 0 && soundEnabled()) beep();
    }
  };
  update(); countdownTimer = setInterval(update, 250);
}
function renderScanResult() {
  const result = selectedResult;
  updateHorizonUI();
  if (!result || !result.decisionApproved) {
    show("#waiting-card");
    hide("#opportunity-card");
    hide("#trade-outcome-card");
    setText("#waiting-title-main", "AGUARDANDO SINAL FORTE");
    setText("#waiting-title-sub", result?.decisionProfile ? `critérios decisivos não alinhados · ${result.decisionProfile}` : "aguardando critérios decisivos alinhados");
    setText("#waiting-reason", result?.momentBlocked ? `Momento ${result.momentStatus?.toLowerCase() || "inadequado"}: ${result.momentReason}. Nenhuma entrada será disparada até a leitura melhorar.` : result?.coherenceBlocked ? (result.antiExhaustionBlocked ? "O movimento está esticado ou mostrando exaustão. O app aguarda uma estrutura mais saudável." : "Existe contradição direcional ou barreira imediata. O app aguarda confirmação coerente.") : result && !result.healthyVolume && result.decisionProfile?.startsWith("curto") ? "Fluxo/volume insuficiente para este prazo curto. O app aguarda liquidez saudável." : "Os critérios decisivos do ativo ainda não estão alinhados para a direção candidata. Nenhuma entrada será disparada.");
    setText("#waiting-confidence", result && Number.isFinite(result.confidence) ? `${result.confidence}%` : "--");
    setText("#waiting-threshold", "decisão adaptada ao tempo e à direção");
    startCountdown();
    return;
  }
  result.entryAt = Date.now() + ENTRY_SYNC_MS;
  result.entrySyncAt = result.entryAt - ENTRY_SYNC_MS;
  result.operationEndAt = null;
  result.operationExitSyncAt = null;
  result.leadMs = Math.max(result.entryAt - Date.now(), 60000);
  result.entryPrice = null; result.exitPrice = null; result.livePrice = null; result.entryCaptured = false; result.operationStartedAt = null; result.evaluated = false; result.evaluationPromise = null; result.livePricePromise = null; result.liveMonitorPending = false; result.autoExitReason = null;
  lastBeepTarget = null; lastStopAlertTarget = null; lastExitWindowTarget = null; currentOutcomeRecorded = false;
  hide("#waiting-card");
  show("#opportunity-card");
  hide("#trade-outcome-card");
  updateTradeOutcomePrompt(false);
  const asset = assets[result.symbol];
  setText("#opportunity-asset", asset.label);
  setText("#opportunity-name", asset.name);
  setText("#opportunity-confidence", `Confiança técnica: ${result.confidence}%`);
  setText("#confidence-composition", `Perfil ${result.decisionProfile} · confirmados: ${result.decisiveCriteria.join(" · ")} · Momento: ${result.momentStatus}${result.momentStatus === "CAUTELA / INSTÁVEL" ? " · TESTE LIBERADO" : ""}`); const criteriaList = $("#criteria-checklist"); if (criteriaList) { criteriaList.replaceChildren(); result.criteriaStates?.forEach((criterion) => { const item = document.createElement("span"); item.className = `criterion-item ${criterion.passed ? "is-pass" : "is-fail"}`; item.textContent = `${criterion.passed ? "✓" : "○"} ${criterion.name}`; item.title = criterion.passed ? "Critério confirmado na direção do sinal" : "Critério não confirmado ou contraditório"; criteriaList.append(item); }); } setText("#result-risk-reward", `R/R 1:${Number(result.rewardRiskRatio || 0).toFixed(2)}`); setText("#result-stop-pct", `Stop: -${Number(result.riskPct || 0).toFixed(2)}%`); setText("#result-target-pct", `Alvo: +${Number(result.rewardPct || 0).toFixed(2)}%`); updateRiskSettingsUI(result);
  setText("#opportunity-icon", asset.icon);
  setText("#direction-label", result.type === "buy" ? "COMPRAR" : "VENDER");
  setText("#direction-sub", `${result.type === "buy" ? "ALTA CONFIRMADA" : "BAIXA CONFIRMADA"}${result.momentStatus === "CAUTELA / INSTÁVEL" ? " · CAUTELA / INSTÁVEL — TESTE" : ""}`);
  $("#direction-banner").classList.toggle("coral-state", result.type === "sell");
  setText("#human-summary", humanSummary(result));
  setText("#result-entry", price(result.entry, result.symbol));
  setText("#result-stop", price(result.stop, result.symbol));
  setText("#result-target", price(result.target, result.symbol)); updateLevelDisplayMode(result);
  setText("#trade-entry-price", "--"); setText("#trade-live-price", "--"); setText("#trade-live-change", "--"); setText("#trade-live-favorable", "--"); setText("#trade-exit-price", "--"); setText("#trade-price-change", "--"); setText("#trade-final-favorable", "--"); hide("#trade-live-status"); setText("#trade-outcome-title", "Aguardando o encerramento"); setText("#trade-outcome-status", "Ainda não avaliado"); hide("#exit-price-fallback");
  scanCandles = result.candles;
  startCountdown();
}
function drawMiniChart() { const canvas = $("#mini-chart"); if (!canvas || !scanCandles) return; const rect = canvas.getBoundingClientRect(); const ratio = window.devicePixelRatio || 1; canvas.width = rect.width * ratio; canvas.height = 150 * ratio; const context = canvas.getContext("2d"); context.scale(ratio, ratio); const width = rect.width; const height = 150; const values = scanCandles.slice(-60).map((candle) => candle.close); const min = Math.min(...values); const max = Math.max(...values); context.strokeStyle = selectedResult?.type === "sell" ? "#F43F5E" : "#10B981"; context.lineWidth = 2; context.beginPath(); values.forEach((value, index) => { const x = index / (values.length - 1) * width; const y = height - 14 - ((value - min) / (max - min || 1)) * (height - 28); if (index === 0) context.moveTo(x, y); else context.lineTo(x, y); }); context.stroke(); context.lineTo(width, height); context.lineTo(0, height); context.closePath(); const gradient = context.createLinearGradient(0, 0, 0, height); gradient.addColorStop(0, selectedResult?.type === "sell" ? "rgba(244,63,94,.22)" : "rgba(16,185,129,.22)"); gradient.addColorStop(1, "rgba(17,24,39,0)"); context.fillStyle = gradient; context.fill(); }
function beep() { try { audioContext ||= new AudioContext(); const oscillator = audioContext.createOscillator(); const gain = audioContext.createGain(); oscillator.frequency.value = 740; gain.gain.value = .06; oscillator.connect(gain); gain.connect(audioContext.destination); oscillator.start(); oscillator.stop(audioContext.currentTime + .12); } catch { /* audio is optional */ } }

function bankLock() { const limit = state.bankroll * .04; const target = state.bankroll * .06; if (limit > 0 && state.dailyPnl <= -limit) return { title: "Você chegou ao limite de hoje.", copy: "Feche a corretora, respire e volte amanhã. Parar no limite é parte da estratégia." }; if (target > 0 && state.dailyPnl >= target) return { title: "Meta de hoje alcançada.", copy: "Você protegeu o lucro. Encerre a sessão e volte amanhã com a mesma disciplina." }; return null; }
function updateBank() {
  const bankroll = state.bankroll; const entry = bankroll * .02; const limit = bankroll * .04; const target = bankroll * .06;
  setText("#entry-limit", money(entry)); setText("#daily-limit", money(limit)); setText("#stop-win", `+${money(target)}`); setText("#daily-pnl", money(state.dailyPnl));
  setText("#daily-pnl-copy", state.tradeCount ? `${state.tradeCount} resultado${state.tradeCount > 1 ? "s" : ""} registrado${state.tradeCount > 1 ? "s" : ""}` : "Nenhum resultado registrado ainda");
  setText("#bank-currency-prefix", state.currency === "USD" ? "$" : "R$"); setText("#result-currency-prefix", state.currency === "USD" ? "$" : "R$"); setText("#trade-result-currency-prefix", state.currency === "USD" ? "$" : "R$");
  $("#currency-input").value = state.currency; $("#bankroll-input").value = state.bankroll; $("#result-amount").value = Number($("#result-amount").value) || entry; $("#trade-result-amount").value = Number($("#trade-result-amount").value) || entry;
  setText("#health-middle", `${money(0)} de perda`); setText("#health-end", `limite: ${money(limit)}`);
  const used = state.dailyPnl < 0 ? clamp(Math.abs(state.dailyPnl) / (limit || 1) * 100, 0, 100) : 0; const gained = state.dailyPnl > 0 ? clamp(state.dailyPnl / (target || 1) * 100, 0, 100) : 0; const fill = $("#health-fill"); fill.style.width = `${Math.max(used, gained)}%`; fill.classList.toggle("is-loss", state.dailyPnl < 0);
  const lock = bankLock(); setText("#health-status", lock ? state.dailyPnl < 0 ? "BLOQUEADA" : "META BATIDA" : "PROTEGIDA"); $("#health-status").classList.toggle("is-locked", Boolean(lock)); if (lock) { show("#bank-lock"); setText("#bank-lock-title", lock.title); setText("#bank-lock-copy", lock.copy); } else hide("#bank-lock");
  renderOutcomeSummary();
}
function updateTradeOutcomePrompt(operationExpired = false) { const help = $("#trade-outcome-help"); if (!help) return; if (currentOutcomeRecorded) { help.textContent = "Resultado salvo. Você pode continuar acompanhando o histórico na aba Banca."; return; } help.textContent = operationExpired ? "O tempo terminou. Marque o resultado do sinal e, se quiser, informe o valor exato." : "Quando encerrar no simulador, marque o resultado para atualizar seus indicadores."; }
function renderOutcomeSummary() {
  const history = Array.isArray(state.tradeHistory) ? state.tradeHistory : []; const gains = history.filter((item) => item.kind === "gain").length; const losses = history.filter((item) => item.kind === "loss").length; const total = gains + losses;
  setText("#outcome-gains", gains); setText("#outcome-losses", losses); setText("#outcome-rate", `${total ? Math.round(gains / total * 100) : 0}%`); setText("#outcome-pnl", money(state.dailyPnl)); setText("#outcome-history-count", `${history.length} registro${history.length === 1 ? "" : "s"}`);
  const list = $("#outcome-history"); if (!list) return; list.replaceChildren();
  if (!history.length) { const empty = document.createElement("li"); empty.className = "outcome-history-empty"; empty.textContent = "Nenhuma operação marcada ainda."; list.append(empty); return; }
  history.forEach((item) => { const row = document.createElement("li"); row.className = `outcome-history-item outcome-history-item--${item.kind}`; const label = document.createElement("strong"); label.textContent = item.kind === "gain" ? "SUCESSO" : item.kind === "loss" ? "PERDA" : "NEUTRO"; const detail = document.createElement("span"); detail.textContent = `${item.symbol || "Sinal"}${item.type ? ` · ${item.type === "buy" ? "Compra" : "Venda"}` : ""}${Number.isFinite(item.confidence) ? ` · ${item.confluence || "-"}/${item.criteriaTotal || 10} · Confiança ${item.confidence}%` : ""}${Number.isFinite(item.entryPrice) && Number.isFinite(item.exitPrice) ? ` · ${price(item.entryPrice, item.market || undefined)} → ${price(item.exitPrice, item.market || undefined)}` : ""}`; const amount = document.createElement("b"); const pnl = historyPnl(item); amount.textContent = `${pnl > 0 ? "+" : pnl < 0 ? "−" : ""}${money(Math.abs(pnl))}`; amount.title = "PNL da operação"; const date = document.createElement("small"); date.textContent = new Date(item.createdAt).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }); row.append(label, detail, amount, date); list.append(row); });
}
function registerResult(kind, inputSelector = "#result-amount", fromSignal = false) {
  if (fromSignal && currentOutcomeRecorded) { showToast("Este sinal já foi registrado.", "error"); return; }
  const lock = bankLock(); if (lock) { showToast(lock.title, "error"); return; } const value = Number($(inputSelector)?.value); if (!Number.isFinite(value) || value <= 0) { showToast("Informe um valor válido.", "error"); return; }
  const projected = state.dailyPnl + (kind === "gain" ? value : -value); const limit = state.bankroll * .04; const target = state.bankroll * .06; if (kind === "loss" && projected < -limit) { showToast(`Esse Loss passa do limite de ${money(limit)}.`, "error"); return; } if (kind === "gain" && projected > target) { showToast(`Esse Gain passa da meta de ${money(target)}.`, "error"); return; }
  const signedPnl = kind === "gain" ? value : kind === "loss" ? -value : 0; state.dailyPnl = projected; state.tradeCount += 1; state.tradeHistory.unshift({ kind, amount: Math.abs(value), pnl: signedPnl, estimatedPnl: signedPnl, symbol: fromSignal ? assets[selectedResult?.symbol]?.label : "Registro manual", type: fromSignal ? selectedResult?.type : null, createdAt: Date.now() }); state.tradeHistory = state.tradeHistory.slice(0, 50); if (fromSignal) currentOutcomeRecorded = true; saveState(); updateBank(); if (fromSignal) renderTradeOutcomePanel(); showToast(kind === "gain" ? `Acerto de ${money(value)} registrado.` : `Erro de ${money(value)} registrado.`, kind === "gain" ? "success" : "error");
}
function renderTradeOutcomePanel() { const gain = $("#trade-gain"); const loss = $("#trade-loss"); const input = $("#trade-result-amount"); if (!gain || !loss) return; const canEvaluate = Boolean(selectedResult?.operationEndAt && Date.now() >= selectedResult.operationEndAt); gain.disabled = currentOutcomeRecorded || !canEvaluate; loss.disabled = currentOutcomeRecorded || !canEvaluate; if (input) input.disabled = currentOutcomeRecorded; setText("#trade-outcome-status", currentOutcomeRecorded ? "RESULTADO REGISTRADO" : "Ainda não registrado"); updateTradeOutcomePrompt(Boolean(selectedResult?.operationEndAt && Date.now() >= selectedResult.operationEndAt)); }
function clearOutcomeHistory() { if (!state.tradeHistory.length) { showToast("O histórico já está vazio.", "error"); return; } state.tradeHistory = []; state.dailyPnl = 0; state.tradeCount = 0; saveState(); updateBank(); showToast("Histórico de testes zerado."); }

function setTab(tab) { activeTab = tab; $$("[data-panel]").forEach((panel) => { panel.hidden = panel.dataset.panel !== tab; panel.classList.toggle("is-active", panel.dataset.panel === tab); }); $$('[data-tab]').forEach((button) => button.classList.toggle("is-active", button.dataset.tab === tab)); window.scrollTo({ top: 0, behavior: "smooth" }); }
function showToast(message, tone = "success") { const toast = $("#toast"); setText("#toast-copy", message); toast.classList.toggle("is-error", tone === "error"); toast.classList.add("is-visible"); clearTimeout(showToast.timer); showToast.timer = setTimeout(() => toast.classList.remove("is-visible"), 3400); }
function bindEvents() {
  $$('[data-tab]').forEach((button) => button.addEventListener("click", () => setTab(button.dataset.tab)));
  $$('[data-horizon]').forEach((button) => button.addEventListener("click", () => { state.horizon = button.dataset.horizon; applyRecommendedRisk(activeHorizon()); scanActive = false; clearInterval(scanTimer); updateHorizonUI(); clearInterval(countdownTimer); selectedResult = null; currentOutcomeRecorded = false; hide("#opportunity-card"); hide("#waiting-card"); hide("#trade-outcome-card"); show("#ready-card"); saveState(); showToast(`Tempo da corretora: ${button.textContent}. Faça uma nova análise.`); }));
  const resetRiskScan = () => { saveState(); updateHorizonUI(); scanActive = false; clearInterval(scanTimer); clearInterval(countdownTimer); selectedResult = null; currentOutcomeRecorded = false; hide("#opportunity-card"); hide("#waiting-card"); hide("#trade-outcome-card"); show("#ready-card"); showToast(`Stop -${state.stopLossPct.toFixed(2)}% | Alvo +${state.takeProfitPct.toFixed(2)}% · R/R 1:${(state.takeProfitPct / state.stopLossPct).toFixed(2)}. Faça uma nova análise.`); };
  $("#stop-loss-pct").addEventListener("change", (event) => { const value = Number(event.target.value); state.stopLossPct = Number.isFinite(value) && value > 0 ? value : 0.10; markManualRisk(); resetRiskScan(); });
  $("#take-profit-pct").addEventListener("change", (event) => { const value = Number(event.target.value); state.takeProfitPct = Number.isFinite(value) && value > 0 ? value : 0.20; markManualRisk(); resetRiskScan(); });
  $("#asset-selection").addEventListener("change", (event) => { state.assetSelection = ["AUTO", ...Object.keys(assets)].includes(event.target.value) ? event.target.value : "AUTO"; scanActive = false; clearInterval(scanTimer); saveState(); clearInterval(countdownTimer); selectedResult = null; currentOutcomeRecorded = false; hide("#opportunity-card"); hide("#waiting-card"); hide("#trade-outcome-card"); show("#ready-card"); setText("#recommended-asset", state.assetSelection === "AUTO" ? "Automático · aguardando análise" : `${assets[state.assetSelection].label} · aguardando análise`); showToast(`Ativo de análise: ${assets[state.assetSelection].label || "Automático"}.`); });
  $("#stop-scan").addEventListener("click", stopScanning);
  $("#scan-button").addEventListener("click", scanMarkets); $("#new-scan").addEventListener("click", scanMarkets); $("#new-scan-waiting").addEventListener("click", scanMarkets);
  $$(".copy-button").forEach((button) => button.addEventListener("click", () => copyPrice(button.dataset.copyKey, button)));
  $("#toggle-chart").addEventListener("click", () => { const canvas = $("#mini-chart"); canvas.hidden = !canvas.hidden; if (!canvas.hidden) { drawMiniChart(); setText("#toggle-chart", "Ocultar gráfico simplificado"); } else { $("#toggle-chart").innerHTML = '<i data-lucide="line-chart"></i> Ver gráfico simplificado'; window.lucide?.createIcons(); } });
  $("#register-gain").addEventListener("click", () => registerResult("gain")); $("#register-loss").addEventListener("click", () => registerResult("loss")); $("#trade-gain").addEventListener("click", () => registerResult("gain", "#trade-result-amount", true)); $("#trade-loss").addEventListener("click", () => registerResult("loss", "#trade-result-amount", true)); $("#confirm-exit-price").addEventListener("click", evaluateFallbackExitPrice); $("#clear-outcome-history").addEventListener("click", clearOutcomeHistory);
  $("#bankroll-input").addEventListener("change", (event) => { const value = Number(event.target.value); state.bankroll = Number.isFinite(value) ? Math.max(0, value) : 0; saveState(); updateBank(); showToast("Sua banca foi atualizada."); });
  $("#currency-input").addEventListener("change", (event) => { state.currency = event.target.value === "USD" ? "USD" : "BRL"; saveState(); updateBank(); showToast("Moeda atualizada."); });
  $$(".faq-toggle").forEach((button) => button.addEventListener("click", () => { const item = button.closest(".faq-item"); const open = item.classList.toggle("is-open"); button.setAttribute("aria-expanded", String(open)); }));
}
function init() { state.dayKey = getDayKey(); saveState(); setText("#topbar-date", new Date().toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" }).replace(".", "").toUpperCase()); updateHorizonUI(); updateBank(); renderTradeOutcomePanel(); bindEvents(); window.lucide?.createIcons(); }
init();

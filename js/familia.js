// Tela da família (quem só visualiza): abertura com a logo, total, quadrantes com as fotos e o perfil de cada um.
import { allocations, brl, CARD_PAYER, installment, monthOffsetLabel, num, ownerTotals, projection, round2, sortInvoices } from "./finance.js";
import { store } from "./store.js";
import { $, $$, app, color, daysUntil, describe, esc, first, month, slug } from "./ui.js";

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const shop = tx => String(tx.merchant || "").replace(/^(MP|EC|NVE)\s*\*\s*/i, "").trim().replace(/^MP$/i, "") || "Mercado Pago";
const buys = n => `${n} ${n === 1 ? "compra" : "compras"}`;
let observer = null, onScroll = null, homeScroll = 0, homeMonth = null;

/** Escurece a cor da pessoa até o texto branco ficar legível sobre ela. */
function deep(hex) {
  let rgb = (/^#[0-9a-f]{6}$/i.test(hex) ? hex : "#64748b").match(/[0-9a-f]{2}/gi).map(x => parseInt(x, 16));
  const lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  while (1.05 / (lum(rgb) + 0.05) < 4.6) rgb = rgb.map(v => v * 0.96);
  return `rgb(${rgb.map(Math.round).join(",")})`;
}

const photo = (owner, cls = "") => `<span class="f-photo ${cls}" style="--c:${color(owner)}"><i>${esc(first(owner)[0] || "?")}</i><img src="assets/rostos/${slug(owner)}.png" alt="" onerror="this.remove()"></span>`;

/** Número que sobe contando até o valor. */
function count(el) {
  const target = Number(el.dataset.count);
  if (still()) { el.textContent = brl(target); return; }
  const start = performance.now();
  const step = now => { const k = Math.min(1, (now - start) / 1200); el.textContent = brl(target * (1 - (1 - k) ** 4)); if (k < 1 && el.isConnected) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
const counter = (value, cls) => `<strong class="${cls}" data-count="${value}" aria-label="${brl(value)}">${brl(still() ? value : 0)}</strong>`;

/** Chuva de papel picado saindo do elemento. */
function confetti(host, amount) {
  if (still() || !host.isConnected) return;
  const box = document.createElement("span"), colors = ["#fff500", "#3ddc84", "#ffffff", "#ff4f86", "#5b8cff"];
  box.className = "f-confetti"; box.setAttribute("aria-hidden", "true");
  box.innerHTML = Array.from({ length: amount }, (_, i) => {
    const angle = Math.random() * Math.PI * 2, far = 60 + Math.random() * 130;
    return `<i style="--x:${Math.cos(angle) * far}px;--y:${Math.sin(angle) * far - 60}px;--r:${Math.random() * 900 - 450}deg;--d:${Math.random() * 180}ms;background:${colors[i % colors.length]}"></i>`;
  }).join("");
  host.append(box);
  setTimeout(() => box.remove(), 2400);
}
const stamp = '<b class="f-stamp">✓ PAGO</b>';

/** Compras sem dono: alerta com a lista ou, quando não falta nenhuma, a comemoração. */
function ownerNotice(m) {
  const { invoice, totals, transactions } = m;
  if (invoice.legacy || !m.owners.length) return "";
  if (!totals.unknownCount) return `<div class="f-notice done rise" data-party="34"><img src="assets/festa.webp" width="160" height="160" alt=""><div><strong>Uhul, conseguimos!</strong><p>Nenhuma compra pendente de identificação em ${esc(invoice.month.toLowerCase())}.</p></div></div>`;
  const n = totals.unknownCount, list = transactions.filter(tx => !allocations(tx).length).sort((a, b) => num(b.amount) - num(a.amount));
  return `<details class="f-notice warn rise"><summary><img src="assets/lupa.webp" width="160" height="160" alt=""><div><strong>${n} ${n === 1 ? "compra" : "compras"} sem dono</strong><p>${brl(totals.unknown)} ainda sem identificação. Alguma é sua?</p></div><span class="f-open">Ver ${n === 1 ? "qual é" : "quais são"}</span></summary>
    <ul>${list.map(tx => `<li><span>${esc(shop(tx))}<small>${esc(tx.date)}${tx.installment ? ` · parcela ${esc(tx.installment)}` : ""}</small></span><b>${brl(num(tx.amount))}</b></li>`).join("")}</ul><p class="f-hint">Reconheceu alguma? Avise ao João Lucas.</p></details>`;
}

/** Mostra cada bloco quando ele entra na tela. */
function reveal(instant = false) {
  observer?.disconnect();
  const show = el => { el.classList.add("on"); if (el.dataset.count) count(el); if (el.dataset.party) setTimeout(() => confetti(el, Number(el.dataset.party)), 850); };
  const items = $$("#view .rise, #view [data-count]");
  if (instant) { items.forEach(el => { el.classList.add("on", "now"); if (el.dataset.count) el.textContent = brl(Number(el.dataset.count)); }); return; }
  observer = new IntersectionObserver(entries => entries.forEach(e => { if (e.isIntersecting) { show(e.target); observer.unobserve(e.target); } }), { threshold: 0.2 });
  items.forEach(el => observer.observe(el));
}

export function leaveFamily() {
  observer?.disconnect();
  if (onScroll) { removeEventListener("scroll", onScroll); removeEventListener("resize", onScroll); onScroll = null; }
  document.body.classList.remove("fam");
  history.scrollRestoration = "auto";
}
function enter() {
  leaveFamily();
  document.body.classList.add("fam");
  history.scrollRestoration = "manual";
}

const editorBack = () => store.mode === "admin" ? '<button class="f-chip" data-action="family-off">Voltar à edição</button>' : "";

function previousMonth(m) {
  const list = sortInvoices(store.state.invoices).filter(i => i.id === store.state.activeInvoiceId || i.transactions?.length);
  return list[list.findIndex(i => i.id === m.invoice.id) - 1] || null;
}
const txOf = invoice => invoice.id === store.state.activeInvoiceId ? store.state.transactions : invoice.transactions || [];
const difference = (now, before, name) => { const d = round2(now - before); return Math.abs(d) < 0.01 ? `Igual a ${name}` : `${brl(Math.abs(d))} ${d > 0 ? "a mais" : "a menos"} que em ${name}`; };

function monthStrip(current) {
  const list = sortInvoices(store.state.invoices).filter(i => i.id === store.state.activeInvoiceId || i.transactions?.length);
  return `<nav class="f-months" aria-label="Meses">${list.map(i => `<button class="f-chip ${i.id === current.id ? "on" : ""}" data-action="family-month" data-arg="${esc(i.id)}" ${i.id === current.id ? 'aria-current="true"' : ""}>${esc(i.month.slice(0, 3))} ${String(i.year).slice(2)}</button>`).join("")}</nav>`;
}
/** Deixa o mês escolhido à vista na faixa. */
function centerMonth(again = true) { if (again) document.fonts?.ready.then(() => centerMonth(false)); const strip = $(".f-months"), on = $(".f-months .on"); if (on) strip.scrollLeft = on.offsetLeft - (strip.clientWidth - on.offsetWidth) / 2; }

/* ------------------------------------------------------------ início */
export function renderFamily({ restore = false } = {}) {
  enter();
  const m = month(), { invoice, totals, due } = m;
  if (!invoice) { $("#view").innerHTML = '<div class="f-empty">Nenhuma fatura ainda.</div>'; return; }
  const total = num(invoice.total) || totals.sum, days = daysUntil(due), prev = previousMonth(m), name = invoice.month.toLowerCase();
  const people = [...m.owners].sort((a, b) => totals.people[b].pay - totals.people[a].pay);
  const when = days > 1 ? `vence em ${days} dias` : days === 1 ? "vence amanhã" : days === 0 ? "vence hoje" : `venceu em ${due.toLocaleDateString("pt-BR")}`;
  const back = restore && homeMonth === invoice.id;
  $("#view").innerHTML = `
  <div class="f-bar" aria-hidden="true"></div>
  <h1 class="f-logo ${back ? "now" : ""}"><span class="f-drop"><img src="assets/titulo-painel.webp" width="840" height="272" alt="Painel Família"><img class="f-card" src="assets/cartao.webp" width="168" height="168" alt=""></span></h1>
  <div class="f-corner"><span class="f-tag">${esc(invoice.month.slice(0, 3))} ${esc(invoice.year)}</span>${editorBack()}</div>
  <section class="f-hero ${back ? "now" : ""}">
    <div class="f-hero-in"><span class="f-tag big">Cartão BV · fatura de ${esc(name)}</span>
      <div class="f-row">${people.map((o, i) => `<span style="--i:${i}">${photo(o)}</span>`).join("")}</div></div>
    <button class="f-cue" data-action="family-down">Deslize para ver<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 9 7 7 7-7"/></svg></button>
  </section>
  <section class="f-total" id="fTotal">
    <p class="f-label rise">Fatura de ${esc(name)} · ${when}</p>
    ${counter(total, "f-big")}
    ${prev ? `<p class="f-label rise">${difference(total, num(prev.total) || ownerTotals(txOf(prev), store.state.owners).sum, prev.month.toLowerCase())}</p>` : ""}
    <div class="f-split rise" role="img" aria-label="Divisão da fatura por pessoa">${people.map(o => `<b style="--w:${Math.max(0, totals.people[o].total) / total * 100}%;background:${color(o)}"></b>`).join("")}</div>
    ${monthStrip(invoice)}
  </section>
  <section class="f-people">
    <h2 class="rise">Toque na sua foto</h2>
    <p class="f-label rise">${people.length ? `Cada um paga para ${CARD_PAYER} até ${new Date(due.getTime() - 864e5).toLocaleDateString("pt-BR")}.` : "Esta fatura ainda não foi dividida por pessoa."}</p>
    ${totals.unknownCount ? ownerNotice(m) : ""}
    <div class="f-grid">${people.map((o, i) => {
      const p = totals.people[o], paid = m.status(o).status === "paid";
      return `<button class="f-tile rise ${paid ? "paid" : ""}" ${paid ? 'data-party="16"' : ""} style="--t:${deep(color(o))};--i:${i % 4}" data-action="go" data-arg="pessoa/${encodeURIComponent(o)}" data-owner="${esc(o)}">
        <span class="f-face">${photo(o)}${paid ? stamp : ""}</span><span class="f-tile-name">${esc(o)}</span>${counter(p.pay, "f-tile-value")}<small>${buys(p.count)}</small></button>`;
    }).join("")}</div>
    ${totals.unknownCount ? "" : ownerNotice(m)}
    <div class="f-more"><button class="f-chip" data-action="go" data-arg="completo">Ver painel completo</button></div>
  </section>`;

  // A logo começa grande no centro e encolhe para o canto conforme a rolagem.
  const logo = $(".f-logo"), bar = $(".f-bar"), corner = $(".f-corner"), hero = $(".f-hero-in"), cue = $(".f-cue");
  const place = () => {
    const vw = document.documentElement.clientWidth, vh = innerHeight, side = Math.max(18, (vw - 1160) / 2);
    const p = Math.min(1, Math.max(0, scrollY / (vh * 0.5))), e = p * p * (3 - 2 * p);
    const big = Math.min(vw * 0.82, 780, vh * 1.05), small = vw < 700 ? 128 : 172;
    const y0 = vh * 0.4 - big * 0.324 / 2 - vh * 0.06, width = big + (small - big) * e;
    logo.style.width = `${big}px`;
    logo.style.transform = `translate(${(vw - big) / 2 * (1 - e) + side * e}px, ${y0 * (1 - e) + 16 * e}px) scale(${width / big})`;
    hero.style.top = `${y0 + big * 0.324 + 26}px`;
    hero.style.opacity = cue.style.opacity = Math.max(0, 1 - p * 1.7);
    hero.style.transform = `translateY(${-90 * p}px)`;
    bar.style.opacity = corner.style.opacity = Math.max(0, p * 2 - 1);
    corner.style.visibility = p > 0.5 || store.mode === "admin" ? "visible" : "hidden";
    if (store.mode === "admin") corner.style.opacity = 1;
    corner.style.right = `${side}px`;
    homeScroll = scrollY; homeMonth = invoice.id;
  };
  if (back) scrollTo(0, homeScroll); else scrollTo(0, 0);
  onScroll = place;
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", onScroll);
  place(); centerMonth();
  reveal(back);
}
export const familyDown = () => $("#fTotal").scrollIntoView({ behavior: still() ? "auto" : "smooth", block: "center" });
export function familyMonth(id) {
  const at = scrollY, person = $(".f-prof")?.dataset.owner;
  app.monthId = id;
  if (person) return renderFamilyPerson(person);
  homeMonth = id; homeScroll = at;
  renderFamily({ restore: true });
  $$("#view [data-count]").forEach(count);
}

/* ------------------------------------------------------------ perfil */
export function renderFamilyPerson(owner) {
  enter();
  const m = month(), p = m.totals.people[owner], personal = store.mode === "person", { invoice, due } = m, name = invoice.month.toLowerCase(), s = m.status(owner);
  const prev = previousMonth(m), before = prev ? ownerTotals(txOf(prev), store.state.owners).people[owner] : null, next = projection(m.transactions, owner)[0] || 0;
  const items = [...p.items].sort((x, y) => y.a.amount - x.a.amount), others = m.owners.filter(o => o !== owner);
  const day = d => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  const pay = s.status === "paid" ? "✓ Pagamento registrado" : daysUntil(due) < 0 ? `O prazo era ${day(owner === CARD_PAYER ? due : new Date(due.getTime() - 864e5))}` : owner === CARD_PAYER ? `Paga o cartão até ${day(due)}` : `Pague para ${CARD_PAYER} até ${day(new Date(due.getTime() - 864e5))}`;
  const facts = [
    before?.count ? difference(p.total, before.total, prev.month.toLowerCase()) : "",
    p.pending > 0.004 ? `${brl(p.pending)} fica para depois` : "",
    owner === CARD_PAYER && p.covers > 0.004 ? `Inclui ${brl(p.covers)} que cobre de outros` : "",
    s.missing > 0.004 ? `Faltam ${brl(s.missing)}` : "",
    next > 0.004 ? `${monthOffsetLabel(invoice, 1).split(" ")[0]} já tem ${brl(next)} em parcelas` : "",
  ].filter(Boolean);
  $("#view").innerHTML = `
  <div class="f-prof-top">${personal ? '<span class="f-home">' : '<button class="f-home" data-action="go" data-arg="mes" aria-label="Voltar ao início">'}<img src="assets/titulo-painel.webp" width="840" height="272" alt="Painel Família">${personal ? `</span><span class="f-tag">${esc(invoice.month.slice(0, 3))} ${esc(invoice.year)}</span>` : '</button><button class="f-chip" data-action="go" data-arg="mes">‹ Todo mundo</button>'}</div>
  <div class="f-prof" data-owner="${esc(owner)}" style="--c:${color(owner)}">
    <section class="f-me ${s.status === "paid" ? "paid rise" : ""}" ${s.status === "paid" ? 'data-party="30"' : ""}><span class="f-face">${photo(owner, "xl")}${s.status === "paid" ? stamp : ""}</span>
      <p class="f-label">${esc(owner)}, sua parte em ${esc(name)}</p>
      ${counter(p.pay, "f-big")}
      <span class="f-tag pay ${s.status === "paid" ? "ok" : ""}">${pay}</span>
      ${facts.length ? `<ul class="f-facts">${facts.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
      ${monthStrip(invoice)}
    </section>
    <section class="f-buys"><h2>${items.length ? buys(items.length) : "Nenhuma compra neste mês"}</h2>
      <div class="f-list">${items.map(({ tx, a }, i) => {
        const part = installment(tx.installment), last = part && part.current === part.total, shared = Math.abs(a.amount - num(tx.amount)) > 0.005;
        return `<article class="f-buy rise" style="--i:${Math.min(i, 7) % 4}"><div><b>${esc(shop(tx))}</b>
          <small>${esc(tx.date)} · ${a.amount < 0 ? "estorno" : part ? `parcela ${part.current} de ${part.total}` : "à vista"}</small>
          ${describe(tx) ? `<small>${esc(describe(tx))}</small>` : ""}${shared ? `<small>sua parte de ${brl(tx.amount)}</small>` : ""}${a.amount - a.dueNow > 0.004 ? `<small>paga ${brl(a.dueNow)} agora</small>` : ""}</div>
          <strong class="${a.amount < 0 ? "minus" : ""}">${brl(a.amount)}</strong>
          ${part ? `<span class="f-part"><i style="--w:${part.current / part.total * 100}%"></i></span>${last ? "<em>última parcela</em>" : ""}` : ""}</article>`;
      }).join("")}</div>
    </section>
  </div>
  ${others.length ? `<section class="f-others"><p class="f-label">Ver outra pessoa</p><div>${others.map(o => `<button data-action="go" data-arg="pessoa/${encodeURIComponent(o)}">${photo(o)}<span>${esc(first(o))}</span></button>`).join("")}</div></section>` : ""}`;
  scrollTo(0, 0); centerMonth();
  reveal();
}

/** Troca de tela com a foto "voando" do quadrante para o perfil (e de volta), quando o navegador permite. */
export function familyTransition(owner, draw) {
  if (!document.startViewTransition || still()) return draw();
  const tile = o => $(`.f-tile[data-owner="${CSS.escape(o)}"] .f-photo`), from = owner && tile(owner), leaving = !owner && $(".f-me .f-photo") && $(".f-prof").dataset.owner;
  if (from) from.style.viewTransitionName = "foto";
  let to = null;
  const t = document.startViewTransition(() => {
    draw();
    if (leaving && (to = tile(leaving))) to.style.viewTransitionName = "foto";
  });
  t.finished.finally(() => { if (to) to.style.viewTransitionName = ""; });
}

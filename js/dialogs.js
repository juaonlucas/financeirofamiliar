// Diálogos de edição: lançamento, pagamento, mensagem, perfil, link pessoal, configurações e imagem.
import { allocations, assignOwners, brl, CARD_PAYER, defaultPayTo, groupMessage, installment, num, projection, round2, splitCents, unclaimed, unclaimedMessage, whatsappMessage } from "./finance.js";
import { commit, connect, disconnect, getKey, store } from "./store.js";
import { $, $$, app, avatar, color, describe, esc, first, month, openDialog, settlementTarget, slug, toast } from "./ui.js";

/* ------------------------------------------------------------ lançamento */
export function editTransaction(id) {
  const m = month(), isNew = id === "new";
  const tx = isNew ? { id: 0, date: "", merchant: "", installment: "", location: "", amount: 0, owner: "", note: "", shares: [] } : m.transactions.find(t => t.id === Number(id));
  if (!tx) return;
  let rows = allocations(tx).map(a => ({ ...a }));
  const owners = store.state.owners;
  const dialog = openDialog(`
    <div class="dlg-h"><div><div class="eyebrow">${isNew ? "Novo lançamento" : "Lançamento da fatura"}</div><h3>${esc(isNew ? "Lançamento manual" : tx.merchant)}</h3></div><button class="x" data-close aria-label="Fechar">×</button></div>
    <div class="form">
      <div class="f2"><label>Data<input id="fDate" value="${esc(tx.date)}" placeholder="DD/MM"></label><label>Parcela<input id="fInst" value="${esc(tx.installment)}" placeholder="01/05"></label></div>
      <label>Nome na fatura<input id="fMerchant" value="${esc(tx.merchant)}"></label>
      <div class="f2"><label>Local<input id="fLocation" value="${esc(tx.location)}"></label><label>Valor<input id="fAmount" type="number" step="0.01" value="${num(tx.amount)}"></label></div>
      <label>O que é <small>(descrição e lembrete; aparece embaixo do nome da loja, que não muda)</small><textarea id="fNote" rows="2" placeholder="Ex.: óculos da Evane, peças do carro">${esc(describe(tx))}</textarea></label>
      <fieldset><legend>De quem é</legend>
        <div class="chips">${owners.map(o => `<button type="button" class="chip" style="--c:${color(o)}" data-owner="${esc(o)}">${avatar(o)}${esc(first(o))}</button>`).join("")}</div>
        <div id="fRows"></div>
      </fieldset>
      <details ${tx.agreement ? "open" : ""}><summary>Acordo com alguém de fora da família</summary>
        <div class="f2"><label>Cobrar de<input id="fAgPerson" value="${esc(tx.agreement?.person || "")}" placeholder="Ex.: Leandro"></label><label>Quanto<input id="fAgAmount" type="number" step="0.01" value="${tx.agreement?.amount ?? ""}"></label></div>
        <label>Motivo<input id="fAgNote" value="${esc(tx.agreement?.note || "")}"></label>
      </details>
    </div>
    <div class="dlg-actions">${isNew ? "" : '<button class="btn danger" id="fDelete">Excluir</button>'}<span class="grow"></span><button class="btn" data-close>Cancelar</button><button class="btn primary" id="fSave">Salvar</button></div>`);

  const amount = () => num($("#fAmount").value);
  const drawRows = () => {
    $$("#dialog [data-owner]").forEach(b => { const on = rows.some(r => r.owner === b.dataset.owner); b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
    const sum = round2(rows.reduce((s, r) => s + num(r.amount), 0));
    $("#fRows").innerHTML = rows.length ? `<div class="share-rows">${rows.map((r, i) => `
      <div class="share-row"><strong style="color:${color(r.owner)}">${esc(r.owner)}</strong>
        <label>Responde por<input type="number" step="0.01" data-i="${i}" data-k="amount" value="${num(r.amount)}"></label>
        <label>Paga agora<input type="number" step="0.01" data-i="${i}" data-k="dueNow" value="${num(r.dueNow)}"></label>
        <label>Paga para<select data-i="${i}" data-k="payTo"><option value="">— (paga o cartão)</option>${owners.filter(o => o !== r.owner).map(o => `<option ${r.payTo === o ? "selected" : ""}>${esc(o)}</option>`).join("")}</select></label>
        <label class="wide">Observação do combinado<input data-i="${i}" data-k="variationNote" value="${esc(r.variationNote || "")}" placeholder="Ex.: paga R$ 50 agora, resto em dezembro"></label>
      </div>`).join("")}</div>
      ${Math.abs(sum - amount()) > 0.009 ? `<p class="warn-text">A soma das partes (${brl(sum)}) difere do valor (${brl(amount())}).</p>` : ""}` : '<p class="sub">Sem dono. Escolha uma ou mais pessoas acima.</p>';
    $$("#fRows [data-k]").forEach(input => input.oninput = input.onchange = () => {
      const r = rows[input.dataset.i], k = input.dataset.k;
      r[k] = k === "amount" || k === "dueNow" ? num(input.value) : input.value;
      if (k === "amount") r.dueNow = r[k];
      if (k === "amount") drawRows();
    });
  };
  $$("#dialog [data-owner]").forEach(b => b.onclick = () => {
    const o = b.dataset.owner, list = rows.some(r => r.owner === o) ? rows.filter(r => r.owner !== o).map(r => r.owner) : [...rows.map(r => r.owner), o];
    const values = list.length ? splitCents(amount(), list.length) : [];
    rows = list.map((owner, i) => ({ owner, amount: values[i], dueNow: values[i], payTo: defaultPayTo(owner), variationNote: "" }));
    drawRows();
  });
  $("#fAmount").onchange = () => { const values = rows.length ? splitCents(amount(), rows.length) : []; rows.forEach((r, i) => { r.amount = values[i]; r.dueNow = values[i]; }); drawRows(); };
  drawRows();

  $("#fSave").onclick = () => {
    const sum = round2(rows.reduce((s, r) => s + num(r.amount), 0));
    if (rows.length && Math.abs(sum - amount()) > 0.009) return toast("A soma das partes precisa ser igual ao valor.");
    const target = isNew ? tx : m.transactions.find(t => t.id === tx.id);
    Object.assign(target, { date: $("#fDate").value.trim(), installment: $("#fInst").value.trim(), merchant: $("#fMerchant").value.trim() || "LANÇAMENTO MANUAL", location: $("#fLocation").value.trim(), amount: amount() });
    const note = $("#fNote").value.trim();
    if (note || describe(target)) target.note = note;
    if (rows.length === 1) Object.assign(target, { owner: rows[0].owner, dueNow: num(rows[0].dueNow), payTo: rows[0].payTo, variationNote: rows[0].variationNote || "", shares: [] });
    else if (rows.length > 1) Object.assign(target, { owner: rows.map(r => r.owner).join(" e "), dueNow: target.amount, payTo: "", variationNote: "", shares: rows.map(r => ({ owner: r.owner, amount: num(r.amount), dueNow: num(r.dueNow), payTo: r.payTo, variationNote: r.variationNote || "" })) });
    else assignOwners(target, []);
    const person = $("#fAgPerson").value.trim(), agAmount = num($("#fAgAmount").value);
    target.agreement = person && agAmount ? { person, amount: agAmount, note: $("#fAgNote").value.trim() } : null;
    if (isNew) {
      const all = [...store.state.transactions, ...store.state.invoices.flatMap(i => i.transactions || [])];
      target.id = Math.max(0, ...all.map(t => Number(t.id) || 0)) + 1;
      target.invoiceId = app.monthId;
      m.transactions.push(target);
    }
    commit(); dialog.close(); toast("Lançamento salvo");
  };
  $("#fDelete")?.addEventListener("click", () => {
    if (!confirm(`Excluir "${tx.merchant}" (${brl(tx.amount)})? Ele vai para a lixeira do painel.`)) return;
    m.transactions.splice(m.transactions.indexOf(tx), 1);
    store.state.deletedTransactions.push({ ...structuredClone(tx), deletedAt: new Date().toISOString() });
    commit(); dialog.close(); toast("Lançamento excluído");
  });
}

/* ------------------------------------------------------------ pagamento */
export function editPayment(owner) {
  const m = month(), p = m.totals.people[owner], s = m.status(owner), target = settlementTarget(owner);
  let status = s.status;
  const dialog = openDialog(`
    <div class="dlg-h"><div class="prow">${avatar(owner, "sm")}<div><div class="eyebrow">Pagamento de ${esc(m.invoice.month)}</div><h3>${esc(owner)} · ${brl(p.pay)}</h3></div></div><button class="x" data-close aria-label="Fechar">×</button></div>
    <div class="seg" role="radiogroup">${[["pend", "A cobrar"], ["sent", "Cobrança enviada"], ["paid", "Pago"]].map(([k, l]) => `<button type="button" data-st="${k}" role="radio">${l}</button>`).join("")}</div>
    <div id="payPaid" class="form">
      <label>Quanto ${owner === CARD_PAYER ? "foi pago" : `chegou para ${CARD_PAYER}`}<input id="pReceived" type="number" step="0.01" value="${s.received ?? p.pay}"></label>
      <div id="pDiff"></div>
    </div>
    <div class="dlg-actions"><span class="grow"></span><button class="btn" data-close>Cancelar</button><button class="btn primary" id="pSave">Salvar</button></div>`);
  const draw = () => {
    $$("#dialog [data-st]").forEach(b => { b.classList.toggle("on", b.dataset.st === status); b.setAttribute("aria-checked", b.dataset.st === status); });
    $("#payPaid").hidden = status !== "paid";
    const diff = round2(p.pay - num($("#pReceived").value));
    $("#pDiff").innerHTML = diff > 0.004 ? `<label>Faltam ${brl(diff)}. Quem cobre?<select id="pCover"><option value="">Ninguém ainda</option>${store.state.owners.filter(o => o !== owner).map(o => `<option ${s.coveredBy === o ? "selected" : ""}>${esc(o)}</option>`).join("")}<option ${s.coveredBy === "Próximo mês" ? "selected" : ""}>Próximo mês</option></select></label>`
      : diff < -0.004 ? `<p class="sub">Pagou ${brl(-diff)} a mais (fica como crédito).</p>` : "";
  };
  $$("#dialog [data-st]").forEach(b => b.onclick = () => { status = b.dataset.st; draw(); });
  $("#pReceived").oninput = draw;
  draw();
  $("#pSave").onclick = () => {
    const now = new Date().toISOString();
    if (status === "pend") { delete target.sentAt; delete target.verified; delete target.verifiedAt; delete target.received; delete target.coveredBy; }
    if (status === "sent") { target.sentAt ||= now; delete target.verified; delete target.verifiedAt; delete target.received; delete target.coveredBy; }
    if (status === "paid") { target.sentAt ||= now; target.verified = true; target.verifiedAt ||= now; target.received = num($("#pReceived").value); target.coveredBy = $("#pCover")?.value || ""; }
    commit(); dialog.close(); toast(status === "paid" ? `${first(owner)}: pagamento registrado` : "Situação atualizada");
  };
}

/* ------------------------------------------------------------ imagens (canvas) */
function canvasKit(ctx) {
  const W = 1080, PAD = 60, F = "Segoe UI, Roboto, Helvetica, Arial, sans-serif";
  const font = (w, size, style = "") => { ctx.font = `${style} ${w} ${size}px ${F}`.trim(); };
  const fit = (text, max) => { if (ctx.measureText(text).width <= max) return text; let t = text; while (t && ctx.measureText(t + "…").width > max) t = t.slice(0, -1); return t + "…"; };
  const wrap = (text, max, limit = 3) => {
    const words = String(text).split(/\s+/), lines = [];
    let line = "";
    for (const w of words) { const next = line ? `${line} ${w}` : w; if (ctx.measureText(next).width > max && line) { lines.push(line); line = w; } else line = next; }
    if (line) lines.push(line);
    return lines.length > limit ? [...lines.slice(0, limit - 1), fit(lines.slice(limit - 1).join(" "), max)] : lines;
  };
  const pill = (text, x, y, bg, fg) => { font(700, 22); const w = ctx.measureText(text).width + 28; ctx.fillStyle = bg; ctx.beginPath(); ctx.roundRect(x, y - 26, w, 36, 18); ctx.fill(); ctx.fillStyle = fg; ctx.fillText(text, x + 14, y); return w + 10; };
  return { W, PAD, font, fit, wrap, pill };
}

const loadImage = src => new Promise(resolve => {
  const img = new Image();
  img.onload = () => resolve(img); img.onerror = () => resolve(null);
  img.src = src;
});
/** Foto de perfil (assets/rostos/<nome>.png); null quando a pessoa não tem foto. */
const loadFace = owner => loadImage(`assets/rostos/${slug(owner)}.png`);
const loadBrand = () => Promise.all(["titulo-painel.webp", "cartao.webp", "grao.png"].map(f => loadImage(`assets/${f}`)));

/** Cabeçalho das imagens, igual ao do site: degradê, cartão vazado no fundo, logo, emoji do cartão e faixa amarela. Sem `accent`, o fundo não ganha a linha de baixo. */
function drawHeader(ctx, [logo, card], { W, PAD, font }, H, label, accent = "") {
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
  const base = ctx.createLinearGradient(W * 0.2, 0, W * 0.8, H);
  base.addColorStop(0, "#1d3d8f"); base.addColorStop(0.6, "#13285c"); base.addColorStop(1, "#0f2250");
  ctx.fillStyle = base; ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 720);
  glow.addColorStop(0, "rgba(49,94,231,.6)"); glow.addColorStop(1, "rgba(49,94,231,0)");
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.translate(W - 190, 215); ctx.rotate(-14 * Math.PI / 180);
  ctx.strokeStyle = "rgba(42,77,166,.5)"; ctx.lineWidth = 27; ctx.lineCap = "round";
  ctx.beginPath(); ctx.roundRect(-250, -175, 500, 350, 50); ctx.moveTo(-250, -50); ctx.lineTo(250, -50); ctx.stroke(); ctx.restore();
  const shadow = (blur, y) => { ctx.shadowColor = "rgba(8,21,58,.7)"; ctx.shadowBlur = blur; ctx.shadowOffsetY = y; };
  const LW = 430, LH = logo ? LW * logo.naturalHeight / logo.naturalWidth : 0;
  if (logo) { ctx.save(); shadow(24, 12); ctx.drawImage(logo, PAD, 36, LW, LH); ctx.restore(); }
  if (card) { ctx.save(); shadow(14, 8); ctx.translate(PAD + LW + 34, 160); ctx.rotate(-12 * Math.PI / 180); ctx.drawImage(card, -50, -50, 100, 100); ctx.restore(); }
  ctx.save(); ctx.translate(PAD + 14, 194); ctx.rotate(Math.PI / 180);
  font(700, 25); const w = ctx.measureText(label).width + 44;
  ctx.save(); shadow(18, 10); ctx.fillStyle = "#fff500"; ctx.beginPath(); ctx.roundRect(0, 0, w, 48, 14); ctx.fill(); ctx.restore();
  ctx.fillStyle = "#13285c"; ctx.fillText(label, 22, 33); ctx.restore();
  ctx.restore();
  if (accent) { ctx.fillStyle = accent; ctx.fillRect(0, H, W, 12); }
}
/** Grão do cabeçalho: última camada, por cima de tudo. */
function drawGrain(ctx, grain, W, H) {
  if (!grain) return;
  ctx.save(); ctx.globalAlpha = 0.75; ctx.fillStyle = ctx.createPattern(grain, "repeat"); ctx.fillRect(0, 0, W, H); ctx.restore();
}

/** Desenha a foto redonda com anel na cor da pessoa (ou a inicial, sem foto). */
function drawFace(ctx, img, owner, cx, cy, r) {
  ctx.fillStyle = color(owner); ctx.beginPath(); ctx.arc(cx, cy, r + 5, 0, Math.PI * 2); ctx.fill();
  if (img) {
    const side = Math.min(img.naturalWidth, img.naturalHeight), sx = (img.naturalWidth - side) / 2, sy = (img.naturalHeight - side) / 2;
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = "#fff"; ctx.fillRect(cx - r, cy - r, 2 * r, 2 * r);
    ctx.drawImage(img, sx, sy, side, side, cx - r, cy - r, 2 * r, 2 * r);
    ctx.restore();
  } else {
    ctx.font = `800 ${Math.round(r * 0.9)}px Segoe UI, Roboto, Helvetica, Arial, sans-serif`; ctx.fillStyle = "#fff"; ctx.textAlign = "center";
    ctx.fillText(first(owner).slice(0, 1).toUpperCase(), cx, cy + r * 0.32); ctx.textAlign = "left";
  }
}

async function showImage(canvas, name, title, alt) {
  const blob = await new Promise(r => canvas.toBlob(r, "image/png"));
  const url = URL.createObjectURL(blob);
  const dialog = openDialog(`<div class="dlg-h"><h3>${esc(title)}</h3><button class="x" data-close aria-label="Fechar">×</button></div>
    <img class="share-preview" src="${url}" alt="${esc(alt)}">
    <div class="dlg-actions"><a class="btn" href="${url}" download="${esc(name)}">Baixar PNG</a><span class="grow"></span><button class="btn primary" id="imgShare">Compartilhar</button></div>`);
  $("#imgShare").onclick = async () => {
    const file = new File([blob], name, { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: name }); } catch { /* cancelado */ } }
    else toast("Use “Baixar PNG” e envie pelo WhatsApp");
  };
  dialog.addEventListener("close", () => URL.revokeObjectURL(url), { once: true });
}

const loadSora = async () => { try { await Promise.all(["600", "700", "800"].map(w => document.fonts.load(`${w} 40px Sora`, "R$ ção"))); } catch { /* segue com a fonte do sistema */ } };

/** Imagem do resumo geral: fundo do cabeçalho na folha inteira e uma caixa branca por pessoa. */
export async function groupImage() {
  const m = month(), { totals, owners, invoice } = m, canvas = document.createElement("canvas"), ctx = canvas.getContext("2d");
  const kit = canvasKit(ctx), { W, fit } = kit, PAD = 48, brand = await loadBrand();
  await loadSora();
  const sora = (w, size) => { ctx.font = `${w} ${size}px Sora, Segoe UI, Roboto, Helvetica, Arial, sans-serif`; };
  const total = num(invoice.total) || totals.sum, deadline = new Date(m.due.getTime() - 864e5).toLocaleDateString("pt-BR");
  const people = owners.filter(o => totals.people[o] && (totals.people[o].count || Math.abs(totals.people[o].pay) > 0.004));
  const list = [...people.filter(o => o !== CARD_PAYER).sort((a, b) => totals.people[b].pay - totals.people[a].pay), ...people.filter(o => o === CARD_PAYER)];
  const paidSum = round2(people.reduce((s, o) => s + totals.people[o].pay, 0));
  const checks = [
    ...(totals.unknownCount ? [] : [["ok", Math.abs(paidSum - total) < 0.02 ? "Todas as compras têm dono e a soma bate com a fatura" : "Todas as compras foram identificadas"]]),
    totals.lateFees >= 1 ? ["warn", `${brl(totals.lateFees)} de multa e juros por atraso`] : ["ok", "Sem multa nem juros nesta fatura"],
  ];
  const faces = Object.fromEntries(await Promise.all(list.map(async o => [o, await loadFace(o)])));
  const BOX = 156, GAP = 22, TOP = 522, BW = W - 2 * PAD, rows = list.length + (totals.unknownCount ? 1 : 0), BLUE = "#1d3d8f";
  const totalY = TOP + rows * (BOX + GAP) + 14;
  canvas.width = W; canvas.height = totalY + 150 + 66 + checks.length * 52 + 74;

  drawHeader(ctx, brand, kit, canvas.height, "Cartão BV · resumo da fatura");
  ctx.fillStyle = "#fff"; sora(800, 70); ctx.fillText(`${invoice.month} ${invoice.year}`, PAD + 6, 356);
  ctx.fillStyle = "#dfe6fb"; sora(600, 29); ctx.fillText(`Total ${brl(total)} · vence em ${m.due.toLocaleDateString("pt-BR")}`, PAD + 8, 410);
  ctx.fillStyle = "#fff500"; sora(700, 29); ctx.fillText(`Cada um paga para ${CARD_PAYER} até ${deadline}`, PAD + 8, 474);

  const box = (y, h, fill) => {
    ctx.save(); ctx.shadowColor = "rgba(6,15,44,.6)"; ctx.shadowBlur = 34; ctx.shadowOffsetY = 16;
    ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(PAD, y, BW, h, 36); ctx.fill(); ctx.restore();
  };
  const value = (text, y, size) => { sora(800, size); ctx.textAlign = "right"; ctx.fillText(text, W - PAD - 40, y); const w = ctx.measureText(text).width; ctx.textAlign = "left"; return w; };
  // De baixo para cima: a sombra de cada caixa cai sobre a seguinte.
  const slots = [...list, ...(totals.unknownCount ? [null] : [])].map((o, k) => ({ o, y: TOP + k * (BOX + GAP) }));
  for (const { o, y } of [...slots].reverse()) {
    const cy = y + BOX / 2, x = PAD + 160;
    if (!o) {
      ctx.save(); ctx.strokeStyle = "rgba(223,230,251,.75)"; ctx.lineWidth = 3; ctx.setLineDash([14, 11]);
      ctx.beginPath(); ctx.roundRect(PAD + 2, y + 2, BW - 4, BOX - 4, 34); ctx.stroke(); ctx.restore();
      ctx.fillStyle = "#fff500"; ctx.beginPath(); ctx.arc(PAD + 86, cy, 45, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = BLUE; sora(800, 50); ctx.textAlign = "center"; ctx.fillText("?", PAD + 86, cy + 18); ctx.textAlign = "left";
      ctx.fillStyle = "#fff"; value(brl(totals.unknown), cy + 19, 52);
      sora(700, 42); ctx.fillText("Sem dono", x, cy - 2);
      ctx.fillStyle = "#dfe6fb"; sora(600, 25); ctx.fillText(`${totals.unknownCount} ${totals.unknownCount === 1 ? "compra" : "compras"} para identificar`, x, cy + 38);
      continue;
    }
    const p = totals.people[o], st = m.status(o);
    box(y, BOX, "#fff");
    drawFace(ctx, faces[o], o, PAD + 86, cy, 47);
    ctx.fillStyle = BLUE;
    const vw = value(brl(p.pay), cy + 19, 54), room = W - PAD - 40 - vw - 28 - x;
    let size = 44; do sora(700, size); while (ctx.measureText(o).width > room && --size > 34);
    ctx.fillText(fit(o, room), x, cy - 2);
    ctx.fillStyle = "#5a6b99"; sora(600, 25);
    const sub = `${p.count} ${p.count === 1 ? "compra" : "compras"}${o === CARD_PAYER ? " · paga o cartão" : p.pending > 0.004 ? ` · ${brl(p.pending)} depois` : ""}`;
    ctx.fillText(sub, x, cy + 38);
    if (st.status === "paid") kit.pill("✓ pagou", x + ctx.measureText(sub).width + 16, cy + 38, "#e7f6ee", "#14804a");
  }

  box(totalY, 150, "#fff500");
  ctx.fillStyle = "#13285c"; value(brl(total), totalY + 96, 62);
  sora(800, 38); ctx.fillText("Total da fatura", PAD + 40, totalY + 70);
  sora(600, 26); ctx.fillText(`vence em ${m.due.toLocaleDateString("pt-BR")}`, PAD + 40, totalY + 110);
  let y = totalY + 150 + 66;
  for (const [kind, text] of checks) {
    ctx.fillStyle = kind === "ok" ? "#3ddc84" : "#fff500"; ctx.beginPath(); ctx.arc(PAD + 24, y - 9, 17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#13285c"; ctx.font = "800 21px Segoe UI, Roboto, sans-serif"; ctx.textAlign = "center"; ctx.fillText(kind === "ok" ? "✓" : "!", PAD + 24, y - 1); ctx.textAlign = "left";
    ctx.fillStyle = "#fff"; sora(600, 27); ctx.fillText(text, PAD + 58, y);
    y += 52;
  }
  ctx.fillStyle = "#a9b8e6"; sora(600, 21); ctx.fillText(`Painel Família · gerado em ${new Date().toLocaleDateString("pt-BR")} · ${location.host}`, PAD + 6, y + 18);
  drawGrain(ctx, brand[2], W, canvas.height);
  await showImage(canvas, `resumo-${invoice.month}-${invoice.year}.png`, "Imagem do resumo", `Resumo da fatura de ${invoice.month}`);
}

/* ------------------------------------------------------------ resumo para o grupo */
export function groupSummary() {
  const m = month(), text = groupMessage({ invoice: m.invoice, totals: m.totals, owners: m.owners, statusOf: m.status, dueDate: m.due, link: `${location.origin}/` });
  openDialog(`
    <div class="dlg-h"><h3>Resumo para o grupo</h3><button class="x" data-close aria-label="Fechar">×</button></div>
    <pre class="msg">${esc(text)}</pre>
    <div class="dlg-actions"><button class="btn primary" id="gCopy">Copiar</button><button class="btn" id="gImg">Imagem do resumo</button><span class="grow"></span><a class="btn wa" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(text)}">Abrir no WhatsApp</a></div>`);
  $("#gCopy").onclick = async () => { try { await navigator.clipboard.writeText(text); toast("Resumo copiado"); } catch { toast("Não foi possível copiar"); } };
  $("#gImg").onclick = () => groupImage();
}

/** Lista das compras sem dono, para a família responder no grupo quais são de cada um. */
export function unclaimedSummary() {
  const m = month(), items = unclaimed(m.transactions);
  if (!items.length) return toast("Não há compras sem dono");
  const text = unclaimedMessage({ invoice: m.invoice, items, link: `${location.origin}/` });
  openDialog(`
    <div class="dlg-h"><h3>Compras sem dono</h3><button class="x" data-close aria-label="Fechar">×</button></div>
    <pre class="msg">${esc(text)}</pre>
    <div class="dlg-actions"><button class="btn primary" id="uCopy">Copiar</button><span class="grow"></span><a class="btn wa" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(text)}">Abrir no WhatsApp</a></div>`);
  $("#uCopy").onclick = async () => { try { await navigator.clipboard.writeText(text); toast("Lista copiada: é só colar no grupo"); } catch { toast("Não foi possível copiar"); } };
}

/* ------------------------------------------------------------ WhatsApp */
export function sendMessage(owner) {
  const m = month(), text = whatsappMessage({ owner, invoice: m.invoice, person: m.totals.people[owner], status: m.status(owner), dueDate: m.due });
  const phone = String(store.state.profiles[owner]?.phone || "").replace(/\D/g, "");
  const url = `https://wa.me/${phone ? (phone.length <= 11 ? "55" + phone : phone) : ""}?text=${encodeURIComponent(text)}`;
  const dialog = openDialog(`
    <div class="dlg-h"><div class="prow">${avatar(owner, "sm")}<h3>Mensagem para ${esc(owner)}</h3></div><button class="x" data-close aria-label="Fechar">×</button></div>
    <pre class="msg">${esc(text)}</pre>
    ${phone ? "" : `<p class="sub">Dica: cadastre o WhatsApp de ${esc(first(owner))} em “Editar perfil” para a conversa abrir direto.</p>`}
    <div class="dlg-actions"><button class="btn" id="mCopy">Copiar</button><span class="grow"></span><a class="btn wa" id="mOpen" target="_blank" rel="noopener" href="${url}">Abrir no WhatsApp</a></div>`);
  const markSent = () => {
    if (store.mode !== "admin" || m.status(owner).status !== "pend") return;
    settlementTarget(owner).sentAt = new Date().toISOString();
    commit();
  };
  $("#mCopy").onclick = async () => { try { await navigator.clipboard.writeText(text); toast("Mensagem copiada"); markSent(); } catch { toast("Não foi possível copiar"); } };
  $("#mOpen").onclick = () => { markSent(); setTimeout(() => dialog.close(), 300); };
}

/* ------------------------------------------------------------ perfis */
export function editProfile(owner) {
  const state = store.state, isNew = !owner, p = isNew ? {} : state.profiles[owner] || {};
  const used = !isNew && [...state.transactions, ...state.invoices.flatMap(i => i.transactions || [])].some(tx => allocations(tx).some(a => a.owner === owner));
  const dialog = openDialog(`
    <div class="dlg-h"><h3>${isNew ? "Nova pessoa" : `Perfil de ${esc(owner)}`}</h3><button class="x" data-close aria-label="Fechar">×</button></div>
    <div class="form">
      <label>Nome<input id="prName" value="${esc(owner || "")}" placeholder="Ex.: Maria"></label>
      <div class="f2"><label>WhatsApp<input id="prPhone" value="${esc(p.phone || "")}" placeholder="82 99999-0000" inputmode="tel"></label><label>Cor<input id="prColor" type="color" value="${color(owner || "") || "#64748b"}"></label></div>
      <label>Observações<textarea id="prNotes" rows="2">${esc(p.notes || "")}</textarea></label>
    </div>
    <div class="dlg-actions">${!isNew && !used && owner !== CARD_PAYER ? '<button class="btn danger" id="prDelete">Remover</button>' : ""}<span class="grow"></span><button class="btn" data-close>Cancelar</button><button class="btn primary" id="prSave">Salvar</button></div>`);
  $("#prSave").onclick = () => {
    const name = $("#prName").value.trim();
    if (!name) return toast("Informe o nome.");
    if (name !== owner && state.owners.includes(name)) return toast("Já existe alguém com esse nome.");
    if (isNew) { state.owners.push(name); state.profiles[name] = {}; }
    else if (name !== owner) renameOwner(owner, name);
    Object.assign(state.profiles[name], { phone: $("#prPhone").value.trim(), color: $("#prColor").value, notes: $("#prNotes").value.trim() });
    commit(); dialog.close(); toast("Perfil salvo");
    if (!isNew && name !== owner) location.hash = `pessoa/${encodeURIComponent(name)}`;
  };
  $("#prDelete")?.addEventListener("click", () => {
    if (!confirm(`Remover ${owner} do painel?`)) return;
    state.owners.splice(state.owners.indexOf(owner), 1); delete state.profiles[owner];
    commit(); dialog.close(); location.hash = "pessoas";
  });
}

function renameOwner(from, to) {
  const state = store.state;
  const fix = tx => {
    if (tx.owner === from) tx.owner = to;
    else if (tx.shares?.length) tx.owner = tx.shares.map(s => s.owner === from ? to : s.owner).join(" e ");
    if (tx.payTo === from) tx.payTo = to;
    (tx.shares || []).forEach(s => { if (s.owner === from) s.owner = to; if (s.payTo === from) s.payTo = to; });
  };
  state.transactions.forEach(fix);
  state.invoices.forEach(i => { (i.transactions || []).forEach(fix); if (i.settlementState?.[from]) { i.settlementState[to] = i.settlementState[from]; delete i.settlementState[from]; } });
  state.rules.forEach(r => { r.owners = r.owners.map(o => o === from ? to : o); });
  state.owners[state.owners.indexOf(from)] = to;
  state.profiles[to] = state.profiles[from]; delete state.profiles[from];
}

/* ------------------------------------------------------------ link pessoal */
export function personalLink(owner) {
  const profile = store.state.profiles[owner];
  const make = () => { const bytes = crypto.getRandomValues(new Uint8Array(18)); profile.token = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); commit(); };
  if (!profile.token) make();
  const draw = () => {
    const url = `${location.origin}/?p=${profile.token}`;
    openDialog(`
      <div class="dlg-h"><div class="prow">${avatar(owner, "sm")}<h3>Link pessoal de ${esc(first(owner))}</h3></div><button class="x" data-close aria-label="Fechar">×</button></div>
      <p class="sub">Quem abrir este link vê só as compras e pagamentos de ${esc(owner)}, sem poder editar. Não mostra o restante do cartão.</p>
      <div class="linkbox"><input readonly value="${esc(url)}" id="lkUrl"><button class="btn primary" id="lkCopy">Copiar</button></div>
      <div class="dlg-actions"><button class="btn danger" id="lkNew">Trocar link</button><span class="grow"></span><a class="btn wa" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`Oi, ${first(owner)}! Este é o seu link para acompanhar sua parte do cartão: ${url}`)}">Enviar no WhatsApp</a></div>`);
    $("#lkCopy").onclick = async () => { try { await navigator.clipboard.writeText(url); toast("Link copiado"); } catch { $("#lkUrl").select(); } };
    $("#lkNew").onclick = () => { if (confirm("O link atual deixa de funcionar. Continuar?")) { make(); draw(); } };
  };
  draw();
}

/* ------------------------------------------------------------ configurações */
export function settings() {
  const state = store.state, admin = store.mode === "admin";
  const dialog = openDialog(`
    <div class="dlg-h"><h3>Configurações</h3><button class="x" data-close aria-label="Fechar">×</button></div>
    <div class="form">
      <div class="state-line ${store.statusKind || ""}">${admin ? "Este aparelho pode editar" : "Somente leitura"} · ${esc(store.status)}</div>
      ${admin ? `<label>Dia de vencimento da fatura<input id="sDue" type="number" min="1" max="28" value="${state?.settings?.dueDay || 1}"></label>
        <div class="f2"><button class="btn" id="sExport">Baixar cópia dos dados (JSON)</button><label class="btn file">Restaurar de um JSON<input type="file" id="sImport" accept="application/json"></label></div>
        <button class="btn danger" id="sOut">Desconectar este aparelho</button>`
      : `<label>Chave de edição<input id="sKey" type="password" autocomplete="current-password" value="${esc(getKey())}"></label><button class="btn primary" id="sIn">Conectar</button>`}
    </div>`);
  $("#sIn")?.addEventListener("click", async () => { try { await connect($("#sKey").value.trim()); dialog.close(); toast("Aparelho conectado"); } catch (e) { toast(e.message); } });
  $("#sOut")?.addEventListener("click", () => { if (confirm("Este aparelho deixará de editar o painel.")) { disconnect(); dialog.close(); } });
  $("#sDue")?.addEventListener("change", e => { state.settings = { ...(state.settings || {}), dueDay: Math.min(28, Math.max(1, num(e.target.value))) }; commit(); });
  $("#sExport")?.addEventListener("click", () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: "application/json" }));
    a.download = `painel-familia-${new Date().toISOString().slice(0, 10)}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  $("#sImport")?.addEventListener("change", e => {
    const file = e.target.files[0]; if (!file) return;
    file.text().then(text => {
      const data = JSON.parse(text);
      if (!Array.isArray(data.transactions) || !Array.isArray(data.invoices)) throw new Error();
      if (!confirm("Substituir TODOS os dados do painel por este arquivo?")) return;
      Object.keys(state).forEach(k => { if (k !== "updatedAt") delete state[k]; });
      Object.assign(state, data, { updatedAt: state.updatedAt });
      commit(); dialog.close(); toast("Dados restaurados");
    }).catch(() => toast("Arquivo inválido"));
  });
}

/* ------------------------------------------------------------ imagem 1080×1350 */
export async function shareImage(owner) {
  const m = month(), p = m.totals.people[owner], c = color(owner), canvas = document.createElement("canvas"), ctx = canvas.getContext("2d");
  const kit = canvasKit(ctx), { W, PAD, font, fit, wrap, pill } = kit, H = 540;
  const deadline = new Date(m.due.getTime() - 864e5).toLocaleDateString("pt-BR");
  const next = projection(m.transactions, owner)[0] || 0;
  const ending = p.items.filter(({ tx }) => { const part = installment(tx.installment); return part && part.current === part.total; });

  // 1ª passada: mede cada compra (nome, descrição e linha de detalhes)
  const rows = p.items.map(({ tx, a }) => {
    font(700, 32); const name = fit(tx.merchant, 640);
    font(400, 25, "italic"); const desc = describe(tx) ? wrap(describe(tx), 820, 3) : [];
    return { tx, a, name, desc, h: 128 + desc.length * 34 };
  });
  const [face, brand] = await Promise.all([loadFace(owner), loadBrand()]);
  const TOP = H + 410, listH = rows.reduce((s, r) => s + r.h, 0) + Math.max(0, rows.length - 1) * 14;
  canvas.width = W; canvas.height = TOP + listH + 300;

  // fundo e cabeçalho
  ctx.fillStyle = "#f3f5fa"; ctx.fillRect(0, 0, W, canvas.height);
  drawHeader(ctx, brand, kit, H, `Cartão BV · ${m.invoice.month} ${m.invoice.year}`, c);
  drawFace(ctx, face, owner, PAD + 110, 393, 105);
  const nx = PAD + 265;
  let size = 100; font(800, size); while (size > 56 && ctx.measureText(owner).width > W - nx - PAD) font(800, --size);
  ctx.fillStyle = "#fff"; ctx.fillText(fit(owner, W - nx - PAD), nx, 402);
  font(400, 32); ctx.fillStyle = "#dfe6fb";
  ctx.fillText(owner === CARD_PAYER ? `Paga a fatura até ${m.due.toLocaleDateString("pt-BR")}` : `Pagar para ${CARD_PAYER} até ${deadline}`, nx, 458);
  drawGrain(ctx, brand[2], W, H);

  // cartão do valor
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.roundRect(PAD, H + 60, W - 2 * PAD, 290, 28); ctx.fill();
  ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(PAD, H + 60, 14, 290, [28, 0, 0, 28]); ctx.fill();
  font(700, 28); ctx.fillStyle = "#667085"; ctx.fillText("VALOR A PAGAR", PAD + 44, H + 122);
  font(800, 128); ctx.fillStyle = "#141c2f"; ctx.fillText(brl(p.pay), PAD + 40, H + 250);
  let px = PAD + 44;
  px += pill(`${p.items.length} ${p.items.length === 1 ? "compra" : "compras"}`, px, H + 312, "#eef1f6", "#344054");
  if (ending.length) px += pill(`${ending.length} ${ending.length === 1 ? "termina" : "terminam"} neste mês`, px, H + 312, "#e7f6ee", "#14804a");
  px += pill(`próximo mês: ${brl(next)}`, px, H + 312, "#eaf0ff", "#315ee7");
  if (p.pending > 0.004) pill(`${brl(p.pending)} fica para depois`, px, H + 312, "#fff3df", "#a15c00");

  // compras
  let y = TOP;
  font(700, 26); ctx.fillStyle = "#667085"; ctx.fillText("TODAS AS COMPRAS DESTA FATURA", PAD, y - 18);
  for (const r of rows) {
    const { tx, a } = r, part = installment(tx.installment), shared = Math.abs(a.amount - num(tx.amount)) > 0.005, varied = a.amount - a.dueNow > 0.004;
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.roundRect(PAD, y, W - 2 * PAD, r.h, 20); ctx.fill();
    ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(PAD, y, 10, r.h, [20, 0, 0, 20]); ctx.fill();
    const x = PAD + 40;
    font(700, 32); ctx.fillStyle = "#141c2f"; ctx.fillText(r.name, x, y + 50);
    ctx.textAlign = "right"; font(800, 34); ctx.fillText(brl(a.amount), W - PAD - 30, y + 50); ctx.textAlign = "left";
    let ly = y + 50;
    font(400, 25, "italic"); ctx.fillStyle = "#475467";
    for (const line of r.desc) { ly += 34; ctx.fillText(line, x, ly); }
    ly += 46;
    font(400, 24); ctx.fillStyle = "#667085";
    const meta = `${tx.date}${part ? ` · parcela ${part.current} de ${part.total}${part.total > part.current ? ` · faltam ${part.total - part.current}` : ""}` : " · à vista"}`;
    ctx.fillText(meta, x, ly);
    let tx2 = x + ctx.measureText(meta).width + 18;
    if (part) { ctx.fillStyle = "#e6e9f0"; ctx.beginPath(); ctx.roundRect(tx2, ly - 14, 120, 10, 5); ctx.fill(); ctx.fillStyle = c; ctx.beginPath(); ctx.roundRect(tx2, ly - 14, 120 * part.current / part.total, 10, 5); ctx.fill(); tx2 += 138; }
    if (part && part.current === part.total) tx2 += pill("última parcela", tx2, ly + 4, "#e7f6ee", "#14804a");
    if (shared) tx2 += pill(`sua parte de ${brl(tx.amount)}`, tx2, ly + 4, "#eef1f6", "#344054");
    if (varied) pill(`paga ${brl(a.dueNow)} agora`, tx2, ly + 4, "#fff3df", "#a15c00");
    y += r.h + 14;
  }

  // totais e rodapé
  y += 26;
  ctx.fillStyle = "#13285c"; ctx.beginPath(); ctx.roundRect(PAD, y, W - 2 * PAD, 120, 24); ctx.fill();
  font(600, 28); ctx.fillStyle = "#dfe6fb"; ctx.fillText(p.pending > 0.004 ? `Total ${brl(p.total)} · ${brl(p.pending)} fica para depois` : `Total das ${p.items.length} compras`, PAD + 40, y + 72);
  ctx.textAlign = "right"; font(800, 44); ctx.fillStyle = "#fff"; ctx.fillText(brl(p.pay), W - PAD - 40, y + 76); ctx.textAlign = "left";
  font(400, 22); ctx.fillStyle = "#98a2b3";
  ctx.fillText(`Painel Família · gerado em ${new Date().toLocaleDateString("pt-BR")} · ${location.host}`, PAD, y + 180);
  await showImage(canvas, `demonstrativo-${owner.replace(/\W+/g, "-")}-${m.invoice.month}.png`, `Imagem para ${first(owner)}`, `Demonstrativo de ${owner}`);
}

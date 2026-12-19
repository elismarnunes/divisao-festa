{
/* ---------- utilidades ---------- */
const $ = id => document.getElementById(id);
const K = {atual: 'dg2_atual', hist: 'dg2_historico', tema: 'dg2_tema', antigo: 'historico_festas'};
const APP_URL = 'https://elismarnunes.github.io/divisao_gastos/';
const MAX_DIAS = 60, MAX_PESSOAS = 999;
const brl = new Intl.NumberFormat('pt-BR', {style: 'currency', currency: 'BRL'});
const fmt = c => brl.format(c / 100);
const num = c => (c / 100).toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const pl = (n, s, p) => n + ' ' + (n === 1 ? s : p);
const int = (v, min, max, d) => { v = Math.round(Number(v)); return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d; };
const load = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
const arr = k => { const v = load(k, []); return Array.isArray(v) ? v : []; };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const nomeG = (g, i) => g.nome.trim() || 'Grupo ' + (i + 1);
const nomeF = f => f.nome.trim() || 'Festa sem nome';

/* ---------- modelo ---------- */
const MEIA = 0.5; // meia paga metade
const MAX_CENTS = 99999999999;
const novoGrupo = dias => ({id: uid(), nome: '', inteiras: 1, meias: 0, dias: dias || 1, fixo: 0, gasto: 0, pago: false});
const novaFesta = () => ({id: uid(), nome: '', total: 0, dias: 1, grupos: [novoGrupo(1)]});

function norm(f) {
  f = f && typeof f === 'object' ? f : {};
  const dias = int(f.dias, 1, MAX_DIAS, 1);
  return {
    id: typeof f.id === 'string' ? f.id : uid(),
    nome: String(f.nome || '').slice(0, 60),
    total: int(f.total, 0, MAX_CENTS, 0),
    dias,
    grupos: (Array.isArray(f.grupos) ? f.grupos : []).map(g => ({
      id: typeof g?.id === 'string' ? g.id : uid(),
      nome: String(g?.nome || '').slice(0, 40),
      inteiras: int(g?.inteiras, 0, MAX_PESSOAS, 0),
      meias: int(g?.meias, 0, MAX_PESSOAS, 0),
      dias: int(g?.dias, 1, dias, dias),
      fixo: int(g?.fixo, 0, MAX_CENTS, 0),
      gasto: int(g?.gasto, 0, MAX_CENTS, 0),
      pago: !!g?.pago
    })),
    salvo: typeof f.salvo === 'number' ? f.salvo : 0
  };
}

/* Regra de cálculo (a mesma do app original, com valor fixo e abatimento):
   1. Grupos com valor fixo pagam exatamente esse valor e ficam fora da divisão.
   2. O restante (total − valores fixos) é dividido em cotas: cada inteira vale 1 cota
      por dia, cada meia vale ½ cota por dia. Cada pessoa paga cota × dias (× ½ se meia),
      com os centavos SEMPRE arredondados para cima.
   3. Do que o grupo deve, desconta-se o que ele já gastou para a festa.
      Saldo positivo = falta pagar; saldo negativo = tem a receber. */
const up = x => Math.ceil(x - 1e-6); // arredonda centavos para cima (tolerância a erro de ponto flutuante)

function calc(f) {
  let U = 0, pessoas = 0, fixos = 0, gastos = 0;
  f.grupos.forEach(g => {
    pessoas += g.inteiras + g.meias;
    gastos += g.gasto;
    if (g.fixo > 0) fixos += g.fixo;
    else U += (g.inteiras + g.meias * MEIA) * g.dias;
  });
  const base = {pessoas, U, fixos, gastos};
  if (!f.total) return {...base, ok: false, msg: 'Informe o valor total da festa para ver a divisão.'};
  if (!pessoas && !fixos) return {...base, ok: false, msg: 'Adicione pelo menos uma pessoa.'};
  if (fixos > f.total) return {...base, ok: false, msg: `Os valores fixos somam ${fmt(fixos)}, mais que o total da festa (${fmt(f.total)}).`};
  const resto = f.total - fixos;
  if (resto > 0 && U <= 0) return {...base, ok: false, msg: `Faltam ${fmt(resto)} para dividir, mas não há ninguém fora do valor fixo. Adicione pessoas ou ajuste os valores fixos.`};
  const vu = U > 0 ? resto / U : 0; // valor da cota (inteira, 1 dia), em centavos
  let arrec = 0, receber = 0, recebido = 0, devolver = 0, devolvido = 0, acertados = 0, n = 0;
  const linhas = f.grupos.map((g, i) => {
    const p = g.inteiras + g.meias, fixo = g.fixo > 0;
    const pi = fixo ? 0 : up(vu * g.dias), pm = fixo ? 0 : up(vu * g.dias * MEIA);
    const parte = fixo ? g.fixo : g.inteiras * pi + g.meias * pm;
    const saldo = parte - g.gasto;
    const ativo = p > 0 || fixo || g.gasto > 0;
    if (ativo) {
      n++;
      arrec += parte;
      if (saldo > 0) { receber += saldo; if (g.pago) recebido += saldo; }
      if (saldo < 0) { devolver -= saldo; if (g.pago) devolvido -= saldo; }
      if (saldo === 0 || g.pago) acertados++;
    }
    return {g, i, p, fixo, pi, pm, parte, saldo, ativo};
  });
  return {...base, ok: true, temCotas: U > 0, dia: up(vu), diaMeia: up(vu * MEIA), linhas, arrec,
    receber, recebido, devolver, devolvido, acertados, n, dif: arrec - f.total};
}

/* ---------- estado ---------- */
let S;
const hot = window.claude?.hot;
hot?.snapshot?.(() => S);

function commit() {
  store(K.atual, S);
  renderRes();
}

/* ---------- render: cabeçalho da festa ---------- */
function renderFesta() {
  $('fNome').value = S.nome;
  $('fTotal').value = S.total ? num(S.total) : '';
  $('fDias').value = S.dias;
  document.querySelectorAll('#festa [data-step]').forEach(b => {
    b.disabled = b.dataset.step < 0 ? S.dias <= 1 : S.dias >= MAX_DIAS;
  });
}

/* ---------- render: grupos ---------- */
const stepper = (f, v, lbl, min, max, gid) => `<div><span class="lb" id="l-${f}-${gid}">${lbl}</span><div class="sc" role="group" aria-labelledby="l-${f}-${gid}"><button type="button" class="sb" data-step="-1" data-f="${f}" aria-label="Menos (${lbl})"${v <= min ? ' disabled' : ''}>−</button><input data-f="${f}" inputmode="numeric" value="${v}" aria-labelledby="l-${f}-${gid}"><button type="button" class="sb" data-step="1" data-f="${f}" aria-label="Mais (${lbl})"${v >= max ? ' disabled' : ''}>+</button></div></div>`;

function renderGrupos() {
  const box = $('grupos');
  if (!S.grupos.length) {
    box.innerHTML = '<div class="card empty">Nenhum grupo ainda. Toque em “Adicionar grupo”.</div>';
    return;
  }
  box.innerHTML = S.grupos.map((g, i) => `
  <div class="card g${g.fixo ? ' fx' : ''}" data-id="${esc(g.id)}">
    <div class="gh">
      <input data-f="nome" value="${esc(g.nome)}" placeholder="Grupo ${i + 1} (ex.: Família Silva)" maxlength="40" aria-label="Nome do grupo ${i + 1}" autocomplete="off">
      <button type="button" class="icon" data-del title="Remover grupo" aria-label="Remover ${esc(nomeG(g, i))}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button>
    </div>
    <div class="gf">
      ${stepper('inteiras', g.inteiras, 'Inteira', 0, MAX_PESSOAS, g.id)}
      ${stepper('meias', g.meias, 'Meia', 0, MAX_PESSOAS, g.id)}
      ${S.dias > 1 ? stepper('dias', g.dias, 'Dias', 1, S.dias, g.id) : ''}
    </div>
    <details class="mais"${g.fixo || g.gasto ? ' open' : ''}>
      <summary>Valor fixo ou gasto adiantado</summary>
      <div class="gf">
        <div>
          <label for="fx-${esc(g.id)}">Valor fixo do grupo</label>
          <div class="money sm"><span>R$</span><input id="fx-${esc(g.id)}" data-f="fixo" data-money inputmode="numeric" placeholder="Não usar" value="${g.fixo ? num(g.fixo) : ''}" autocomplete="off"></div>
          <p class="hint">Paga só esse valor e fica fora da divisão.</p>
        </div>
        <div>
          <label for="gs-${esc(g.id)}">Já gastou para a festa</label>
          <div class="money sm"><span>R$</span><input id="gs-${esc(g.id)}" data-f="gasto" data-money inputmode="numeric" placeholder="0,00" value="${g.gasto ? num(g.gasto) : ''}" autocomplete="off"></div>
          <p class="hint">Ex.: comprou a bebida. É descontado do que o grupo paga.</p>
        </div>
      </div>
    </details>
    <div class="gsum" data-sum></div>
  </div>`).join('');
}

const saldoTxt = s => s > 0 ? `Paga ${fmt(s)}` : s < 0 ? `Recebe ${fmt(-s)}` : 'Nada a pagar';

/* ---------- render: resultado ---------- */
function renderRes() {
  const r = calc(S);
  const pes = r.pessoas;
  $('nPessoas').textContent = pes ? pl(pes, 'pessoa', 'pessoas') : '';

  // resumo dentro de cada card de grupo
  document.querySelectorAll('#grupos [data-id]').forEach(el => {
    const l = r.ok && r.linhas.find(x => x.g.id === el.dataset.id);
    const sum = el.querySelector('[data-sum]');
    el.classList.toggle('fx', !!S.grupos.find(x => x.id === el.dataset.id)?.fixo);
    if (!sum) return;
    if (!l) { sum.innerHTML = ''; return; }
    if (!l.ativo) { sum.innerHTML = '<span>Nenhuma pessoa neste grupo</span>'; return; }
    const info = l.fixo ? 'Valor fixo' : pl(l.p, 'pessoa', 'pessoas') + (S.dias > 1 ? ' · ' + pl(l.g.dias, 'dia', 'dias') : '');
    sum.innerHTML = `<span>${info}${l.g.gasto ? ' · parte ' + fmt(l.parte) : ''}</span><span>${l.g.gasto ? `<b>${saldoTxt(l.saldo)}</b>` : `Total do grupo: <b>${fmt(l.parte)}</b>`}</span>`;
  });

  const box = $('res');
  const hasMeia = S.grupos.some(g => g.meias > 0 && !g.fixo);
  const porDia = S.dias > 1 ? ' por dia' : '';

  if (!r.ok) {
    box.innerHTML = `<div class="hero off"><div class="k">Resultado</div><div class="v">${esc(r.msg)}</div></div>`;
  } else {
    const ls = r.linhas.filter(l => l.ativo);
    const falta = r.receber - r.recebido;
    const avisos = [];
    if (r.dif > 0) avisos.push(`Os centavos foram arredondados para cima, por isso a soma das partes dá ${fmt(r.dif)} a mais que o total.`);
    if (r.gastos > 0) avisos.push(`Os gastos adiantados (${fmt(r.gastos)}) já devem estar incluídos no valor total da festa.`);
    if (r.gastos > S.total) avisos.push(`<b class="warn">Atenção: os gastos adiantados passam do valor total. Confira se o total inclui tudo o que foi gasto.</b>`);
    box.innerHTML = `
    <div class="hero">
      ${r.temCotas ? `<div class="k">Cada pessoa paga${porDia}</div>
      <div class="v">${fmt(r.dia)}</div>
      <div class="s">${hasMeia ? `Meia: <b>${fmt(r.diaMeia)}</b> · ` : ''}${pl(pes, 'pessoa', 'pessoas')} · total <b>${fmt(S.total)}</b>${r.fixos ? ` · fixos <b>${fmt(r.fixos)}</b>` : ''}</div>`
      : `<div class="k">Divisão</div><div class="v">${fmt(S.total)}</div><div class="s">Coberto só pelos valores fixos · ${pl(pes, 'pessoa', 'pessoas')}</div>`}
    </div>
    <h2>Quanto cada grupo paga <small>${r.acertados}/${r.n} acertados</small></h2>
    <div class="card list">
      ${ls.map(l => {
        const g = l.g, partes = [];
        if (l.fixo) partes.push(`Valor fixo${l.p ? ' · ' + pl(l.p, 'pessoa', 'pessoas') : ''}`);
        else {
          if (g.inteiras) partes.push(`${pl(g.inteiras, 'inteira', 'inteiras')} × <b>${fmt(l.pi)}</b>`);
          if (g.meias) partes.push(`${pl(g.meias, 'meia', 'meias')} × <b>${fmt(l.pm)}</b>`);
          if (S.dias > 1) partes.push(pl(g.dias, 'dia', 'dias'));
        }
        const abat = g.gasto ? `<div class="d">Parte ${fmt(l.parte)} − já gastou ${fmt(g.gasto)}</div>` : '';
        const valor = l.saldo >= 0 ? fmt(l.saldo) : 'recebe ' + fmt(-l.saldo);
        const cls = l.saldo === 0 || g.pago ? ' pg' : l.saldo < 0 ? ' rc' : '';
        const chk = l.saldo === 0 ? '<span class="chk">Nada a pagar</span>'
          : `<label class="chk"><input type="checkbox" data-pago="${esc(g.id)}"${g.pago ? ' checked' : ''}>${l.saldo > 0 ? (g.pago ? 'Pago' : 'Marcar como pago') : (g.pago ? 'Reembolsado' : 'Marcar como reembolsado')}</label>`;
        return `<div class="r${cls}">
          <div class="n">${esc(nomeG(g, l.i))}</div>
          <div class="t">${valor}</div>
          <div class="d">${partes.join(' · ')}</div>
          ${abat}
          ${chk}
        </div>`;
      }).join('')}
    </div>
    <div class="tot">
      <div><span>A receber</span><b>${fmt(r.receber)}</b></div>
      <div class="okc"><span>Recebido</span><b>${fmt(r.recebido)}</b></div>
      <div class="pend"><span>Falta</span><b>${fmt(falta)}</b></div>
    </div>
    <div class="bar" role="progressbar" aria-label="Recebido" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${r.receber ? Math.round(r.recebido / r.receber * 100) : 0}"><i style="width:${r.receber ? r.recebido / r.receber * 100 : 0}%"></i></div>
    ${r.devolver ? `<p class="hint">A devolver para quem gastou a mais: <b>${fmt(r.devolver)}</b>${r.devolvido ? ` (${fmt(r.devolvido)} já reembolsado)` : ''}.</p>` : ''}
    ${avisos.map(a => `<p class="hint">${a}</p>`).join('')}`;
  }

  // barra fixa
  const st = $('sticky');
  const mostra = r.ok && r.temCotas;
  if (mostra) {
    $('stickyTxt').innerHTML = `<b>${fmt(r.dia)}</b> por pessoa${porDia}<span>${hasMeia ? 'meia ' + fmt(r.diaMeia) + ' · ' : ''}${pl(pes, 'pessoa', 'pessoas')}</span>`;
  }
  st.dataset.ok = mostra ? '1' : '';
  updSticky();

  // WhatsApp + botão salvar
  $('bWA').href = 'https://wa.me/?text=' + encodeURIComponent(resumo(r));
  const h = arr(K.hist).find(x => x.id === S.id);
  $('tSave').textContent = h ? (sig(h) === sig(S) ? 'Salvo no histórico ✓' : 'Atualizar no histórico') : 'Salvar no histórico';
}

function updSticky() {
  const st = $('sticky'), res = $('res');
  const visivel = !$('vMain').hidden && st.dataset.ok && res.getBoundingClientRect().top > innerHeight - 40;
  st.classList.toggle('out', !visivel);
  st.setAttribute('aria-hidden', String(!visivel));
}
addEventListener('scroll', updSticky, {passive: true});
addEventListener('resize', updSticky);

/* ---------- resumo em texto ---------- */
function resumo(r = calc(S)) {
  const L = [`*${nomeF(S)}*`, `Total: ${fmt(S.total)}${S.dias > 1 ? ' · ' + pl(S.dias, 'dia', 'dias') : ''}`];
  if (r.ok) {
    const hasMeia = S.grupos.some(g => g.meias > 0 && !g.fixo);
    if (r.temCotas) L.push(`Por pessoa${S.dias > 1 ? ' por dia' : ''}: ${fmt(r.dia)}${hasMeia ? ` (meia: ${fmt(r.diaMeia)})` : ''}`);
    L.push('');
    r.linhas.filter(l => l.ativo).forEach(l => {
      const g = l.g, partes = [];
      if (l.fixo) partes.push('valor fixo');
      else {
        if (g.inteiras) partes.push(pl(g.inteiras, 'inteira', 'inteiras'));
        if (g.meias) partes.push(pl(g.meias, 'meia', 'meias'));
        if (S.dias > 1) partes.push(pl(g.dias, 'dia', 'dias'));
      }
      const ok = l.saldo === 0 || g.pago;
      const val = l.saldo >= 0 ? fmt(l.saldo) : `recebe ${fmt(-l.saldo)}`;
      L.push(`${ok ? '✅' : '▫️'} ${nomeG(g, l.i)} (${partes.join(', ')}): *${val}*`);
      const cada = [];
      if (!l.fixo && l.p > 1) {
        if (g.inteiras) cada.push(`${fmt(l.pi)} por inteira`);
        if (g.meias) cada.push(`${fmt(l.pm)} por meia`);
      }
      if (g.gasto) cada.push(`parte ${fmt(l.parte)} − já gastou ${fmt(g.gasto)}`);
      if (cada.length) L.push(`    ${cada.join(' · ')}`);
    });
    L.push('', `Recebido: ${fmt(r.recebido)} · Falta: ${fmt(r.receber - r.recebido)}`);
    if (r.devolver) L.push(`A devolver: ${fmt(r.devolver - r.devolvido)}`);
  }
  L.push('', `Calculado no app Divisão de Gastos: ${APP_URL}`);
  return L.join('\n');
}

/* ---------- histórico ---------- */
const sig = f => JSON.stringify({...f, salvo: 0});
const temConteudo = f => f.nome.trim() || f.total > 0;
function naoSalvo() {
  if (!temConteudo(S)) return false;
  const h = arr(K.hist).find(x => x.id === S.id);
  return !h || sig(h) !== sig(S);
}

function salvar() {
  if (!temConteudo(S)) { toast('Dê um nome ou informe o valor antes de salvar.'); $('fNome').focus(); return; }
  S.salvo = Date.now();
  const hist = arr(K.hist).filter(x => x.id !== S.id);
  hist.unshift(JSON.parse(JSON.stringify(S)));
  store(K.hist, hist);
  commit();
  toast('Festa salva no histórico.');
}

function renderHist() {
  const hist = arr(K.hist).map(norm).sort((a, b) => b.salvo - a.salvo);
  $('lista').innerHTML = hist.length ? hist.map(f => {
    const r = calc(f);
    const data = f.salvo ? new Date(f.salvo).toLocaleString('pt-BR', {dateStyle: 'short', timeStyle: 'short'}) : '';
    return `<div class="card h${f.id === S.id ? ' cur' : ''}">
      <div class="n">${esc(nomeF(f))}</div>
      <div class="m">${esc(data)} · ${fmt(f.total)} · ${pl(r.pessoas, 'pessoa', 'pessoas')}${r.ok && r.n ? ` · ${r.acertados}/${r.n} acertados` : ''}${f.id === S.id ? ' · aberta agora' : ''}</div>
      <div class="b"><button type="button" data-abrir="${esc(f.id)}">Abrir</button><button type="button" class="ghost" data-dup="${esc(f.id)}">Duplicar</button><button type="button" class="del" data-excluir="${esc(f.id)}">Excluir</button></div>
    </div>`;
  }).join('') : '<div class="card empty">Nenhuma festa salva ainda.<br>Use “Salvar no histórico” na tela principal.</div>';

  const ant = arr(K.antigo);
  $('antigos').innerHTML = ant.length ? `<h2>Da versão anterior do app</h2>` + ant.map((h, i) => `
    <div class="card h">
      <div class="n">${esc(h?.festa?.nome)}</div>
      <div class="m">${esc(h?.data)}${Number.isFinite(+h?.festa?.valor) ? ' · ' + fmt(Math.round(h.festa.valor * 100)) : ''}</div>
      <pre>${esc(h?.res)}</pre>
      <div class="b"><button type="button" class="del" data-antigo="${i}">Excluir</button></div>
    </div>`).join('') : '';
}

async function abrir(id, duplicar) {
  const f = arr(K.hist).find(x => x.id === id);
  if (!f) return;
  if (!duplicar && f.id === S.id && !naoSalvo()) { irPara(''); return; }
  if (naoSalvo() && !(await confirmar('A festa aberta agora tem alterações não salvas. Deseja descartá-las?', 'Descartar'))) return;
  S = norm(f);
  if (duplicar) {
    S.id = uid(); S.salvo = 0; S.nome = (S.nome + ' (cópia)').slice(0, 60);
    S.grupos.forEach(g => { g.id = uid(); g.pago = false; });
  }
  store(K.atual, S);
  renderTudo();
  irPara('');
  toast(duplicar ? 'Cópia criada. Edite e salve.' : 'Festa aberta.');
}

/* ---------- QR ---------- */
function renderQR() {
  $('qrUrl').textContent = APP_URL;
  if ($('qr').firstChild) return;
  try {
    const q = qrcode(0, 'M');
    q.addData(APP_URL); q.make();
    const n = q.getModuleCount(), m = 2;
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
    $('qr').innerHTML = `<svg viewBox="0 0 ${n + 2 * m} ${n + 2 * m}" shape-rendering="crispEdges" role="img" aria-label="QR Code com o link do app"><path d="${d}" fill="#000"/></svg>`;
  } catch (e) {
    $('qr').textContent = 'Não foi possível gerar o QR Code.';
  }
}

/* ---------- navegação ---------- */
let navInterna = false;
function irPara(v) {
  if (v) { navInterna = true; location.hash = v; }
  else if (location.hash) { if (navInterna) history.back(); else location.hash = ''; }
  else rota();
}
function rota() {
  const h = location.hash.slice(1);
  $('vMain').hidden = h === 'historico' || h === 'qrcode';
  $('vHist').hidden = h !== 'historico';
  $('vQR').hidden = h !== 'qrcode';
  if (h === 'historico') renderHist();
  if (h === 'qrcode') renderQR();
  if (!h) navInterna = false;
  scrollTo(0, 0);
  updSticky();
}
addEventListener('hashchange', rota);

/* ---------- toast / diálogo ---------- */
let tt;
function toast(msg, acao, fn) {
  const t = $('toast');
  t.innerHTML = `<span>${esc(msg)}</span>${acao ? `<button type="button">${esc(acao)}</button>` : ''}`;
  t.hidden = false;
  if (acao) t.querySelector('button').onclick = () => { t.hidden = true; fn(); };
  clearTimeout(tt);
  tt = setTimeout(() => { t.hidden = true; }, acao ? 6000 : 2600);
}
function confirmar(msg, ok = 'Confirmar') {
  return new Promise(res => {
    const ov = $('ov'), prev = document.activeElement;
    $('dlgMsg').textContent = msg;
    $('dlgOk').textContent = ok;
    ov.hidden = false;
    $('dlgOk').focus();
    const fim = v => { ov.hidden = true; document.removeEventListener('keydown', esc_); prev?.focus?.(); res(v); };
    const esc_ = e => { if (e.key === 'Escape') fim(false); };
    document.addEventListener('keydown', esc_);
    $('dlgOk').onclick = () => fim(true);
    $('dlgNo').onclick = () => fim(false);
    ov.onclick = e => { if (e.target === ov) fim(false); };
  });
}
async function copiar(txt, msg) {
  try { await navigator.clipboard.writeText(txt); toast(msg); }
  catch (e) {
    const ta = document.createElement('textarea');
    ta.value = txt; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (e2) {}
    ta.remove();
    toast(ok ? msg : 'Não foi possível copiar neste navegador.');
  }
}

/* ---------- edição ---------- */
function limites(f) {
  return f === 'dias' ? [1, S.dias] : [0, MAX_PESSOAS];
}
function setGrupo(el, f, valor) {
  const g = S.grupos.find(x => x.id === el.dataset.id);
  if (!g) return;
  const [min, max] = limites(f);
  g[f] = int(valor, min, max, g[f]);
  const card = el;
  card.querySelectorAll(`[data-step][data-f="${f}"]`).forEach(b => { b.disabled = b.dataset.step < 0 ? g[f] <= min : g[f] >= max; });
  return g;
}
function setDiasFesta(v) {
  const old = S.dias;
  S.dias = int(v, 1, MAX_DIAS, old);
  // quem ficava a festa toda acompanha a nova duração; ninguém passa do máximo
  S.grupos.forEach(g => { if (g.dias === old || g.dias > S.dias) g.dias = S.dias; });
  renderFesta();
  if (old !== S.dias) renderGrupos();
  commit();
}

document.addEventListener('click', async e => {
  const t = e.target.closest('button, a');
  if (!t) return;

  if (t.dataset.step) {
    const card = t.closest('[data-id]');
    const f = t.dataset.f, d = +t.dataset.step;
    if (card.dataset.id === 'festa') { setDiasFesta(S.dias + d); return; }
    const g = S.grupos.find(x => x.id === card.dataset.id);
    if (!g) return;
    setGrupo(card, f, g[f] + d);
    t.parentElement.querySelector('input').value = g[f];
    commit();
    return;
  }
  if (t.hasAttribute('data-del')) {
    const card = t.closest('[data-id]');
    const i = S.grupos.findIndex(x => x.id === card.dataset.id);
    if (i < 0) return;
    const [g] = S.grupos.splice(i, 1);
    renderGrupos(); commit();
    toast(`${nomeG(g, i)} removido.`, 'Desfazer', () => { S.grupos.splice(i, 0, g); renderGrupos(); commit(); });
    return;
  }
  if (t.dataset.abrir) { abrir(t.dataset.abrir, false); return; }
  if (t.dataset.dup) { abrir(t.dataset.dup, true); return; }
  if (t.dataset.excluir) {
    const hist = arr(K.hist);
    const i = hist.findIndex(x => x.id === t.dataset.excluir);
    if (i < 0) return;
    const [f] = hist.splice(i, 1);
    store(K.hist, hist); renderHist(); renderRes();
    toast(`“${nomeF(norm(f))}” excluída.`, 'Desfazer', () => { const h = arr(K.hist); h.splice(i, 0, f); store(K.hist, h); renderHist(); renderRes(); });
    return;
  }
  if (t.dataset.antigo !== undefined) {
    if (!(await confirmar('Excluir este cálculo antigo? Não dá para desfazer.', 'Excluir'))) return;
    const ant = arr(K.antigo);
    ant.splice(+t.dataset.antigo, 1);
    store(K.antigo, ant); renderHist();
    return;
  }
  if (t.hasAttribute('data-back')) { irPara(''); return; }
});

$('bAdd').onclick = () => {
  const g = novoGrupo(S.dias);
  S.grupos.push(g);
  renderGrupos(); commit();
  const inp = document.querySelector(`[data-id="${g.id}"] [data-f="nome"]`);
  inp?.focus({preventScroll: true});
  inp?.closest('.g')?.scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center'});
};
$('bHist').onclick = () => irPara('historico');
$('bQR').onclick = () => irPara('qrcode');
$('bVer').onclick = () => $('res').scrollIntoView({behavior: 'smooth', block: 'start'});
$('bSave').onclick = salvar;
$('bCopy').onclick = () => copiar(resumo(), 'Resumo copiado. É só colar no grupo.');
$('bCopyUrl').onclick = () => copiar(APP_URL, 'Link copiado.');
$('bWA').addEventListener('click', e => { if (!calc(S).ok) { e.preventDefault(); toast('Preencha o valor e as pessoas primeiro.'); } });
$('bNova').onclick = async () => {
  if (naoSalvo() && !(await confirmar('Começar uma nova festa? A atual tem alterações que não foram salvas no histórico.', 'Nova festa'))) return;
  S = novaFesta();
  store(K.atual, S);
  renderTudo();
  scrollTo(0, 0);
  $('fNome').focus();
};

$('fNome').addEventListener('input', e => { S.nome = e.target.value.slice(0, 60); commit(); });
$('fTotal').addEventListener('input', e => {
  // máscara de dinheiro: os dígitos entram pela direita (centavos)
  const dig = e.target.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 11);
  S.total = dig ? parseInt(dig, 10) : 0;
  e.target.value = S.total ? num(S.total) : '';
  commit();
});
$('fDias').addEventListener('change', e => { const v = e.target.value.replace(/\D/g, ''); if (v !== '') setDiasFesta(v); else e.target.value = S.dias; });
$('fDias').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });
$('fDias').addEventListener('blur', e => { e.target.value = S.dias; });

const grupos = $('grupos');
grupos.addEventListener('input', e => {
  const el = e.target, card = el.closest('[data-id]');
  if (!card || !el.dataset.f) return;
  const g = S.grupos.find(x => x.id === card.dataset.id);
  if (!g) return;
  if (el.dataset.f === 'nome') g.nome = el.value.slice(0, 40);
  else if (el.hasAttribute('data-money')) {
    const dig = el.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 11);
    g[el.dataset.f] = dig ? parseInt(dig, 10) : 0;
    el.value = g[el.dataset.f] ? num(g[el.dataset.f]) : '';
  }
  else { const v = el.value.replace(/\D/g, ''); if (v !== '') setGrupo(card, el.dataset.f, v); }
  commit();
});
grupos.addEventListener('focusout', e => {
  const el = e.target, card = el.closest('[data-id]');
  if (!card || !el.dataset.f || el.dataset.f === 'nome' || el.hasAttribute('data-money')) return;
  const g = S.grupos.find(x => x.id === card.dataset.id);
  if (g) el.value = g[el.dataset.f];
});
grupos.addEventListener('focusin', e => { if (e.target.inputMode === 'numeric') e.target.select(); });
$('fDias').addEventListener('focus', e => e.target.select());

$('res').addEventListener('change', e => {
  const id = e.target.dataset.pago;
  if (!id) return;
  const g = S.grupos.find(x => x.id === id);
  if (g) { g.pago = e.target.checked; commit(); }
});

/* ---------- tema ---------- */
function aplicaTema(t) {
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
}
$('bTema').onclick = () => {
  const atual = document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const novo = atual === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = novo;
  store(K.tema, novo);
};

/* ---------- início ---------- */
function renderTudo() { renderFesta(); renderGrupos(); renderRes(); }
function start(d) {
  aplicaTema(load(K.tema, null));
  S = norm(d && Array.isArray(d.grupos) ? d : (load(K.atual, null) || novaFesta()));
  $('ano').textContent = new Date().getFullYear();
  renderTudo();
  rota();
}
hot?.ready ? hot.ready(start) : start(hot?.data ?? null);

/* modo offline / instalável */
try {
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
} catch (e) {}
}

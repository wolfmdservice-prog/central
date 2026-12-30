// Entrada e dados da Central. Aqui não há dado nenhum: tudo vem do banco, depois da senha.
'use strict';
(() => {
const $ = i => document.getElementById(i), C = window.CENTRAL || {};
const COLS = ['projetos', 'ligacoes', 'historico', 'objetivos', 'recados', 'config', 'pedidos'];
const diz = t => { $('diz').textContent = t; };
if (!C.url || !C.chave) { diz('A Central nova ainda está sendo montada.'); return; }
const sb = supabase.createClient(C.url, C.chave, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'central-entrada' } });

// dados: guarda por coleção e avisa a página só quando algo mudou de verdade
const tem = Object.fromEntries(COLS.map(c => [c, new Map()])), quem = Object.fromEntries(COLS.map(c => [c, []]));
let pronto = false, ligado = false, lendo = null, corta = () => {}, mal = false, novas = new Set(), junta = 0;
const tocado = new Map(); // o que chegou ao vivo, com a hora: uma leitura mais velha não desfaz
const foto = c => ({ docs: [...tem[c]].map(([id, x]) => ({ id, data: () => ({ ...structuredClone(x.dados), ...(c === 'projetos' || c === 'pedidos' ? { _mudou: x.mudou } : {}) }) })), metadata: { fromCache: false } });
// aviso no alto da página, escrito no banco em config/geral.aviso; vazio, some
const faixa = () => { const g = tem.config.get('geral'), t = g && g.dados.aviso || ''; $('faixa').textContent = t; $('faixa').hidden = !t; };
const avisa = c => { if (!pronto) return; c === 'config' && faixa(); quem[c].forEach(([ok]) => ok(foto(c))); };
function poe(l) {
  const m = tem[l.colecao], a = m && m.get(l.id);
  if (!m || a && a.versao > l.versao) return;
  if (a && a.versao === l.versao && a.mudou === l.mudou) return;
  m.set(l.id, { dados: l.dados, versao: l.versao, mudou: l.mudou }); return l.colecao;
}
// várias mudanças juntas desenham a tela uma vez só
const logo = c => { novas.add(c); junta = junta || setTimeout(() => { junta = 0; const v = [...novas]; novas.clear(); v.forEach(avisa); sinal(); }, 80); };
// uma leitura por vez. Presa por mais de 20 s, ou cortada na volta do segundo plano, larga e deixa a próxima começar
function le() {
  if (lendo) return lendo;
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 20000); corta = () => ctl.abort();
  const fim = new Promise((_, n) => ctl.signal.addEventListener('abort', () => n(Error('cortada')), { once: true }));
  const p = lendo = Promise.race([busca(ctl.signal), fim]).finally(() => { clearTimeout(t); if (lendo === p) lendo = null; });
  return p;
}
async function busca(signal) {
  const ini = performance.now(), tudo = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await sb.from('docs').select('colecao,id,dados,versao,mudou').order('colecao').order('id').range(de, de + 999).abortSignal(signal);
    if (signal.aborted) throw Error('cortada');
    if (error) throw error;
    tudo.push(...data); if (data.length < 1000) break;
  }
  if (!tudo.length && pronto) throw Error('leitura vazia'); // nunca apaga a tela por engano
  const mexeu = new Set(), vivos = new Set(tudo.map(l => l.colecao + '/' + l.id)), fresco = k => tocado.get(k) >= ini;
  for (const c of COLS) for (const id of tem[c].keys()) if (!vivos.has(c + '/' + id) && !fresco(c + '/' + id)) { tem[c].delete(id); mexeu.add(c); }
  for (const l of tudo) { const c = !fresco(l.colecao + '/' + l.id) && poe(l); c && mexeu.add(c); }
  for (const [k, q] of tocado) if (q < ini) tocado.delete(k);
  const era = pronto; pronto = true; (era ? [...mexeu] : COLS).forEach(avisa); return tudo.length;
}
const falhou = () => { if (!pronto) COLS.forEach(c => quem[c].forEach(([, n]) => n && n())); };
// se a leitura falhar, tenta de novo logo: 1, 2, 4, 8 e depois a cada 15 s
let outra = 0, vezes = 0;
const reler = () => { clearTimeout(outra); return le().then(() => { mal = false; vezes = 0; sinal(); }, () => {
  mal = true; falhou(); sinal(); clearTimeout(outra); if (!document.hidden) outra = setTimeout(reler, [1, 2, 4, 8][vezes++] * 1000 || 15000);
}); };

// ao vivo: o banco avisa cada mudança. A ligação é refeita do zero sempre que há dúvida se ainda está viva
let rt = null, refaz = 0, quedas = 0;
async function ouve() {
  clearTimeout(refaz); const velho = rt, meu = rt = new supabase.RealtimeClient(C.url.replace(/^http/, 'ws') + '/realtime/v1', { params: { apikey: C.chave }, accessToken: async () => { const { data } = await sb.auth.getSession(); return data.session ? data.session.access_token : C.chave; } });
  ligado = false; sinal(); if (velho) velho.disconnect().catch(() => {});
  const caiu = () => { if (rt !== meu) return; ligado = false; sinal(); clearTimeout(refaz); refaz = setTimeout(() => { if (rt === meu && !document.hidden) ouve(); }, [2, 5, 10][quedas++] * 1000 || 30000); };
  // 25 s sem o banco confirmar: refaz
  clearTimeout(refaz); refaz = setTimeout(caiu, 25000);
  const certo = () => { if (rt !== meu) return; clearTimeout(refaz); ligado = true; quedas = 0; sinal(); denovo(); };
  await meu.setAuth().catch(() => {}); if (rt !== meu) return;
  meu.channel('central').on('postgres_changes', { event: '*', schema: 'public', table: 'docs' }, x => {
    if (rt !== meu) return;
    const l = x.eventType === 'DELETE' ? x.old : x.new;
    // linha grande pode chegar sem o conteúdo: aí lê de novo
    if (!l || !l.id || x.eventType !== 'DELETE' && !l.dados) return denovo();
    tocado.set(l.colecao + '/' + l.id, performance.now());
    if (x.eventType === 'DELETE') { if (tem[l.colecao] && tem[l.colecao].delete(l.id)) logo(l.colecao); return; }
    const c = poe(l); c && logo(c);
  }).on('system', {}, x => {
    // só daqui em diante o banco avisa mesmo; o que mudou antes, a leitura traz
    if (rt !== meu || x.extension !== 'postgres_changes') return;
    x.status === 'ok' ? certo() : caiu();
  }).subscribe(s => { if (s !== 'SUBSCRIBED') return caiu(); clearTimeout(refaz); refaz = setTimeout(certo, 8000); }); // sem recusa em 8 s, vale
}
const denovo = () => { corta(); lendo = null; return reler(); };
// de volta à tela: larga o que ficou preso e lê na hora; parado mais de 15 s, a ligação é refeita
let saiu = 0, volta = 0;
function voltou(e) {
  if (document.hidden) { if (e.type === 'visibilitychange') saiu = Date.now(); return; }
  if (Date.now() - volta < 300) return; volta = Date.now();
  vezes = 0; denovo(); if (!ligado || e.type === 'online' || e.persisted || saiu && Date.now() - saiu > 15000) { quedas = 0; ouve(); } saiu = 0;
}
function vigia() {
  ouve();
  document.addEventListener('visibilitychange', voltou); document.addEventListener('resume', voltou); addEventListener('online', voltou);
  addEventListener('pageshow', e => e.persisted && voltou(e)); addEventListener('offline', () => { mal = true; sinal(); });
  // conferência de reserva: a cada minuto pergunta só a hora da última mudança; se algo escapou, lê tudo e refaz a ligação
  let n = 0, antes = Date.now(); setInterval(async () => {
    const parou = Date.now() - antes > 60000; antes = Date.now(); if (document.hidden) return;
    if (parou) return voltou({ type: 'online' }); // o aparelho dormiu com a página aberta
    if (!ligado) return reler(); if (++n % 2) return; if (n % 10 === 0) return reler();
    const { data } = await sb.from('docs').select('mudou').order('mudou', { ascending: false }).limit(1); if (!data || !data.length) return;
    await new Promise(f => setTimeout(f, 3000)); if (Date.parse(data[0].mudou) > ultima(true)[0]) { reler(); ouve(); }
  }, 30000);
}
// sinal no alto: se está ao vivo, e o que mudou por último
const ultima = tudo => { let q = 0, id = ''; for (const c of COLS) if (tudo || c !== 'config') for (const [k, x] of tem[c]) { const d = Date.parse(x.mudou) || 0; if (d > q) { q = d; id = c === 'projetos' ? k : c === 'historico' || c === 'pedidos' ? x.dados.projeto || '' : ''; } } return [q, id]; };
let calma = 0;
function sinal(ja) {
  const e = $('vivo'); if (!e || !pronto) return;
  // queda curta não pisca: só avisa depois de 3 s
  const bom = ligado && !mal; if (!bom && ja !== true && e.classList.contains('on')) { calma = calma || setTimeout(sinal, 3000, true); return; }
  clearTimeout(calma); calma = 0;
  const [q, id] = ultima(), d = new Date(q), p = tem.projetos.get(id), h = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }), hoje = d.toDateString() === new Date().toDateString();
  e.classList.toggle('on', bom);
  e.textContent = (bom ? 'Ao vivo' : mal ? 'Sem conexão' : 'Conectando') + (q ? '. Última mudança ' + (hoje ? 'às ' : d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'numeric' }) + ' às ') + h + (p ? ', ' + p.dados.nome : '') : '');
}
async function grava(op) {
  const { error } = await sb.rpc('grava', { ops: [op] });
  if (error) { reler(); throw error; }
  const [c, id] = [op.path.split('/')[0], op.path.slice(op.path.indexOf('/') + 1)], a = tem[c].get(id);
  if (op.op === 'delete') tem[c].delete(id); else tem[c].set(id, { dados: op.op === 'set' ? op.data : { ...(a && a.dados), ...op.data }, versao: a ? a.versao : 0, mudou: '' });
  avisa(c); if (!ligado) reler();
}
const db = {
  collection: c => ({ limit() { return this; }, onSnapshot(ok, mal) { quem[c].push([ok, mal]); if (pronto) ok(foto(c)); } }),
  doc: path => ({ set: data => grava({ op: 'set', path, data }), update: data => grava({ op: 'update', path, data }), delete: () => grava({ op: 'delete', path }) }),
};

// voz: o ditado do próprio navegador
const Voz = window.SpeechRecognition || window.webkitSpeechRecognition;
const ditado = Voz && !navigator.brave ? (() => {
  let r = null, parte = () => {}, final = () => {}, estado = () => {};
  return {
    onPartial: f => { parte = f; }, onFinal: f => { final = f; }, onState: f => { estado = f; },
    stop: () => r && r.stop(),
    start: o => new Promise((ok, mal) => {
      r = new Voz(); r.lang = o && o.language && o.language !== 'pt' ? o.language : 'pt-BR'; r.interimResults = true; r.continuous = false;
      let texto = '';
      r.onstart = () => { estado({ state: 'listening' }); ok(); };
      r.onresult = e => { texto = [...e.results].map(x => x[0].transcript).join(''); parte({ text: texto }); };
      r.onerror = e => mal({ code: /not-allowed|service/.test(e.error) ? 'not_granted' : e.error === 'aborted' ? 'stopped' : e.error });
      r.onend = () => { if (texto) final({ text: ' ' + texto.trim() }); r = null; estado({ state: 'idle' }); };
      r.start();
    }),
  };
})() : null;
window.claude = { use: async k => k === 'db' ? db : k === 'dictation' ? ditado : null };

// entrada
let aberta = false, fator = '', novo = false;
const so = id => ['forma', 'cadastra', 'pede'].forEach(x => { $(x).hidden = x !== id; });
const semRede = () => diz('Não consegui falar com o banco. Confira a internet e recarregue a página.');
// senha certa ainda não abre: o banco só responde a sessão que passou também pelo código do celular
async function passo() {
  const { data: n } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  if (n && n.currentLevel === 'aal2') return abre();
  const { data: f, error } = await sb.auth.mfa.listFactors();
  if (error) {
    if (error.status === 401 || error.status === 403) { await sb.auth.signOut({ scope: 'local' }).catch(() => {}); mostra(); return diz('A entrada venceu. Entre de novo.'); }
    return semRede();
  }
  const pronto = f.all.find(x => x.factor_type === 'totp' && x.status === 'verified');
  if (pronto) { fator = pronto.id; novo = false; so('pede'); diz('Digite o código de 6 números do aplicativo autenticador.'); return $('num').focus(); }
  // cadastro pela metade: apaga só o antigo. O recente pode ser um QR aberto agora em outro aparelho
  for (const x of f.all) if (x.status !== 'verified' && Date.now() - Date.parse(x.created_at) > 9e5) await sb.auth.mfa.unenroll({ factorId: x.id });
  const { data: c, error: mal } = await sb.auth.mfa.enroll({ factorType: 'totp', issuer: 'Central', friendlyName: 'Celular ' + new Date().toISOString() });
  if (mal) return semRede();
  fator = c.id; novo = true;
  const svg = c.totp.qr_code.replace(/^data:[^,]*,/, '');
  $('qr').src = 'data:image/svg+xml,' + (svg[0] === '<' ? encodeURIComponent(svg) : svg);
  $('chave').textContent = c.totp.secret.replace(/(.{4})(?=.)/g, '$1 ');
  $('leva').href = /^otpauth:/.test(c.totp.uri) ? c.totp.uri : '#';
  $('cadastra').hidden = false; $('pede').hidden = false; $('forma').hidden = true;
  diz('Falta ligar o código do celular. Só você deve ver esta tela.' + (f.all.length ? ' Se você já leu outro QR, este é novo: apague a entrada Central antiga no aplicativo e leia este.' : ''));
}
$('num').oninput = () => { const v = $('num').value.replace(/\D/g, '').slice(0, 6); $('num').value = v; if (v.length === 6) $('pede').requestSubmit(); };
$('pede').onsubmit = async e => {
  e.preventDefault(); const code = $('num').value; if (code.length !== 6 || $('bn').disabled) return;
  $('bn').disabled = true; diz('Conferindo…');
  const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: fator, code }).catch(x => ({ error: x }));
  $('bn').disabled = false; $('num').value = '';
  if (error && novo) { // ligou por outro aparelho enquanto esta tela estava aberta?
    const { data: g } = await sb.auth.mfa.listFactors().catch(() => ({}));
    const ja = g && g.all.find(x => x.factor_type === 'totp' && x.status === 'verified');
    if (ja) { fator = ja.id; novo = false; so('pede'); $('num').focus(); return diz('O celular já foi ligado em outra tela. Digite o código que aparece agora no aplicativo.'); }
  }
  if (error) { $('num').focus(); return diz(error.status === 429 ? 'Muitas tentativas. Espere alguns minutos.' : error.status >= 400 && error.status < 500 ? 'Código errado ou vencido. Digite o que aparece agora.' : 'Não consegui conferir. Tente de novo.'); }
  $('qr').removeAttribute('src'); $('chave').textContent = ''; $('leva').removeAttribute('href');
  abre();
};
$('outra').onclick = async () => { await sb.auth.signOut({ scope: 'local' }).catch(() => {}); location.reload(); };
async function abre() {
  if (aberta) return;
  const { data, error } = await sb.from('donos').select('user_id').limit(1);
  if (error) { mostra(); return diz('Não consegui falar com o banco. Confira a internet e tente de novo.'); }
  if (!data.length) { mostra(); return diz('Esta conta ainda não tem acesso à Central.'); }
  aberta = true; $('entra').hidden = true; $('central').hidden = false;
  const s = document.createElement('script'); s.src = 'app.js?' + (C.v || ''); s.onload = async () => { reler(); vigia(); }; document.body.append(s);
}
const mostra = () => { so('forma'); $('bt').disabled = false; };
$('forma').onsubmit = async e => {
  e.preventDefault(); $('bt').disabled = true; diz('Entrando…');
  const { error } = await sb.auth.signInWithPassword({ email: $('email').value.trim(), password: $('senha').value });
  if (error) { mostra(); return diz(error.status === 400 ? 'E-mail ou senha não conferem.' : error.status === 429 ? 'Muitas tentativas. Espere alguns minutos.' : 'Não consegui entrar. Confira a internet e tente de novo.'); }
  $('senha').value = ''; passo().catch(semRede);
};
$('sair').onclick = async () => { await sb.auth.signOut({ scope: 'local' }).catch(() => {}); location.reload(); };
sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT' && aberta) location.reload(); if (ev === 'TOKEN_REFRESHED' && rt) rt.setAuth().catch(() => {}); });
sb.auth.getSession().then(({ data }) => { if (data.session) { diz('Abrindo.'); return passo().catch(semRede); } mostra(); diz('Entre para abrir a sua Central.'); }).catch(() => { mostra(); diz('Entre para abrir a sua Central.'); });
})();

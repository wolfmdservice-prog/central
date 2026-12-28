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
let pronto = false, ligado = false, lendo = null;
const foto = c => ({ docs: [...tem[c]].map(([id, x]) => ({ id, data: () => structuredClone(x.dados) })), metadata: { fromCache: false } });
// aviso no alto da página, escrito no banco em config/geral.aviso; vazio, some
const faixa = () => { const g = tem.config.get('geral'), t = g && g.dados.aviso || ''; $('faixa').textContent = t; $('faixa').hidden = !t; };
const avisa = c => { if (!pronto) return; c === 'config' && faixa(); quem[c].forEach(([ok]) => ok(foto(c))); };
function poe(l) {
  const m = tem[l.colecao], a = m && m.get(l.id);
  if (!m || a && a.versao > l.versao) return;
  if (a && a.versao === l.versao && a.mudou === l.mudou) return;
  m.set(l.id, { dados: l.dados, versao: l.versao, mudou: l.mudou }); return l.colecao;
}
async function le() {
  if (lendo) return lendo;
  return lendo = (async () => {
    const tudo = [];
    for (let de = 0; ; de += 1000) {
      const { data, error } = await sb.from('docs').select('colecao,id,dados,versao,mudou').order('colecao').order('id').range(de, de + 999);
      if (error) throw error;
      tudo.push(...data); if (data.length < 1000) break;
    }
    const mexeu = new Set(), vivos = new Set(tudo.map(l => l.colecao + '/' + l.id));
    for (const c of COLS) for (const id of tem[c].keys()) if (!vivos.has(c + '/' + id)) { tem[c].delete(id); mexeu.add(c); }
    for (const l of tudo) { const c = poe(l); c && mexeu.add(c); }
    const era = pronto; pronto = true; (era ? [...mexeu] : COLS).forEach(avisa); return tudo.length;
  })().finally(() => { lendo = null; });
}
const falhou = () => { if (!pronto) COLS.forEach(c => quem[c].forEach(([, mal]) => mal && mal())); };
const reler = () => le().catch(falhou);
function ouve() {
  sb.channel('central').on('postgres_changes', { event: '*', schema: 'public', table: 'docs' }, x => {
    if (x.eventType === 'DELETE') { const c = x.old.colecao; if (tem[c] && tem[c].delete(x.old.id)) avisa(c); return; }
    // linha grande pode chegar sem o conteúdo: aí lê de novo
    if (!x.new || !x.new.dados) return reler();
    const c = poe({ ...x.new, mudou: x.new.mudou }); c && avisa(c);
  }).subscribe(s => { ligado = s === 'SUBSCRIBED'; if (ligado) reler(); });
  document.addEventListener('visibilitychange', () => document.hidden || reler());
  addEventListener('online', reler);
  let n = 0; setInterval(() => { if (!document.hidden && (!ligado || ++n % 5 === 0)) reler(); }, 60000);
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
  const s = document.createElement('script'); s.src = 'app.js?' + (C.v || ''); s.onload = async () => { le().catch(falhou); await sb.realtime.setAuth().catch(() => {}); ouve(); }; document.body.append(s);
}
const mostra = () => { so('forma'); $('bt').disabled = false; };
$('forma').onsubmit = async e => {
  e.preventDefault(); $('bt').disabled = true; diz('Entrando…');
  const { error } = await sb.auth.signInWithPassword({ email: $('email').value.trim(), password: $('senha').value });
  if (error) { mostra(); return diz(error.status === 400 ? 'E-mail ou senha não conferem.' : error.status === 429 ? 'Muitas tentativas. Espere alguns minutos.' : 'Não consegui entrar. Confira a internet e tente de novo.'); }
  $('senha').value = ''; passo().catch(semRede);
};
$('sair').onclick = async () => { await sb.auth.signOut({ scope: 'local' }).catch(() => {}); location.reload(); };
sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT' && aberta) location.reload(); });
sb.auth.getSession().then(({ data }) => { if (data.session) { diz('Abrindo.'); return passo().catch(semRede); } mostra(); diz('Entre para abrir a sua Central.'); }).catch(() => { mostra(); diz('Entre para abrir a sua Central.'); });
})();

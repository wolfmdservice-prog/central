// Entrada da Central. Guarda o endereço só neste aparelho; o código não traz endereço nenhum.
'use strict';
const $ = id => document.getElementById(id);
const CHAVE = 'central-endereco';
const codigo = t => (String(t || '').match(/^(?:https:\/\/claude\.ai\/artifact\/)?([A-Za-z0-9]{16,40})\/?$/) || [])[1] || '';
const ler = () => { try { return codigo(localStorage.getItem(CHAVE)); } catch { return ''; } };
const guardar = c => { try { localStorage.setItem(CHAVE, c); } catch {} };
const diz = t => { $('aviso').textContent = t; };
const botao = (texto, fazer) => { $('acao').textContent = texto; $('acao').onclick = fazer; $('acao').hidden = false; };

const recebido = codigo(new URLSearchParams(location.search).get('c')) || codigo(location.hash.slice(1));
if (recebido) guardar(recebido);
if (location.search || location.hash) history.replaceState(null, '', location.pathname);

const instalado = matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)').matches;
const destino = () => 'https://claude.ai/artifact/' + ler();
let convite = null;

function mostrar() {
  $('acao').hidden = true;
  $('forma').hidden = !!ler();
  if (!ler()) return diz('Falta o endereço da sua Central.');
  if (instalado) {
    diz('Abrindo.');
    location.replace(destino()); // sem deixar esta tela no botão voltar
    setTimeout(() => { diz('Se a Central não abriu, toque no botão.'); botao('Abrir a Central', () => location.assign(destino())); }, 5000);
    return;
  }
  if (navigator.brave) {
    diz('Você está no Brave, que só cria atalho. Para instalar como aplicativo, abra no Chrome.');
    const aqui = location.host + location.pathname + '?c=' + ler();
    return botao('Abrir no Chrome', () => { location.href = 'intent://' + aqui + '#Intent;scheme=https;package=com.android.chrome;end'; });
  }
  if (convite) {
    diz('Instale a Central como aplicativo.');
    return botao('Instalar', async () => {
      const c = convite; convite = null; $('acao').hidden = true;
      c.prompt();
      const r = await c.userChoice;
      diz(r.outcome === 'accepted' ? 'Instalando. O ícone verde aparece na sua tela inicial.' : 'Não foi instalado. Recarregue a página para tentar de novo.');
    });
  }
  diz('Para instalar, toque nos três pontos do Chrome e em Instalar app.');
}

addEventListener('beforeinstallprompt', e => { e.preventDefault(); convite = e; mostrar(); });
addEventListener('appinstalled', () => { $('acao').hidden = true; diz('Pronto. Abra pelo ícone verde na sua tela inicial.'); });
$('forma').onsubmit = e => {
  e.preventDefault();
  const c = codigo($('campo').value.trim());
  if (!c) return diz('Esse endereço não é o da Central. Ele começa com claude.ai/artifact.');
  guardar(c); mostrar();
};
mostrar();

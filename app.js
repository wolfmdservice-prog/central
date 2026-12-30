
{
const $=i=>document.getElementById(i);
const S={projetos:null,ligacoes:null,historico:null,objetivos:null,recados:null,config:null,pedidos:null};
const SIT={ativo:'Ativo',planejado:'Planejado',parado:'Pausado',concluido:'Concluído'};
const TIPO={marco:'Marco',decisao:'Decisão sua',bloqueio:'Parou',novo:'Novo',sua_vez:'Sua vez',encerrado:'Encerrado'};
const RIT={anda:'Trabalhando sozinho',precisa:'Trabalhando, mas perguntou algo a você',travado:'Parado até você responder',inativo:'Inativo',arquivado:'Arquivado'};
// onde está cada resposta: cor, selo e o que acontece agora
const REC={fila:['am','Falta enviar no chat','Ainda não chegou ao projeto. Se você já enviou no chat, este aviso muda quando ela chegar.'],
  chat:['am','Com o Claude','Foi para o Claude e ainda não chegou ao projeto. Este aviso muda quando ela chegar.'],
  lido:['am','Lida pelo Claude',''],espera_sim:['am','Espera o seu sim no chat','Ainda não chegou ao projeto.'],
  colar:['vm','Falta colar','Ainda não chegou ao projeto. Abra a conversa e cole lá.'],
  repassado:['vd','Chegou ao projeto',''],colada:['vd','Chegou ao projeto','Você colou na conversa.'],feito:['vd','Feita',''],nao_deu:['vm','Não chegou ao projeto','']};
// no projeto em que o Claude não escreve, a resposta parada precisa ser colada
const est=r=>{const e=REC[r.estado]?r.estado:'fila';return r.pedido!=='registrar'&&P(r.projeto)?.colar&&['fila','chat','lido','espera_sim','nao_deu'].includes(e)?'colar':e};
let filtro='',nHist=40,db=null,aberto='',editando='';
// h(): tudo entra como texto, nunca como HTML
const h=(t,a,...k)=>{const e=document.createElement(t);for(const x in a||{}){if(a[x]==null||a[x]===false)continue;if(x==='on')e.onclick=a.on;else if(x==='c')e.className=a.c;else e.setAttribute(x,a[x])}e.append(...k.flat(4).filter(x=>x!=null&&x!==false));return e};
// links de conversa: endereço normal. No navegador do celular eles abrem o aplicativo na pergunta (testado no celular em 28/12, 13h15). Links intent: são ignorados pelo quadro do Claude
const NOAPP=/; wv\).*Claude\//.test(navigator.userAgent);
const link=(u,t)=>/^https:\/\//.test(u||'')?h('a',{href:u,target:'_blank',rel:'noopener'},t):document.createTextNode(t);
const dt=s=>{const m=/^(\d{4})-(\d\d)-(\d\d)/.exec(s||'');return m?new Date(+m[1],m[2]-1,+m[3]):null};
const curta=s=>{const d=dt(s);return d?String(d.getDate()).padStart(2,'0')+'/'+String(d.getMonth()+1).padStart(2,'0')+(d.getFullYear()!==new Date().getFullYear()?'/'+d.getFullYear():''):''};
const longa=s=>{const d=dt(s);return d?d.toLocaleDateString('pt-BR',{day:'numeric',month:'long',...(d.getFullYear()!==new Date().getFullYear()?{year:'numeric'}:{})}):'Sem data'};
const hoje=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const falta=s=>{const d=dt(s);if(!d)return'';const n=Math.round((d-dt(hoje()))/864e5);return n<0?'passou':n===0?'hoje':n===1?'amanhã':'em '+n+' dias'};
const P=id=>S.projetos&&S.projetos[id],nome=id=>P(id)?.nome||id;
const lista=c=>Object.entries(S[c]||{}).map(([id,d])=>({id,...d}));
// estado da seta: sai de trabalhando, espera_voce, situacao e arquivado
const ritmo=p=>p.arquivado?'arquivado':p.situacao==='concluido'?'inativo':p.espera_voce?(p.trabalhando?'precisa':'travado'):p.trabalhando?'anda':'inativo';
// pulso: cada conversa grava em pedidos/pulso.PROJETO.CONVERSA quando começa, a cada etapa e quando para. O projeto trabalha se alguma conversa dele trabalha.
// Sem notícia por vale_min (40 por padrão, até 240), o pulso deixa de valer. Projeto sem pulso segue o campo trabalhando dele, até uma conversa dele dizer que parou
let CRU=null;const quandoFoi=x=>Date.parse(x?._mudou||'')||0;
function novas(){
  if(!CRU)return false;const n=Date.now(),viva={},parou={},antes=JSON.stringify(Object.values(S.projetos||{}).map(p=>[p.trabalhando,p.vivas?.length]));
  for(const x of Object.values(S.pedidos||{})){if(x.tipo!=='pulso'||!x.projeto)continue;const t=quandoFoi(x);
    if(x.estado==='trabalhando'){if(n-t<Math.min(Math.max(+x.vale_min||40,5),240)*6e4)(viva[x.projeto]??=[]).push({...x,t})}else parou[x.projeto]=Math.max(parou[x.projeto]||0,t)}
  S.projetos=Object.fromEntries(Object.entries(CRU).map(([id,p])=>{const v=viva[id]?.sort((a,b)=>b.t-a.t),t=v?v[0].t:quandoFoi(p);
    return[id,v?{...p,trabalhando:true,vivas:v,agendado:'',agendado_motivo:'',visto:t}:p.trabalhando&&!p.agendado&&parou[id]>quandoFoi(p)?{...p,trabalhando:false,fazendo:'',visto:t}:{...p,visto:t}]}));
  return antes!==JSON.stringify(Object.values(S.projetos).map(p=>[p.trabalhando,p.vivas?.length]));
}
const ha=t=>{const m=Math.floor((Date.now()-t)/6e4);return m<1?'agora mesmo':m<60?'há '+m+' min':m<1440?'há '+Math.floor(m/60)+' h':'há '+Math.floor(m/1440)+(m<2880?' dia':' dias')};
const relogio=(t,c)=>t?h('span',{c,'data-ha':String(t)},ha(t)):'';
// plugin inativo ou arquivado mora na aba PLUGINS; verde, amarelo ou vermelho fica no grupo da cor
const DORME=['inativo','arquivado','plugins'],grupo=p=>{const r=ritmo(p);return p.tipo==='ferramenta'&&DORME.includes(r)?'plugins':r};
// pastas: um documento só, config/pastas {versao,data,itens:[{id,nome,tipo:'pasta'|'projeto',pasta}]}, na ordem em que aparecem. Projeto sem lugar, ou com pasta que não existe, fica solto na raiz
let arvD=0,arvM={};
const arv=()=>{const c=S.config?.pastas;if(c!==arvD){arvD=c;arvM={};(Array.isArray(c?.itens)?c.itens:[]).forEach((y,i)=>{if(y?.id)arvM[(y.tipo==='pasta'?'f/':'p/')+y.id]={...y,ordem:i}})}return arvM};
const pastas=()=>{const a=arv(),m={};for(const k in a)if(k[0]==='f')m[a[k].id]={id:String(a[k].id),nome:a[k].nome||a[k].id,pai:a[k].pasta||'',ordem:a[k].ordem};
  for(const x of Object.values(m)){if(!m[x.pai])x.pai='';const v=new Set([x.id]);for(let y=x;y.pai;y=m[y.pai]){if(v.has(y.pai)){x.pai='';break}v.add(y.pai);if(!m[y.pai])break}}return m};
const lugar=(p,m)=>{const l=arv()['p/'+p.id]?.pasta||'';return m[l]?l:''},vezDe=x=>(x.d?x.ordem:arv()['p/'+x.id]?.ordem)??1e6;
const caminho=(id,m)=>{const c=[];for(let x=m[id];x&&!c.includes(x);x=m[x.pai])c.unshift(x);return c};
const dentro=(id,m)=>lista('projetos').filter(p=>caminho(lugar(p,m),m).some(x=>x.id===id));
// a pasta mostra a cor de quem mais precisa dele: vermelho, amarelo, verde, cinza
const corDe=ps=>['travado','precisa','anda'].find(r=>ps.some(p=>ritmo(p)===r))||(ps.length&&ps.every(p=>p.arquivado)?'arquivado':'inativo');
const grupoDe=ps=>{const r=corDe(ps);return DORME.includes(r)&&ps.length&&ps.every(p=>p.tipo==='ferramenta')?'plugins':r};
const VISTAS=['mapa','historico','objetivos','mensagens'],vista=()=>VISTAS.includes(location.hash.slice(1))?location.hash.slice(1):'inicio';
const aqui=m=>{const x=location.hash.match(/^#pasta-(.+)$/);let i='';try{i=x?decodeURIComponent(x[1]):''}catch{}return m[i]?i:''};
const hashPasta=id=>id?'#pasta-'+encodeURIComponent(id):'#inicio',hashDe=id=>P(id)?hashPasta(lugar({id},pastas())):'#inicio';
// voltar um nível desfaz a entrada, para o botão voltar do Android e o da página andarem juntos
let trilha=[],pecaAnt='',pecaOnde='';
function entra(id,k){trilha.push({h:location.hash||'#inicio',k});peca='';location.hash=hashPasta(id)}
function sai(pai){if(trilha.length)return history.back();peca='';location.hash=hashPasta(pai)}
const pt=(a,r)=>[50+r*Math.cos(a*Math.PI/180),50+r*Math.sin(a*Math.PI/180)],f1=v=>v.map(x=>x.toFixed(1)).join(' ');
const arco=(a,b,r)=>`M${f1(pt(a,r))}A${r} ${r} 0 ${b-a>180?1:0} 1 ${f1(pt(b,r))}`;
const seta=(r,z,n)=>{const N='http://www.w3.org/2000/svg',d=h('span',{c:'anel '+r,style:`width:${z}px;height:${z}px`,'aria-hidden':'true'});
  const sv=c=>{const s=document.createElementNS(N,'svg');s.setAttribute('viewBox','0 0 100 100');if(c)s.setAttribute('class',c);d.append(s);return s};
  const e=(s,t,a,x)=>{const k=document.createElementNS(N,t);for(const q in a)k.setAttribute(q,a[q]);if(x!=null)k.textContent=x;s.append(k)};
  // traço em pixels, igual em todo tamanho
  const b=sv(''),w=(z>50?1.5:1.25)*100/z,R=36,roda=r!=='inativo'&&r!=='arquivado',C='var(--c)',tr={fill:'none',stroke:C,'stroke-width':w,'stroke-linecap':'round','stroke-linejoin':'round'};
  if(n)e(b,'text',{x:50,y:57.4},n);
  if(!roda){e(b,'circle',{...tr,cx:50,cy:50,r:R});return d}
  const g=sv('g'),A=-38,B=262,s=z>50?7:9,[x,y]=pt(B,R),q=(B+97)*Math.PI/180,m=(k,l)=>[x+k*Math.cos(q)-l*Math.sin(q),y+k*Math.sin(q)+l*Math.cos(q)],[i,o]=pt(A,R);
  e(g,'path',{...tr,d:arco(A,B,R)});e(g,'circle',{cx:i,cy:o,r:s*.4,fill:C});
  e(g,'path',{...tr,d:`M${f1(m(-s*.8,s*.85))}L${f1(m(1.5,0))}L${f1(m(-s*.8,-s*.85))}`});
  return d};
const casa=p=>!filtro||grupo(p)===filtro;

function chips(){
  const ps=lista('projetos'),n=k=>ps.filter(p=>grupo(p)===k).length;
  $('chips').replaceChildren(...[['anda','Trabalhando'],['precisa','Trabalhando, com pergunta'],['travado','Parados'],['inativo','Inativos'],['plugins','Plugins'],['arquivado','Arquivados']].map(([k,t])=>
    h('button',{c:'chip','aria-pressed':String(filtro===k),on:()=>{filtro=filtro===k?'':k;mapa()}},seta(k==='plugins'?'inativo':k,26),t+' '+n(k))));
}
function mapa(){
  if(!S.projetos)return;chips();
  const ps=lista('projetos'),lg=lista('ligacoes').filter(l=>P(l.de)&&P(l.para));
  // as pastas principais são os grupos do mapa; sem árvore, valem as faixas antigas
  const m=pastas(),rz=Object.values(m).filter(f=>!f.pai).sort((a,b)=>a.ordem-b.ordem),fd=p=>rz.length?caminho(lugar(p,m),m)[0]?.id||'':p.faixa;
  const fx=rz.length?[...rz,{id:'',nome:'Fora das pastas'}]:[...(S.config?.geral?.faixas||[])];
  if(!rz.length)for(const p of ps)if(!fx.some(f=>f.id===p.faixa))fx.push({id:p.faixa,nome:p.faixa||'Outros'});
  $('faixas').replaceChildren(...fx.map(f=>{
    const dentro=ps.filter(p=>fd(p)===f.id).sort((a,b)=>rz.length&&vezDe(a)-vezDe(b)||(a.ordem||0)-(b.ordem||0));if(!dentro.length)return'';
    const tem=new Set(dentro.map(p=>p.id)),pai={};
    for(const l of lg)if(l.arvore&&tem.has(l.de)&&tem.has(l.para)&&!pai[l.para]&&l.de!==l.para)pai[l.para]=l;
    const seq=[],visto=new Set(),anda=(p,n)=>{if(visto.has(p.id))return;visto.add(p.id);seq.push([p,n]);dentro.filter(q=>pai[q.id]?.de===p.id).forEach(q=>anda(q,n+1))};
    dentro.filter(p=>!pai[p.id]).forEach(p=>anda(p,0));dentro.forEach(p=>anda(p,0));
    const lado=lg.filter(l=>tem.has(l.de)&&tem.has(l.para)&&pai[l.para]!==l);
    const nos=h('div',{c:'nos'+(lado.length?'':' sem')},seq.map(([p,n])=>{
      const via=pai[p.id],rec=lg.filter(l=>l.para===p.id&&l!==via);
      return h('div',{c:'no'+(casa(p)?'':' fraco'),style:'margin-left:'+n*26+'px','data-id':p.id},
        via&&h('div',{c:'via'},via.rotulo),
        h('button',{c:'card '+(SIT[p.situacao]?p.situacao:'planejado')+(p.tipo==='ferramenta'?' ferramenta':''),on:()=>abre(p.id)},
          h('div',{},h('span',{c:'n'},p.nome),h('span',{c:'r'},p.resumo||''),
          h('span',{c:'e'},['travado','precisa'].includes(ritmo(p))&&h('span',{c:'vez '+ritmo(p)},ritmo(p)==='travado'?'Parado, espera você':'Perguntou algo'),h('span',{},(ritmo(p)==='anda'||ritmo(p)==='arquivado'||ritmo(p)==='inativo'&&p.situacao==='ativo'?RIT[ritmo(p)]:SIT[p.situacao]||'')+(p.mudou_em?', mudou em '+curta(p.mudou_em):'')))),seta(ritmo(p),42)),
        rec.map(l=>h('div',{c:'recebe'},'← '+nome(l.de)+': '+l.rotulo)));
    }));
    nos._l=[...Object.values(pai).map(l=>[l,1]),...lado.map(l=>[l,0])];
    return h('section',{c:'faixa'},h('h2',{},f.nome),nos);
  }));
  risca();
}
// setas: pai → filho pela esquerda; ligações extras pela calha da direita
function risca(){
  document.querySelectorAll('.nos').forEach(b=>{
    b.querySelector(':scope>svg')?.remove();const r=b.getBoundingClientRect();if(!r.width)return;
    const N='http://www.w3.org/2000/svg',s=document.createElementNS(N,'svg');s.setAttribute('aria-hidden','true');
    const cx=id=>{const e=b.querySelector('[data-id="'+CSS.escape(id)+'"] .card');if(!e)return null;const q=e.getBoundingClientRect();return{x:q.left-r.left,y:q.top-r.top,w:q.width,h:q.height,f:e.parentNode.classList.contains('fraco')}};
    let t=0;const saida={};
    for(const [l,arv] of b._l||[]){
      const a=cx(l.de),z=cx(l.para);if(!a||!z)continue;let d,p;
      if(arv){const x=a.x+12,y=z.y+Math.min(24,z.h/2);d=`M${x} ${a.y+a.h}V${y}H${z.x-7}`;p=`${z.x-1},${y} ${z.x-9},${y-5} ${z.x-9},${y+5}`}
      else{const g=a.x+a.w>z.x+z.w?a.x+a.w:z.x+z.w,x=g+13+(t++%3)*9,k=saida[l.para]=(saida[l.para]||0)+1,y1=a.y+a.h/2,y2=z.y+Math.min(z.h-8,10+k*13),e=z.x+z.w;d=`M${a.x+a.w} ${y1}H${x}V${y2}H${e+7}`;p=`${e+1},${y2} ${e+9},${y2-5} ${e+9},${y2+5}`}
      const q=document.createElementNS(N,'path');q.setAttribute('d',d);q.setAttribute('fill','none');q.setAttribute('stroke','currentColor');q.setAttribute('stroke-width','1.5');if(l.tipo==='pode')q.setAttribute('stroke-dasharray','4 4');
      const m=document.createElementNS(N,'polygon');m.setAttribute('points',p);m.setAttribute('fill','currentColor');
      if(a.f||z.f){q.style.opacity=m.style.opacity=.22}s.append(q,m);
    }
    b.append(s);
  });
}
// início: tudo por estado; tocar abre no lugar o que falta e as respostas
let peca='',rasc={},adia=false,sala=null,modo='off',dit=null,ouve='idle',dica='';
const pend=p=>p.pendencias?.length?p.pendencias:p.espera_voce?[{id:'geral',pergunta:p.espera_texto||'Dizer como seguir'}]:[];
const dada=(p,q)=>lista('recados').filter(r=>r.projeto===p.id&&r.pid===q.id&&!(q.desde&&r.criado_em<q.desde)).sort((a,b)=>(b.criado_em||'').localeCompare(a.criado_em||''))[0];
const selo=r=>{const [c,n]=REC[est(r)];return h('span',{c:'selo '+c},n)};
const livres=p=>lista('recados').filter(r=>r.projeto===p.id&&r.pedido==='repassar'&&!pend(p).some(q=>q.id===r.pid)&&REC[est(r)][0]!=='vd').sort((a,b)=>(a.criado_em||'').localeCompare(b.criado_em||''));
// tudo que ele respondeu e ainda não chegou, pronto para colar de uma vez
const soltas=p=>pend(p).map(q=>dada(p,q)).filter(r=>r&&REC[est(r)][0]!=='vd').concat(livres(p));
const cola=r=>(/\?\s*$/.test(r.pergunta||'')?r.pergunta+'\n':'')+r.texto;
function copia(x){let ok=false;const a=h('textarea',{style:'position:fixed;top:0;left:0;opacity:0','aria-hidden':'true'});a.value=x;document.body.append(a);a.select();try{ok=document.execCommand('copy')}catch{}a.remove();
  return ok?Promise.resolve(true):navigator.clipboard?navigator.clipboard.writeText(x).then(()=>true,()=>false):Promise.resolve(false)}
const pega=()=>modo==='available'||modo==='available_if_summoned'||modo==='available_if_opened';
function inicio(){
  if(!S.projetos)return;if(document.activeElement?.id==='ft'||ouve!=='idle'){adia=true;return}adia=false;
  const ps=lista('projetos'),G=[['anda','trabalhando sozinho','trabalhando sozinhos'],['precisa','trabalhando, com pergunta','trabalhando, com pergunta'],['travado','parado, espera você','parados, esperam você'],['inativo','inativo','inativos'],['plugins','plugin','plugins'],['arquivado','arquivado','arquivados']];
  const sobem={anda:[],precisa:[]},m=pastas(),onde=aqui(m),fs=Object.values(m).filter(f=>f.pai===onde).map(f=>{const d=dentro(f.id,m);const cor=corDe(d);return{...f,d,cor,g:grupoDe(d.some(p=>ritmo(p)==='travado')?d:d.filter(p=>!sobem[ritmo(p)]))}}),todos=onde?dentro(onde,m):ps;
  // verde e amarelo valem em qualquer nível: entra sempre o próprio projeto, e a pasta dele fica no grupo do resto que ela tem. Assim o vermelho minimizado nunca os esconde
  for(const p of todos){const l=lugar(p,m);if(l!==onde&&sobem[ritmo(p)])sobem[ritmo(p)].push({...p,em:l})}
  // plugin parado aparece sempre na aba PLUGINS da raiz, além de estar na pasta dele
  const aba0=p=>lugar(p,m)===onde||!onde&&grupo(p)==='plugins'||[...sobem.anda,...sobem.precisa].some(z=>z.id===p.id);
  // projeto aberto aqui que muda de cor continua à vista até ele fechar; ao trocar de pasta, fecha
  if(peca!==pecaAnt){pecaAnt=peca;pecaOnde=onde}else if(peca&&pecaOnde!==onde)peca=pecaAnt='';
  const cabe=p=>aba0(p)||p.id===peca&&todos.some(z=>z.id===p.id);
  if(peca&&!(P(peca)&&cabe({id:peca,...P(peca)})))peca='';
  if(P(peca))aba[grupo(P(peca))]=true;
  const falta1=p=>pend(p).filter(q=>{const r=dada(p,q);return !r||REC[est(r)][0]==='vm'}).length;
  const em=z=>z.em&&z.em!==onde&&h('span',{c:'ag de'},'em '+m[z.em].nome);
  const circulo=(f,k)=>{const n=f.d.filter(p=>['precisa','travado'].includes(ritmo(p))).reduce((a,p)=>a+falta1(p),0),q=f.d.length===1?'1 projeto':f.d.length?f.d.length+' projetos':'subdivisão';
    return h('button',{c:'peca pasta','data-f':f.id,'aria-label':f.nome+(f.em&&f.em!==onde?', em '+m[f.em].nome:'')+', pasta'+(f.d.length?' com ':' ')+q+'. '+RIT[f.cor]+(n?'. '+(n===1?'1 item':n+' itens')+' para você':''),on:()=>entra(f.id,k)},seta(f.cor,72,n||0),h('span',{c:'nm'},f.nome),em(f),h('span',{c:'ag'},q))};
  $('ini').replaceChildren(...(onde?[h('div',{id:'topo'},h('button',{c:'bt f',id:'casa',on:()=>document.querySelector('nav a[href="#inicio"]').click()},'Página principal'),h('button',{c:'bt b',id:'sobe',on:()=>sai(m[onde].pai)},'Voltar')),h('div',{c:'trilho'},h('p',{},caminho(onde,m).map(x=>x.nome).join(' › ')))]:[]),...G.map(([k,um,mt],_,g)=>{
    const pk=fs.filter(f=>f.g===k),v=ps.filter(p=>cabe(p)&&grupo(p)===k).map(p=>lugar(p,m)===onde||k==='plugins'?p:{...p,em:lugar(p,m)}),nt=todos.filter(p=>grupo(p)===k).length,sub=pk.filter(f=>f.d.every(p=>sobem[ritmo(p)])).length,nv=v.length+pk.length;
    if(onde&&!nt&&!pk.length)return'';
    // pasta com um grupo só já abre à vista; o vermelho continua a pedir o toque
    if(onde&&k!=='travado'&&aba[k]===undefined&&g.every(([z])=>z===k||!todos.some(p=>grupo(p)===z)&&!fs.some(f=>f.g===z)))aba[k]=true;
    const ab=!!aba[k],tit=sub?(nt?nt+' '+(nt===1?um:mt)+' e ':'')+sub+(sub===1?' subdivisão':' subdivisões'):nt+' '+(nt===1?um:mt);
    // quem é deste grupo mas mora numa pasta de outra cor
    const fora=sobem[k]||k==='travado'?[]:fs.filter(f=>f.g!==k).map(f=>[f,f.d.filter(p=>grupo(p)===k&&!cabe(p)).length]).filter(z=>z[1]);
    const tudo=[...pk,...v].sort((a,b)=>vezDe(a)-vezDe(b)||(a.prazo||'9').localeCompare(b.prazo||'9')||(b.mudou_em||'').localeCompare(a.mudou_em||'')||a.nome.localeCompare(b.nome));
    return h('section',{c:'grupo '+k},h('h2',{},h('button',{c:'tab',id:'aba-'+k,'aria-expanded':String(ab),on:()=>{aba[k]=!ab;if(ab&&P(peca)&&grupo(P(peca))===k)peca='';inicio();$('aba-'+k)?.focus({preventScroll:true})}},tit)),
      !ab?'':[nv?h('div',{c:'pecas'},tudo.flatMap(p=>{if(p.d)return[circulo(p,k)];const n=falta1(p),fc=soltas(p).filter(r=>est(r)==='colar').length;
        return [h('button',{c:'peca','data-p':p.id,'aria-expanded':String(peca===p.id),'aria-label':p.nome+(p.em?', em '+m[p.em].nome:'')+'. '+RIT[ritmo(p)]+(k==='precisa'||k==='travado'?'. '+(n===1?'1 item':n+' itens')+' para você':''),on:()=>{peca=peca===p.id?'':p.id;dica='';inicio();const e=document.querySelector('.aberto');if(e){const r=e.getBoundingClientRect();if(r.bottom>innerHeight)scrollBy({top:Math.min(r.top-150,r.bottom-innerHeight+16),behavior:'smooth'})}}},seta(ritmo(p),72,k==='precisa'||k==='travado'?n:0),h('span',{c:'nm'},p.nome),em(p),k==='plugins'&&p.arquivado&&h('span',{c:'ag'},'Arquivado'),p.agendado?h('span',{c:'ag'},p.agendado):(k==='anda'||k==='precisa')&&relogio(p.visto,'ag'),fc>0&&h('span',{c:'ag col'},'Falta colar '+fc)),peca===p.id&&painel(p,ritmo(p))].filter(Boolean)})):fora.length?'':
      h('p',{c:'vazio'},k==='anda'?'Nenhum projeto está trabalhando sozinho agora.':k==='precisa'?'Nenhum projeto que trabalha perguntou algo.':k==='travado'?'Nada está parado à sua espera.':k==='inativo'?'Nenhum projeto inativo.':k==='plugins'?'Nenhum plugin parado agora.':'Nada arquivado. Toque num projeto inativo para arquivar.'),
      fora.length?h('div',{c:'fora'},h('p',{c:'mut sm'},nv?'Também dentro de:':'Dentro de:'),h('div',{c:'mini'},fora.map(([f,n])=>h('button',{'data-v':f.id,on:()=>entra(f.id,k)},seta(f.cor,26),f.nome+': '+n)))):''])}),onde&&!fs.length&&!ps.some(cabe)?h('p',{c:'vazio'},'Esta subdivisão ainda não tem projeto.'):'');
  rede.pede();
}
let fio=null,fioPode='off';
const direto=()=>fio&&fioPode==='available';
function entrega(b,x){
  const velho=S.pedidos?.fio?.thread,novo=()=>fio.anchorFor(b).then(anchor=>fio.sendToClaude({anchor,text:x}));
  return(velho?fio.sendToClaude({threadId:velho,text:x}).catch(e=>['not_found','reply_limit','invalid'].includes(e?.code)?novo():Promise.reject(e)):novo()).then(r=>{if(r?.threadId&&r.threadId!==velho)grava('fio',{thread:r.threadId},null,'pedidos')});
}
if(window.claude?.use)window.claude.use('comments').then(async c=>{fio=c;const v=async()=>{fioPode=await c?.canSendToClaude?.().catch(()=>'off')||'off'};await v();document.addEventListener('visibilitychange',()=>document.hidden||v());addEventListener('focus',v)}).catch(()=>{});
// pedido dele: toda vez que a Central abre, só verdes e amarelos começam abertos. O que ele mexe vale até a página recarregar
const aba={anda:true,precisa:true};try{localStorage.removeItem('central-abas')}catch{}
// arquivar: só ele decide; o projeto sai dos inativos e vai para a última aba
function arquiva(p,v,mudo){
  if(!db)return avisa('Os dados não estão disponíveis agora.');peca='';
  db.doc('projetos/'+p.id).update({arquivado:v,arquivado_em:v?hoje():''}).then(()=>mudo||avisa(p.tipo==='ferramenta'?p.nome+(v?' foi arquivado e continua em Plugins.':' saiu dos arquivados.'):v?p.nome+' foi para os arquivados.':p.nome+' voltou para os inativos.',()=>arquiva(p,!v,true))).catch(()=>avisa('Não consegui guardar. Tente de novo.'));
}
const DO_CLAUDE=/^https:\/\/claude\.ai\/(code|chat|messages)\//;
const ondeDe=(p,q)=>DO_CLAUDE.test(q.onde_url||'')?{u:q.onde_url,n:q.onde_nome||p.conversa_nome||p.nome}:DO_CLAUDE.test(p.conversa_url||'')?{u:p.conversa_url,n:p.conversa_nome||p.nome}:null;
const foi={};let escreve='';
// tocar numa opção abre a conversa onde o Claude perguntou; a escolha é feita lá
function vaiLa(p,q,o,rot,c){
  const k=p.id+'/'+q.id,a=h('a',{c,href:o.u,target:'_blank',rel:'noopener'},rot?.rotulo||'Abrir e responder no Claude',rot&&(rot.efeito||rot.sugerida)&&h('span',{},(rot.sugerida?'Recomendada pelo Claude. ':'')+(rot.efeito||'')));
  if(rot&&foi[k]===rot.rotulo)a.dataset.foi='';
  a.addEventListener('click',()=>{if(!rot)return;foi[k]=rot.rotulo;a.parentNode.querySelectorAll('.opc').forEach(x=>delete x.dataset.foi);a.dataset.foi='';
    if(p.colar)copia((/\?\s*$/.test(q.pergunta)?q.pergunta+'\n':'')+rot.rotulo).then(ok=>ok&&avisa('Copiado. Cole na conversa e envie.'))});
  return a;
}
function painel(p,k){
  const dorme=k==='inativo'||k==='arquivado';
  const lg=lista('ligacoes').filter(l=>P(l.de)&&P(l.para)&&(l.de===p.id||l.para===p.id)),viz=[...new Set(lg.map(l=>l.de===p.id?l.para:l.de))];
  const st=soltas(p),nc=st.filter(r=>est(r)==='colar').length,feita=rs=>Promise.all(rs.map(r=>db.doc('recados/'+r.id).update({estado:'colada'}))).then(()=>avisa('Marcada como entregue.',()=>rs.forEach(r=>db.doc('recados/'+r.id).update({estado:r.estado})))).catch(()=>avisa('Não consegui guardar. Tente de novo.'));
  const copiado=()=>{const x=st.map(cola).concat((rasc[p.id]||'').trim()||[]).join('\n\n');if(x)copia(x).then(ok=>avisa(ok?'Copiado. Agora cole na conversa e envie.':'Não consegui copiar. Copie o texto da sua resposta à mão.'))};
  const linha=r=>h('div',{c:'dada '+REC[est(r)][0]},h('p',{},selo(r)),h('p',{style:'overflow-wrap:anywhere'},'Você respondeu: '+r.texto),!(r.resposta&&est(r)==='colar')&&h('p',{c:'mut sm'},est(r)==='colar'&&p.colar_motivo==='aparelho'?'Ainda não chegou ao projeto. Ele só aceita mensagens dos seus aparelhos confiáveis: abra a conversa e cole lá.':REC[est(r)][2]),r.resposta&&est(r)!=='colada'&&h('p',{c:'sm'},'Claude: '+r.resposta),est(r)==='fila'&&h('button',{c:'bt b',on:()=>passa(levar(r))},'Copiar e abrir o chat'),
    h('div',{c:'ac'},est(r)==='colar'&&[h('button',{c:'bt b',on:()=>copia(cola(r)).then(ok=>avisa(ok?'Copiado.':'Não consegui copiar.'))},'Copiar'),h('button',{c:'bt b',on:()=>feita([r])},'Já colei')],h('button',{c:'bt b',on:()=>grava(r.id,null,()=>avisa('Resposta apagada daqui.',()=>grava(r.id,crua(r),null,'recados')),'recados')},'Apagar')));
  const ta=h('textarea',{id:'ft','aria-label':'Sua resposta para '+p.nome,maxlength:1500,placeholder:dit?'Escreva ou fale a sua resposta':'Escreva a sua resposta'});ta.value=rasc[p.id]||'';ta.oninput=()=>rasc[p.id]=ta.value;ta.onblur=()=>setTimeout(()=>adia&&inicio(),250);
  const vai=/^https:\/\//.test(p.conversa_url||'')&&h('a',{c:'ir',href:p.conversa_url,target:'_blank',rel:'noopener',id:'ir'},'Abrir a conversa');if(vai)vai.addEventListener('click',copiado);
  const lembra=e=>{e.ontoggle=()=>{escreve=e.open?p.id:escreve===p.id?'':escreve};return e};
  return h('div',{c:'aberto '+k},h('p',{c:'tt nm'},p.nome),h('p',{c:'mut'},(p.agendado?'Em pausa'+(k==='precisa'?', e perguntou algo a você':''):RIT[k])+(p.prazo?'. '+curta(p.prazo)+', '+falta(p.prazo)+': '+(p.prazo_texto||'prazo'):'')+'.'),
    p.agendado&&[h('h3',{},'Por que está em pausa'),h('p',{id:'motivo'},(p.agendado_motivo||'O motivo ainda não apareceu na conversa do projeto.')+' '+p.agendado+'.')],h('h3',{},k==='travado'?'Onde parou':(k==='anda'||k==='precisa')&&!p.agendado?'O que está fazendo':'Onde ficou'),p.vivas?p.vivas.map(v=>h('div',{c:'viva'},h('p',{},v.fazendo||'Trabalhando.'),h('p',{c:'mut sm'},DO_CLAUDE.test(v.onde_url||'')?h('a',{href:v.onde_url,target:'_blank',rel:'noopener'},v.conversa||'Abrir a conversa'):v.conversa||'',v.conversa||v.onde_url?', ':'',relogio(v.t,'')))):h('p',{},(p.trabalhando&&p.fazendo)||p.agora||''),p.vivas&&p.agora&&[h('h3',{},'Onde está'),h('p',{},p.agora)],
    dorme&&p.proximo&&[h('h3',{},'Se voltar'),h('p',{},p.proximo)],
    (k==='precisa'||k==='travado')&&[h('h3',{},'O que falta de você'),pend(p).map(q=>{const r=dada(p,q);return h('div',{c:'perg'},h('p',{c:'q'},q.pergunta),q.detalhe&&h('p',{c:'mut sm',style:'margin-top:4px'},q.detalhe),
      q.acoes?.length&&h('div',{c:'lk'},q.acoes.map(a=>link(a.url,a.rotulo))),
      (()=>{const L=ondeDe(p,q),op=q.opcoes?.length;if(!L)return op&&h('div',{c:'ops'},q.opcoes.map(o=>h('button',{c:'opc','aria-pressed':String(r?.texto===o.rotulo),on:()=>manda(p,q,o.rotulo)},o.rotulo,(o.efeito||o.sugerida)&&h('span',{},(o.sugerida?'Recomendada pelo Claude. ':'')+(o.efeito||'')))));
        const fora=(q.acoes||[]).some(a=>/^https:\/\//.test(a.url||'')&&!DO_CLAUDE.test(a.url)&&!/claude\.ai\/artifact/.test(a.url));
        return [h('p',{c:'onde'},(op?'Tocar numa opção abre a conversa, e você responde lá: ':fora?'O Claude pediu isto em: ':'Responda na conversa: ')+L.n+'.'),
          op?h('div',{c:'ops'},q.opcoes.map(o=>vaiLa(p,q,L,o,'opc'))):!fora&&h('div',{c:'ac',style:'margin-top:10px'},vaiLa(p,q,L,null,'ir'))]})(),
      r&&linha(r))}),livres(p).map(linha),
    lembra(h('details',{c:'daqui',id:'daqui',open:escreve===p.id||!!rasc[p.id]},h('summary',{},'Escrever ou falar daqui'),h('div',{c:'fala'},ta,h('p',{c:'mut sm',id:'parc',role:'status'},dica),semMic(),h('div',{c:'ac'},h('button',{c:'bt',id:'voz',hidden:!dit,on:()=>fala('ft','parc','voz')},'Falar'),h('button',{c:'bt f',on:()=>{const t=ta.value.trim();if(!t)return ta.focus();const ab=pend(p).filter(q=>!dada(p,q));manda(p,ab.length===1&&(ab[0].opcoes?.length||/\?\s*$/.test(ab[0].pergunta))?ab[0]:null,t,()=>{rasc[p.id]=''})}},'Enviar resposta')),
      h('p',{c:'mut sm'},(p.colar?(p.colar_motivo==='aparelho'?'Este projeto só aceita mensagens dos seus aparelhos confiáveis, então o Claude não entrega daqui.':'O Claude não escreve nesta conversa.')+' A resposta vai copiada: abra a conversa e cole.':direto()?'Um toque envia. O Claude recebe na hora e leva a resposta ao projeto.':pega()?'O Claude mostra a resposta e espera o seu Enviar. Depois, ele a leva ao projeto.':'A resposta vai copiada. Abra o chat, cole e envie: o Claude a leva ao projeto na hora.')+(p.gasta_plano?' ESTE PROJETO USA O SEU PLANO NORMAL.':'')))))],
    nc>0&&h('div',{c:'falta'},h('p',{},nc===1?'1 resposta sua ainda não chegou ao projeto.':nc+' respostas suas ainda não chegaram ao projeto.'),h('p',{c:'mut sm'},'Toque em Abrir a conversa: '+(nc===1?'ela vai copiada':'elas vão copiadas juntas')+'. Cole lá, envie e volte para marcar.'),h('button',{c:'bt b',id:'colei',on:()=>feita(st.filter(r=>est(r)==='colar'))},nc===1?'Já colei':'Já colei todas')),
    h('div',{c:'ac',style:'margin-top:14px'},vai,dorme&&h('button',{c:'bt f',id:'arq',on:()=>arquiva(p,k==='inativo')},k==='inativo'?'Arquivar':'Tirar dos arquivados'),h('button',{c:'bt',on:()=>abre(p.id)},'Ver tudo do projeto')),
    vai&&!dorme&&h('p',{c:'mut sm',style:'margin-top:6px'},'Conversa: '+(p.conversa_nome||'projeto no Claude')+'.'),
    viz.length&&[h('h3',{style:'margin-bottom:8px'},'Ligados a ele'),h('div',{c:'mini'},viz.map(i=>h('button',{on:()=>{if(/inativo|arquivado/.test(ritmo(P(i))))return abre(i);peca=i;pecaAnt='';const de=location.hash||'#inicio';if(hashDe(i)!==de){trilha.push({h:de,k:grupo(p)});location.hash=hashDe(i)}inicio();setTimeout(()=>document.querySelector('[data-p="'+CSS.escape(i)+'"]')?.scrollIntoView({block:'center'}),60)}},seta(ritmo(P(i)),26),nome(i))))],
    h('button',{c:'bt vt',id:'volta',on:()=>volta(grupo(p),p.id)},'Minimizar e voltar aos '+COR[grupo(p)]));
}
const COR={anda:'verdes',precisa:'amarelos',travado:'vermelhos',inativo:'inativos',arquivado:'arquivados',plugins:'plugins'};
// fecha o projeto aberto e leva ao começo do grupo dele
function volta(k,id){
  sobe(k);
  document.activeElement?.blur?.();if(ouve!=='idle')dit?.stop();ouve='idle';peca='';dica='';if($('dlg').open)$('dlg').close();if(vista()!=='inicio'){trilha=[];location.hash=hashDe(id)}
  aba[k]=true;inicio();
  sobe(k);
}
// leva ao começo do grupo. Confere de novo algumas vezes, porque o teclado fechando ou um dado chegando muda a altura da página
let subindo=0;
function sobe(k){
  const vez=++subindo,para=()=>{if(subindo===vez)subindo=0},vai=()=>{if(subindo!==vez)return;const g=document.querySelector('.grupo.'+k);if(!g)return;const d=()=>g.getBoundingClientRect().top-10-($('topo')?.offsetHeight||0);if(Math.abs(d())>3){scrollTo(0,Math.max(0,scrollY+d()));if(Math.abs(d())>3)g.scrollIntoView({block:'start'})}};
  vai();requestAnimationFrame(vai);for(const ms of[80,200,400,700])setTimeout(vai,ms);setTimeout(()=>{const c=document.querySelector('.grupo.'+k+'>h2');if(subindo===vez&&c){c.tabIndex=-1;c.focus({preventScroll:true})}},420);setTimeout(para,760);
  for(const e of['touchstart','wheel'])addEventListener(e,para,{once:true,passive:true});
}
// resposta: guarda sempre e, quando dá, entrega na conversa com o Claude no mesmo toque
const limpa=t=>String(t||'').replace(/\p{Cf}/gu,'').slice(0,1500);
function manda(p,q,texto,ok){
  const id='r-'+Date.now().toString(36),dir=!p.colar&&direto(),ja=dir||!p.colar&&pega()&&sala,m={projeto:p.id,texto,pergunta:q?.pergunta||'',pid:q?.id||'livre',pedido:'repassar',criado_em:new Date().toISOString(),estado:p.colar?'colar':ja?'chat':'fila',resposta:'',respondido_em:''};
  document.activeElement?.blur?.();
  const cp=p.colar?copia(cola(m)):null;if(!p.colar&&!ja)passa(levar(m),()=>grava(id,null,null,'recados'));
  grava(id,m,()=>{ok&&ok();inicio();if(!ja){const des=()=>grava(id,null,null,'recados');cp?cp.then(ok=>avisa((ok?'Copiada':'Guardada')+', mas ainda NÃO chegou ao projeto. Abra a conversa e cole.',des)):0}},'recados');if(!ja)return;
  if(dir){avisa('Enviando…');return entrega($('volta')||document.body,levar(m)+'\n\nRecado '+id+', enviado no botão da Central.').then(()=>avisa('Enviada ao Claude.')).catch(()=>grava(id,{...m,estado:'fila'},()=>passa(levar(m)),'recados'))}
  const d={label:'Resposta para '+p.nome,tipo:'resposta_da_central',recado:id,projeto:p.id,projeto_nome:p.nome,conversa:limpa(p.conversa_nome),pergunta:limpa(q?.pergunta),resposta:limpa(texto),pedido:'repassar'};
  const fim=()=>avisa('Confira o chat.'),mal=()=>{grava(id,{...m,estado:'fila'},()=>passa(levar(m)),'recados')};
  const env=()=>sala.sendToClaudeSession(d,{deliver:'userActivation' in MessageEvent.prototype?'send':'stage'});
  env().then(fim).catch(()=>modo==='available_if_opened'?sala.sendToClaudeSession(d,{deliver:'stage'}).then(fim).catch(mal):mal());
}
// voz: o mesmo ditado do chat do Claude. O app do celular não o entrega às páginas; ali o botão some e a página diz onde ele funciona
const CASA=location.origin+location.pathname;let voz='espera',alvo=null,lingua='pt';
const copiaCasa=()=>h('button',{c:'bt',type:'button',on:ev=>{const b=ev.currentTarget,ok=()=>{b.textContent='Endereço copiado. Cole no navegador.'},mal=()=>{b.replaceWith(h('p',{c:'sm',style:'user-select:all;overflow-wrap:anywhere'},CASA))};
    try{navigator.clipboard.writeText(CASA).then(ok,mal)}catch{mal()}}},'Copiar o endereço');
if(NOAPP){const n=$('noapp');n.append(h('p',{c:'sm'},'Para o toque ir direto à pergunta, abra a Central no Brave. Aqui dentro do aplicativo, ele pode pedir autorização.'),copiaCasa());n.hidden=false}
// tela cheia no navegador do celular: entra no primeiro toque num projeto, numa aba ou no fundo, e some com a barra do navegador.
// Nunca num link ou botão de ação, para não gastar o toque deles. O botão do topo liga e desliga, e a escolha fica guardada
if(false&&document.fullscreenEnabled&&matchMedia('(pointer:coarse)').matches){
  const raiz=document.documentElement,b=$('tela');let quer=true;try{quer=localStorage.getItem('central-tela')!=='nao'}catch{}
  const pinta=()=>b.setAttribute('aria-pressed',String(quer)),entra=()=>{if(!document.fullscreenElement)raiz.requestFullscreen({navigationUI:'hide'}).catch(()=>{})};
  b.hidden=false;pinta();
  b.addEventListener('click',()=>{quer=!document.fullscreenElement;try{localStorage.setItem('central-tela',quer?'sim':'nao')}catch{}pinta();quer?entra():document.exitFullscreen().catch(()=>{})});
  addEventListener('click',e=>{const x=e.target;if(!quer||!x.closest||x.closest('#tela'))return;const a=x.closest('a,button,input,textarea,select,summary,label');if(!a||a.closest('nav')||a.hasAttribute('data-p'))entra()});
}
const semMic=()=>h('div',{c:'smic',hidden:voz!=='falta'},h('p',{c:'sm'},'Este navegador não oferece o ditado. No Chrome, aqui aparece o botão Falar. O microfone do seu teclado também serve.'));
function mic(){document.querySelectorAll('.smic').forEach(x=>x.hidden=voz!=='falta');for(const i of['voz','mvoz'])if($(i))$(i).hidden=!dit}
function fala(t,n,b){
  if(!dit||!$(t))return;if(ouve!=='idle')return void dit.stop();alvo={t,n,b};
  dit.start(lingua?{language:lingua}:undefined).catch(e=>{const c=e?.code,m=$(n);
    if(c==='unavailable'&&lingua){lingua='';if(m)m.textContent='Toque em Falar mais uma vez.';return}
    if(c==='unavailable'){dit=null;voz='falta';mic();return}
    if(m&&c!=='stopped')m.textContent=c==='not_granted'?'O microfone está bloqueado para esta página. Libere em Permissões, no menu da página, e toque em Falar.':'Não consegui ouvir agora. Toque em Falar de novo.'});
}
if(window.claude?.use){setTimeout(()=>{if(voz==='espera'){voz='falta';mic()}},8000);window.claude.use('dictation').then(d=>{dit=d||null;voz=d?'tem':'falta';mic();if(!d)return;
  d.onPartial(({text})=>{const n=$(alvo?.n);if(n)n.textContent=text||'Ouvindo…'});
  d.onFinal(({text})=>{const t=$(alvo?.t);if(!t)return;t.value=(t.value+text).replace(/^\s+/,'');t.oninput?.()});
  d.onState(({state})=>{ouve=state;const b=$(alvo?.b),n=$(alvo?.n);if(b){b.textContent=state==='idle'?'Falar':'Parar de ouvir';b.classList.toggle('ouve',state!=='idle')}if(n&&state!=='idle')n.textContent=state==='listening'?'Ouvindo…':'';else if(n&&n.textContent==='Ouvindo…')n.textContent='';if(state==='idle'&&adia)inicio()});
}).catch(()=>{voz='falta';mic()})}else voz='falta';
const evento=(e,semNome)=>h('div',{c:'ev'},h('div',{c:'c'},h('span',{c:'t'+(e.tipo==='sua_vez'||e.tipo==='bloqueio'?' x':'')},TIPO[e.tipo]||'Marco'),
  semNome?h('span',{},longa(e.data)):P(e.projeto)?h('button',{on:()=>abre(e.projeto)},nome(e.projeto)):h('span',{},'Geral'),e.hora&&h('span',{c:'mut'},e.hora)),
  h('p',{},e.texto),h('p',{c:'mut sm'},'Fonte: ',link(e.fonte_url,e.fonte||'não informada'),e.confirmado===false?'. NÃO CONFIRMADO':''));
const eventos=f=>lista('historico').filter(f||(()=>1)).sort((a,b)=>((b.data||'')+(b.hora||'')).localeCompare((a.data||'')+(a.hora||'')));
function hist(){
  if(!S.historico)return;const v=$('fp').value,all=eventos(e=>!v||e.projeto===v),ds=new Map();
  for(const e of all.slice(0,nHist)){if(!ds.has(e.data))ds.set(e.data,[]);ds.get(e.data).push(e)}
  $('hist').replaceChildren(...(all.length?[...ds].map(([d,es])=>h('div',{c:'dia'},h('h2',{},longa(d)),h('div',{},es.map(e=>evento(e))))):[h('p',{c:'mut'},'Nada registrado para este projeto ainda.')]));
  $('mais').hidden=all.length<=nHist;
}
function selects(){
  if(!S.projetos)return;const o=lista('projetos').sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));
  for(const [i,t] of [['fp','Todos os projetos'],['op','Geral'],['mp','Geral']]){const s=$(i),v=s.value;s.replaceChildren(h('option',{value:''},t),...o.map(p=>h('option',{value:p.id},p.nome)));s.value=v;if(s.selectedIndex<0)s.value=''}
}
function abre(id){aberto=id;detalhe();if(!$('dlg').open)$('dlg').showModal();$('dlg').scrollTop=0}
function detalhe(){
  const p=P(aberto);if(!p)return;const lg=lista('ligacoes').filter(l=>P(l.de)&&P(l.para)&&(l.de===aberto||l.para===aberto)),ev=eventos(e=>e.projeto===aberto);
  $('dt').textContent=p.nome;$('ds').replaceChildren(seta(ritmo(p),38));
  const b=(t,x)=>x?[h('h3',{},t),h('p',{},x)]:[];
  $('dc').replaceChildren(...[
    h('p',{c:'mut',style:'padding-top:10px'},RIT[ritmo(p)]+(p.situacao==='ativo'?'':', '+(SIT[p.situacao]||'').toLowerCase())+(p.tipo==='ferramenta'?', ferramenta':'')+(p.prazo?'. '+curta(p.prazo)+', '+falta(p.prazo)+': '+(p.prazo_texto||'prazo'):'')),
    ['precisa','travado'].includes(ritmo(p))&&h('div',{c:'pede '+ritmo(p)},'Espera você: '+(p.espera_texto||''),h('div',{},h('button',{c:'bt b',on:()=>{peca=aberto;pecaAnt='';trilha=[];$('dlg').close();location.hash=hashDe(peca);inicio();setTimeout(()=>document.querySelector('.aberto')?.scrollIntoView({block:'start'}),60)}},'Responder agora'))),
    h('button',{c:'bt',style:'margin-top:14px',on:()=>{const i=aberto;$('dlg').close();$('mp').value=i;location.hash='#mensagens';setTimeout(()=>$('mt').focus(),60)}},'Mandar mensagem sobre este projeto'),
    p.agendado&&b('Por que está em pausa',(p.agendado_motivo||'O motivo ainda não apareceu na conversa do projeto.')+' '+p.agendado+'.'),b('Objetivo',p.objetivo),b('Onde está',p.agora),b('Próximo passo',p.proximo),
    h('h3',{},'Última mudança'),h('p',{},longa(p.mudou_em)+'. Fonte: ',link(p.fonte_url,p.fonte||'não informada')),
    p.confirmado===false&&h('div',{c:'duv'},'NÃO CONFIRMADO: '+(p.duvida||'')),
    p.links?.length?[h('h3',{},'Abrir'),h('div',{c:'lk'},p.links.map(l=>link(l.url,l.rotulo)))]:[],
    lg.length?[h('h3',{},'Ligações'),lg.map(l=>h('p',{},l.de===aberto?'→ '+nome(l.para)+': '+l.rotulo:'← '+nome(l.de)+': '+l.rotulo))]:[],
    h('h3',{style:'margin-bottom:8px'},'Histórico'),ev.length?ev.map(e=>evento(e,1)):h('p',{c:'mut'},'Nada registrado ainda.'),
    h('div',{c:ritmo(p)},h('button',{c:'bt vt',on:()=>volta(grupo(p),p.id)},'Fechar e voltar aos '+COR[grupo(p)]))
  ].flat(2).filter(Boolean));
}
function avisa(t,volta){const a=$('aviso');a.replaceChildren(h('span',{},t),volta?h('button',{on:()=>{a.hidden=true;volta()}},'Desfazer'):'');a.hidden=false;clearTimeout(avisa.t);avisa.t=setTimeout(()=>a.hidden=true,volta?9000:5000)}
// no app do celular a página não alcança o Claude: a mensagem vai copiada e ele a envia no chat, que atende na hora
const CHAT='https://claude.ai/messages';
function passa(x,des){const cp=copia(x);cp.then(ok=>{const a=$('aviso');a.replaceChildren(h('span',{},ok?'COPIADO. Falta enviar: abra o chat, cole e envie.':'Não consegui copiar. Escreva no chat: '+x),h('a',{id:'irchat',href:CHAT,target:'_blank',rel:'noopener',c:'bt b'},'Abrir o chat'),des?h('button',{on:()=>{a.hidden=true;des()}},'Desfazer'):'');a.hidden=false;clearTimeout(avisa.t);avisa.t=setTimeout(()=>a.hidden=true,25000)});return cp}
// leva juntas todas as respostas do projeto que ainda não saíram, para uma cópia não apagar a outra
const levar=r=>{const o=lista('recados').filter(x=>x.projeto===r.projeto&&x.pedido==='repassar'&&x.estado==='fila'&&x.id!==r.id&&x.criado_em!==r.criado_em&&!(r.pergunta&&x.pergunta===r.pergunta)).sort((a,b)=>(a.criado_em||'').localeCompare(b.criado_em||''));o.push(r);
  return'Leve agora ao projeto '+(r.projeto?nome(r.projeto):'Geral')+(o.length>1?' estas minhas respostas.':' esta minha resposta.')+o.map(x=>(x.pergunta?'\n\nPergunta: '+x.pergunta:'\n')+'\nResposta: '+x.texto).join('')};
const grava=(id,d,ok,col='objetivos')=>db?db.doc(col+'/'+id)[d?'set':'delete'](...(d?[d]:[])).then(()=>{ok&&ok();return true}).catch(()=>{avisa('Não consegui guardar. Tente de novo.');return false}):(avisa('Os dados não estão disponíveis agora.'),Promise.resolve(false));
const crua=o=>{const {id,...d}=o;return d};
function objs(){
  if(!S.objetivos||editando)return;const o=lista('objetivos').sort((a,b)=>(a.feito-b.feito)||(b.criado||'').localeCompare(a.criado||'')||(a.ordem||0)-(b.ordem||0));
  $('objs').replaceChildren(...(o.length?o.map(x=>{
    const d=h('div',{c:'obj'+(x.feito?' feito':'')});
    const ver=()=>d.replaceChildren(h('p',{c:'o'},x.texto),h('p',{c:'mut sm'},(P(x.projeto)?nome(x.projeto):'Geral')+', desde '+longa(x.criado)+(x.origem?'. '+x.origem:'')+(x.feito&&x.feito_em?'. Alcançado em '+longa(x.feito_em):'')),
      h('div',{c:'ac'},h('button',{c:'bt b',on:()=>grava(x.id,{...crua(x),feito:!x.feito,feito_em:x.feito?'':hoje()})},x.feito?'Reabrir':'Marcar como alcançado'),
      h('button',{c:'bt b',on:()=>{editando=x.id;const t=h('textarea',{id:'edita','aria-label':'Editar objetivo',maxlength:600});t.value=x.texto;const sai=()=>{editando='';objs()};
        d.replaceChildren(t,h('div',{c:'ac'},h('button',{c:'bt f',on:()=>{const v=t.value.trim();if(!v)return t.focus();grava(x.id,{...crua(x),texto:v}).then(ok=>ok&&sai())}},'Guardar'),h('button',{c:'bt',on:sai},'Cancelar')));t.focus()}},'Editar'),
      h('button',{c:'bt b',on:()=>grava(x.id,null,()=>avisa('Objetivo apagado.',()=>grava(x.id,crua(x))))},'Apagar')));
    ver();return d}):[h('p',{c:'mut'},'Nenhum objetivo ainda. Escreva o primeiro aí em cima.')]));
}
$('novo').onsubmit=e=>{e.preventDefault();const t=$('ot').value.trim();if(!t)return $('ot').focus();const id='o-'+Date.now().toString(36);$('os').disabled=true;
  grava(id,{texto:t,projeto:$('op').value,criado:hoje(),feito:false,feito_em:'',ordem:Math.floor(Date.now()/1000),origem:'Escrito por você aqui'}).then(ok=>{$('os').disabled=false;if(ok){$('ot').value='';avisa('Objetivo guardado.')}})};
// mensagens: ficam na fila (recados) até o Claude ler; ele escreve estado e resposta
const quando=s=>{const d=new Date(s||'');return isNaN(d)?'':d.toLocaleDateString('pt-BR',{day:'numeric',month:'long'})+', às '+d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})};
function recs(){
  if(!S.recados)return;const o=lista('recados').sort((a,b)=>(b.criado_em||'').localeCompare(a.criado_em||''));
  $('recs').replaceChildren(...(o.length?o.map(x=>h('div',{c:'obj'},h('div',{c:'ev',style:'padding:0'},h('div',{c:'c'},selo(x),h('span',{},P(x.projeto)?nome(x.projeto):'Geral'),h('span',{c:'mut'},quando(x.criado_em)))),
    h('p',{style:'margin-top:6px;white-space:pre-wrap;overflow-wrap:anywhere'},x.texto),h('p',{c:'mut sm'},(x.pergunta?'Pergunta: '+x.pergunta+' ':'')+(x.pedido==='repassar'?REC[est(x)][2]||'Para levar ao projeto.':'Para atualizar a Central.')),
    x.resposta&&h('div',{c:'resp'},h('p',{},x.resposta),h('p',{c:'mut sm'},'Claude'+(x.respondido_em?', '+quando(x.respondido_em):''))),
    h('div',{c:'ac'},est(x)==='chat'&&h('button',{c:'bt b',on:()=>grava(x.id,{...crua(x),estado:'fila'},()=>passa(x.pedido==='repassar'?levar(x):'Registre agora na Central: '+x.texto),'recados')},'Copiar e abrir o chat'),
      h('button',{c:'bt b',on:()=>grava(x.id,null,()=>avisa('Mensagem apagada.',()=>grava(x.id,crua(x),null,'recados')),'recados')},'Apagar')))):[h('p',{c:'mut'},'Nenhuma mensagem ainda.')]));
}
const monta=e=>({projeto:$('mp').value,texto:$('mt').value.trim(),pedido:document.querySelector('[name=mq]:checked').value,criado_em:new Date().toISOString(),estado:e,resposta:'',respondido_em:''});
const guarda=(m,av)=>{$('ms').disabled=true;return grava('r-'+Date.now().toString(36),m,null,'recados').then(ok=>{$('ms').disabled=false;if(ok){$('mt').value='';av&&avisa(av)}return ok})};
$('mnovo').onsubmit=e=>{e.preventDefault();const m=monta('fila');if(!m.texto)return $('mt').focus();const rg=m.pedido==='registrar',jm=rg||!P(m.projeto)?.colar;const tx=rg?'Registre agora na Central'+(m.projeto?', no projeto '+nome(m.projeto):'')+': '+m.texto:levar(m);if(jm&&direto()){m.estado='chat';entrega($('ms'),tx).then(()=>avisa('Enviada ao Claude.')).catch(()=>passa(tx))}else if(jm)passa(tx);guarda(m,jm?'':m.pedido==='repassar'?'Guardada. FALTA COLAR na conversa do projeto.':'')};
if(window.claude?.use)window.claude.use('room').then(async room=>{
  sala=room;const b=$('magora'),ve=async()=>{const a=modo;modo=await room?.canSendToClaudeSession?.().catch(()=>'off')||'off';b.hidden=!pega();if(a!==modo)inicio()};await ve();addEventListener('hashchange',ve);document.addEventListener('visibilitychange',()=>document.hidden||ve());
  const deliver='userActivation' in MessageEvent.prototype?'send':'stage';
  b.onclick=()=>{const m=monta('chat');if(!m.texto)return $('mt').focus();const limpo=m.texto.replace(/\p{Cf}/gu,'').slice(0,1500);
    room.sendToClaudeSession({label:'Mensagem da Central: '+(m.projeto?nome(m.projeto):'Geral'),projeto:m.projeto||'geral',texto:limpo,pedido:m.pedido},{deliver}).then(()=>guarda(m,'Confira o chat.')).catch(()=>avisa('Pode não ter chegado ao Claude. Use Enviar.'))};
}).catch(()=>{});
// circuito: fundo, fios e setas são UMA rede e UM relógio. A cada volta sai um sinal do logotipo; ele se divide em cada ramo e percorre todas as linhas na mesma velocidade.
// Nas setas que giram, entra quando a cauda passa pelo fio, corre até a ponta e sai pela trilha da direita
const rede=(()=>{
  try{localStorage.removeItem('central-anim')}catch{}
  const NS='http://www.w3.org/2000/svg',G=12,V=128,T=3.5,VT=T*150/360,Q=84,RC=34.5,F=$('fundo'),K=$('sinal'),VD=[0,230,118],COR={anda:VD,precisa:[255,201,60],travado:[255,77,87],inativo:[124,143,135],arquivado:[84,100,93],plugins:[124,143,135]},FIO={anda:'#0f6b45',precisa:'#7d5f14',travado:'#7a2630',inativo:'#34463f',arquivado:'#27352f',plugins:'#34463f'},BASE='#174a35';
  let L=[],S1=[],W=0,H=0,q=1,anc=0,alt=0,id=0,ult=0,ped=0,lento=0,conta=0;
  const med=p=>{const a=[0];for(let i=1;i<p.length;i++)a.push(a[i-1]+Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]));return a};
  const onde=(l,[x,y])=>{let m=1e9,d=0;for(let i=1;i<l.p.length;i++){const [a,b]=l.p[i-1],[c,e]=l.p[i],t=l.ac[i]-l.ac[i-1]||1,u=Math.max(0,Math.min(1,((x-a)*(c-a)+(y-b)*(e-b))/t/t)),k=Math.hypot(a+(c-a)*u-x,b+(e-b)*u-y);if(k<m){m=k;d=l.ac[i-1]+u*t}}return d};
  const poe=(p,o={})=>{const l={p,ac:med(p),pai:o.pai||null,k:o.k||'',filhos:0,fim:o.fim!==false};l.t=l.ac.at(-1);if(l.pai){l.em=onde(l.pai,p[0]);l.pai.filhos++}L.push(l);return l};
  const sorte=n=>()=>{n=(n+0x6D2B79F5)|0;let t=Math.imul(n^n>>>15,1|n);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
  function pulsa(){
    ped=0;for(const g of S1)for(const a of g.st)a.an?.cancel();const sy=scrollY,ret=e=>{const r=e.getBoundingClientRect();return{x:r.left,y:r.top+sy,w:r.width,h:r.height,r:r.right,b:r.bottom+sy}};
    W=document.documentElement.clientWidth;H=F.clientHeight;if(!W||!H)return;
    const C=Math.ceil(W/G)+1,N=Math.ceil(H/G)+1,duro=new Uint8Array(C*N),mole=new Uint8Array(C*N);L=[];S1=[];
    const tapa=(x,y,r,b)=>{for(let j=Math.max(0,Math.ceil(y/G));j<=Math.min(N-1,Math.floor(b/G));j++)for(let i=Math.max(0,Math.ceil(x/G));i<=Math.min(C-1,Math.floor(r/G));i++)duro[j*C+i]=1};
    const risco=(p,a,b)=>{for(let i=1;i<p.length;i++){const [x,y]=p[i-1],[z,w]=p[i],n=Math.max(1,Math.ceil(Math.hypot(z-x,w-y)/5));for(let u=0;u<=n;u++){const X=x+(z-x)*u/n,Y=y+(w-y)*u/n;for(let j=Math.max(0,Math.ceil((Y-b)/G));j<=Math.min(N-1,Math.floor((Y+b)/G));j++)for(let k=Math.max(0,Math.ceil((X-b)/G));k<=Math.min(C-1,Math.floor((X+b)/G));k++){const c=j*C+k;mole[c]=1;if(Math.abs(X-k*G)<=a&&Math.abs(Y-j*G)<=a)duro[c]=1}}}};
    // nada passa por baixo de texto, botão ou círculo
    const rg=document.createRange(),sec=document.querySelector('main>section:not([hidden])');
    for(const e of document.querySelectorAll('header h1,#vivo,#conf,nav a,header button,#fora'))e.tagName==='BUTTON'||e.tagName==='A'?(r=>tapa(r.x-5,r.y,r.r+5,r.b))(ret(e)):(rg.selectNodeContents(e),[...rg.getClientRects()].forEach(r=>tapa(r.left-6,r.top+sy-3,r.right+6,r.bottom+sy+3)));
    if(sec)for(const e of sec.querySelectorAll('.nm,.ag,.vazio,.aberto,.card,.ev,.obj,.grupo>h2,p,label,textarea,select,button,h3,legend,#faixas span,#faixas div')){if(/^(SPAN|DIV)$/.test(e.tagName)&&!e.matches('.nm,.ag,.aberto,.ev,.obj,.card')&&![...e.childNodes].some(n=>n.nodeType===3&&n.data.trim()))continue;if(e.classList.contains('peca')||e.classList.contains('tab')||!e.classList.contains('aberto')&&e.parentNode.closest('.aberto,.card,.obj'))continue;if(e.tagName==='H2'){const r=ret(e);tapa(r.x-3,r.y,r.x+22,r.b-6)}const caixa=/TEXTAREA|SELECT|BUTTON/.test(e.tagName)||e.matches('.aberto,.card,.obj');
      if(caixa){const r=ret(e);r.w&&tapa(r.x-6,r.y-6,r.r+6,r.b+6)}else{rg.selectNodeContents(e);for(const r of rg.getClientRects())r.width&&tapa(r.left-7,r.top+sy-4,r.right+7,r.bottom+sy+4)}}
    const lo=ret($('logo')),nx=ret(document.querySelector('nav')),X=Math.round(nx.x-9)+.5,ly=Math.round(lo.y+lo.h/2)+.5,gs=[...(sec?.querySelectorAll('.grupo')||[])].map(g=>{const k=g.classList[1],h=ret(g.querySelector('h2')),fl=new Map();
      g.querySelectorAll('.peca>.anel').forEach(a=>{const r=ret(a),y=Math.round(r.y);fl.has(y)||fl.set(y,[]);const pc=ret(a.parentNode);fl.get(y).push({x:Math.round(r.x+r.w/2)+.5,y:r.y+r.h/2,R:r.w*.36,g:a.querySelector('.g'),pr:pc.r,pb:pc.b})});return{k,h,fl:[...fl].sort((a,b)=>a[0]-b[0]).map(v=>v[1])}});
    const barra=v=>Math.round(v[0].y-36-20)+.5,fimY=gs.length?Math.max(...gs.map(g=>g.fl.length?barra(g.fl.at(-1))-8:g.h.b-8)):H-30;
    const tronco=poe([[lo.x+lo.w*.06,ly],[X+6,ly],[X,ly+6],[X,fimY]],{k:'base',fim:!gs.length});
    for(const g of gs){const gira=g.k==='anda'||g.k==='precisa',ry=Math.round(g.h.b)-.5,o={k:g.k};
      poe([[X,ry-7],[X+7,ry],[nx.r,ry]],{...o,pai:tronco,fim:false});const st=[];
      for(const v of g.fl){const by=barra(v),u=v.at(-1),fy=a=>g.k==='travado'?by+13:a.y-RC,bus=poe([[X,by-8],[X+8,by],[u.x-9,by],[u.x,by+9],[u.x,fy(u)]],{...o,pai:tronco,fim:g.k==='travado'});
        for(const a of v){const l=a===u?bus:poe([[a.x-9,by],[a.x,by+9],[a.x,fy(a)]],{...o,pai:bus,fim:g.k==='travado'});tapa(a.x-RC-8,a.y-RC-8,a.x+RC+8,a.y+RC+8);
          if(gira&&a.g){const gx=Math.round(a.pr+3)+.5,pb=Math.max(...v.map(z=>z.pb));a.sai=poe([[a.x+RC,a.y],[gx-7,a.y],[gx,a.y+7],[gx,Math.round(pb-2)]],{...o,pai:l,fim:true});a.sai.em=l.t+2*(RC-a.R)+VT*V;a.l=l;st.push(a)}}}
      if(st.length)S1.push({...g,st})}
    for(const l of L)risco(l.p,7,15);
    // o fundo brota da própria rede, em passos de 45 graus, e só ocupa o que está vazio
    const D=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]],livre=(x,y,m)=>x>0&&y>0&&x<C-1&&y<N-1&&!duro[y*C+x]&&(m||!mole[y*C+x]),chips=[],bate=(p,pai)=>{for(let i=1;i<p.length;i++){const [a,b]=p[i-1],[c,e]=p[i];for(const l of L){if(l===pai)continue;for(let j=1;j<l.p.length;j++){const [m,n]=l.p[j-1],[o,r]=l.p[j],z=(c-a)*(r-n)-(e-b)*(o-m);if(!z)continue;const u=((m-a)*(r-n)-(n-b)*(o-m))/z,v=((m-a)*(e-b)-(n-b)*(c-a))/z;if(u>-.01&&u<1.01&&v>-.01&&v<1.01)return true}}}return false},passo=new Set(),laco=(x,y,d)=>D[d][0]*D[d][1]?Math.min(x,x+D[d][0])+','+Math.min(y,y+D[d][1])+(D[d][0]===D[d][1]?'a':'b'):'',cruza=(x,y,d)=>{const s=laco(x,y,d);return s&&passo.has(s.slice(0,-1)+(s.endsWith('a')?'b':'a'))};
    for(let i=0;i<L.length&&L.length<1100;i++){const l=L[i];
      for(let j=1;j<l.p.length;j++){const [x1,y1]=l.p[j-1],[x2,y2]=l.p[j],hz=Math.abs(y1-y2)<.6,vt=Math.abs(x1-x2)<.6;if(!hz&&!vt||Math.hypot(x2-x1,y2-y1)<18)continue;
        const a0=hz?Math.min(x1,x2):Math.min(y1,y2),a1=hz?Math.max(x1,x2):Math.max(y1,y2),fixo=hz?y1:x1,uso=[],[fx,fy]=l.p.at(-1);
        for(let n=Math.ceil(a0/G);n*G<=a1;n++)for(const s of[-1,1]){const R=sorte((n*7349)^(Math.round(fixo)*9151)^(s*31)^(hz?5:11));R();if(R()>.34)continue;
          const m=s<0?Math.floor((fixo-7)/G):Math.ceil((fixo+7)/G),dd=Math.abs(m*G-fixo),w=R()<.5?-1:1,ini=n*G-w*dd;if(ini<a0+3||ini>a1-3||l.fim&&Math.hypot((hz?ini:fixo)-fx,(hz?fixo:ini)-fy)<18||uso.some(v=>Math.abs(v-ini)<20))continue;
          let x=hz?n:m,y=hz?m:n;if(!livre(x,y,1))continue;let d=D.findIndex(v=>hz?v[0]===w&&v[1]===s:v[0]===s&&v[1]===w);
          const p=[hz?[ini,fixo]:[fixo,ini],[x*G,y*G]],usa=[];let cel=0,pare=0;const o1=laco(x-D[d][0],y-D[d][1],d);if(cruza(x-D[d][0],y-D[d][1],d))continue;usa.push(o1);d=(d+(R()<.5?1:7))%8;
          for(let e=0;e<2+R()*3&&!pare;e++){const c=d%2?1+Math.floor(R()*2):3+Math.floor(R()*8);let u=0;for(;u<c;u++){const X=x+D[d][0],Y=y+D[d][1];if(!livre(X,Y,cel<2)||cruza(x,y,d)){pare=1;break}usa.push(laco(x,y,d));x=X;y=Y;cel++}if(u)p.push([x*G,y*G]);if(d%2&&pare&&u)break;d=(d+(R()<.5?1:7))%8}
          if(cel<4||bate(p,l))continue;uso.push(ini);usa.forEach(s=>s&&passo.add(s));let chip=0;const [ax,ay]=p.at(-2),[bx,by]=p.at(-1);
          if(Math.abs(ax-bx)<1&&by>ay&&R()<.45){let ok=1;for(let u=-3;u<=3;u++)for(let v=1;v<=5;v++)if(!livre(x+u,y+v,0))ok=0;if(ok){chip=1;chips.push([bx-26,by+5,52,34]);tapa(bx-32,by,bx+32,by+46)}}
          const f=poe(p,{k:'',pai:l,fim:!chip});f.cor=l.k==='precisa'||l.cor===COR.precisa?COR.precisa:VD;risco(p,5,15)}}}
    // desenho parado, uma vez só
    const m={},via={},ds=p=>'M'+p.map(c=>c.map(v=>+v.toFixed(1)).join(' ')).join('L');for(const l of L){const c=l.k&&l.k!=='base'?FIO[l.k]:BASE;m[c]=(m[c]||'')+ds(l.p);if(l.fim){const [x,y]=l.p.at(-1);via[c]=(via[c]||'')+`M${(x-2.6).toFixed(1)} ${y.toFixed(1)}a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0-5.2 0`}}
    const g=document.createElementNS(NS,'svg'),cam=(d,c,f)=>{const e=document.createElementNS(NS,'path');e.setAttribute('d',d);e.style.stroke=c;if(f)e.style.fill=f;g.append(e)};
    cam(m[BASE]||'',BASE);for(const c in m)if(c!==BASE)cam(m[c],c);for(const c in via)cam(via[c],c,'#050807');
    if(chips.length)cam(chips.map(([x,y,w,h])=>`M${x} ${y}h${w}v${h}h${-w}z`+[0,1,2,3,4].map(i=>`M${x+6+i*10} ${y}v-5M${x+6+i*10} ${y+h}v5`).join('')).join(''),BASE,'#07100c');
    F.replaceChildren(g);
    // relógio: d = distância de cada linha até o logotipo. Pais vêm sempre antes dos filhos
    for(const l of L){l.d=l.pai?l.pai.d+l.em:0;l.c=(l.k&&l.k!=='base'?COR[l.k]:l.cor||VD).join();l.y0=Math.min(...l.p.map(v=>v[1]));l.y1=Math.max(...l.p.map(v=>v[1]))}
    for(const g of S1)for(const a of g.st){a.s=a.l.d+a.l.t+RC-a.R;a.an=a.g.animate([{transform:'rotate(0deg)'},{transform:'rotate(360deg)'}],{duration:T*1000,iterations:Infinity});a.an.startTime=((a.s/V+52/360*T)%T-T)*1000}
    alt=Math.min(H,innerHeight+400);q=Math.min(devicePixelRatio||1,2,Math.sqrt(7e6/(W*alt)));K.width=W*q;K.height=alt*q;K.style.width=W+'px';K.style.height=alt+'px';anc=-1e6;
  }
  const trecho=(k,r,a,b)=>{let i=1;while(i<r.ac.length-1&&r.ac[i]<=a)i++;const P=(d,i)=>{const u=(d-r.ac[i-1])/(r.ac[i]-r.ac[i-1]||1);return[r.p[i-1][0]+(r.p[i][0]-r.p[i-1][0])*u,r.p[i-1][1]+(r.p[i][1]-r.p[i-1][1])*u]};k.moveTo(...P(a,i));while(i<r.ac.length-1&&r.ac[i]<b)k.lineTo(...r.p[i++]);k.lineTo(...P(b,i))};
  // um sinal: cabeça clara e rastro que some, só dentro da linha
  const pulso=(k,l,s)=>{const F0=l.k?7:5,z=(Q-12)/(F0-1);for(let b=0;b<F0;b++){const e=Math.min(l.t,b?s-12-(b-1)*z:s),a=Math.max(0,s-12-b*z);if(e<=a)continue;const al=1-b/F0;k.beginPath();trecho(k,l,a,e);if(l.k){k.strokeStyle=`rgba(${l.c},${(al*.2).toFixed(3)})`;k.lineWidth=5;k.stroke()}k.strokeStyle=b?`rgba(${l.c},${(al*(l.k?1:.8)).toFixed(3)})`:'#effff6';k.lineWidth=1.6;k.stroke()}};
  const quadro=h=>{id=requestAnimationFrame(quadro);if(lento&&h-ult<30)return;
    // aparelho que não acompanha 60 quadros passa a 30
    if(!lento&&ult&&h-ult>24&&h-ult<200){if(++conta>40)lento=1}else if(conta>0)conta-=.5;
    const t=h/1000,k=K.getContext('2d');ult=h;
    const alvo=Math.max(0,Math.min(H-alt,scrollY-200));if(Math.abs(alvo-anc)>110||anc<0){anc=alvo;K.style.transform=`translateY(${anc}px)`}
    k.setTransform(q,0,0,q,0,-anc*q);k.clearRect(0,anc,W,alt);k.lineCap='butt';k.lineJoin='round';
    const v0=scrollY-40,v1=scrollY+innerHeight+40;
    for(const l of L){if(l.y1<v0||l.y0>v1)continue;
      for(let s=((t*V-l.d)%(T*V)+T*V)%(T*V);s<l.t+Q;s+=T*V){pulso(k,l,s);
        if(s>l.t&&l.fim&&!l.filhos){const u=1-(s-l.t)/Q,[x,y]=l.p.at(-1);k.strokeStyle=`rgba(${l.c},${(u*.7).toFixed(3)})`;k.lineWidth=1.3;k.beginPath();k.arc(x,y,2.6+(1-u)*5,0,7);k.stroke()}}}
    for(const g of S1)for(const a of g.st){if(a.y<v0||a.y>v1)continue;const c=COR[g.k].join(),x=((t-a.s/V)%T+T)%T;if(x>VT+.4)continue;
      const u=Math.min(1,x/VT),gi=-52+360*x/T,fim=-38+u*300,ap=x>VT?1-(x-VT)/.4:1;for(let b=0;b<6;b++){const e=fim-b*13,i=Math.max(-38,e-13);if(e<=i)continue;const al=(1-b/6)*ap,A=(i+gi)*Math.PI/180,B=(e+gi)*Math.PI/180;k.beginPath();k.arc(a.x,a.y,a.R,A,B);k.strokeStyle=`rgba(${c},${(al*.25).toFixed(3)})`;k.lineWidth=5.5;k.stroke();k.strokeStyle=`rgba(239,255,246,${al.toFixed(3)})`;k.lineWidth=1.7;k.stroke()}}
  };
  const roda=()=>{cancelAnimationFrame(id);if(!document.hidden){ult=0;id=requestAnimationFrame(quadro)}},pede=()=>{if(!ped)ped=requestAnimationFrame(monta)};
  new ResizeObserver(pede).observe(F);document.fonts?.ready.then(pede);document.addEventListener('visibilitychange',roda);let la=innerHeight;addEventListener('resize',()=>{if(Math.abs(innerHeight-la)>120){la=innerHeight;pede()}});roda();
  F.ver=()=>({L,S1,V,T,Q,RC});F.pede=pede;return{pede};
})();
$('fp').onchange=()=>{nHist=40;hist()};$('mais').onclick=()=>{nHist+=40;hist()};
$('msm').replaceWith(semMic());$('mvoz').onclick=()=>fala('mt','mparc','mvoz');$('fecha').onclick=()=>$('dlg').close();$('dlg').onclick=e=>{if(e.target===$('dlg'))$('dlg').close()};$('dlg').onclose=()=>aberto='';
function rota(){const v=vista();for(const k of['inicio','mapa','historico','objetivos','mensagens'])$('v-'+k).hidden=k!==v;document.querySelectorAll('nav a').forEach(a=>a.hash==='#'+v?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));if(v==='mapa')risca();rede.pede()}
// voltar leva ao grupo de onde ele abriu a pasta
addEventListener('hashchange',()=>{const u=location.hash||'#inicio',z=trilha.at(-1)?.h===u&&!noInicio?trilha.pop().k:'';noInicio=false;if(u==='#inicio')trilha=[];if(vista()==='inicio')inicio();rota();if(z&&document.querySelector('.grupo.'+z))sobe(z);else if(!subindo)scrollTo(0,0)});let noInicio=false;document.querySelector('nav a[href="#inicio"]').addEventListener('click',()=>{subindo=0;noInicio=location.hash!=='#inicio'&&location.hash!==''});rota();
const roR=new ResizeObserver(()=>risca());roR.observe($('faixas'));document.fonts?.ready.then(risca);
let geral='';const tempo=setTimeout(()=>{geral='Os dados ainda não chegaram. Se esta página não abrir em instantes, confira a internet.';conf()},10000);
function conf(){const c=S.config?.geral?.conferido_em,d=c&&new Date(c);$('conf').textContent=geral||(d&&!isNaN(d)?'Conferido em '+d.toLocaleDateString('pt-BR',{day:'numeric',month:'long'})+', às '+d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})+'. Toque num projeto para ver o que falta.':'Abrindo os dados…');$('fora').textContent=S.config?.geral?.fora||'';const q=S.config?.geral?.horarios;$('mquando').textContent=q?'O Claude lê a fila '+q+'.':''}
const pinta={projetos(){selects();inicio();mapa();hist();objs();recs();if(aberto)detalhe()},ligacoes(){inicio();mapa();if(aberto)detalhe()},historico(){hist();if(aberto)detalhe()},objetivos:objs,recados(){recs();inicio()},pedidos(){if(S.projetos)pinta.projetos()},config(){conf();inicio();mapa()}};
setInterval(()=>{if(document.hidden)return;if(novas())pinta.projetos();else document.querySelectorAll('[data-ha]').forEach(e=>{const x=ha(+e.dataset.ha);if(e.textContent!==x)e.textContent=x})},20000);
const usa=window.claude?.use?window.claude.use('db'):Promise.resolve(null);
usa.then(d=>{db=d;if(!d){clearTimeout(tempo);geral='Entre na sua conta do Claude para ver os dados.';return conf()}
  for(const c in S)d.collection(c).limit(1000).onSnapshot(q=>{const o={};q.docs.forEach(x=>o[x.id]=x.data());if(c==='projetos')CRU=o;S[c]=o;if(c==='projetos'||c==='pedidos')novas();if(!q.metadata?.fromCache){clearTimeout(tempo);geral=''}conf();pinta[c]()},()=>{clearTimeout(tempo);geral='Não consegui ler os dados agora. Abra a página de novo daqui a pouco.';conf()});
}).catch(()=>{geral='Não consegui abrir os dados.';conf()});
// guarda o rascunho do objetivo quando sai uma versão nova da página
const hot=window.claude?.hot;hot?.snapshot?.(()=>({t:$('ot').value,f:filtro,m:$('mt').value,r:rasc,p:peca}));hot?.ready?.(d=>{if(d?.t)$('ot').value=d.t;if(d?.m)$('mt').value=d.m;if(d?.r){rasc=d.r;peca=d.p||'';inicio()}if(d?.f){filtro=d.f;mapa()}});
}

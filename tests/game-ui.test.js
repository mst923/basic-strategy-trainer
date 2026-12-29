const fs=require('fs'),vm=require('vm');
const html=fs.readFileSync('/home/hatch/workspace/basic-strategy-pwa/game/index.html','utf8');
const script=html.slice(html.indexOf('<script>')+8,html.indexOf('</script>'));
class El{
 constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.style={};this._html='';this.textContent='';this.className='';this.disabled=false;this.listeners={};}
 set innerHTML(v){this._html=v;if(v==='')this.children=[];}
 get innerHTML(){return this._html;}
 appendChild(c){this.children.push(c);return c;}
 setAttribute(){}
 addEventListener(ev,fn){(this.listeners[ev]=this.listeners[ev]||[]).push(fn);}
 click(){if(this.disabled)return;(this.listeners.click||[]).forEach(f=>f());}
}
const ids={};['bank','betTotal','acc','dealerCards','dealerHand','playerHands','verdict','why','dealBtn','clearBtn','resetBtn','offDot','offStatus']
 .forEach(id=>ids[id]=new El('div'));
const chips=[10000,50000,100000,500000,1000000].map(v=>{const e=new El('button');e.dataset.chip=String(v);return e;});
const acts=['H','S','D','P'].map(a=>{const e=new El('button');e.dataset.a=a;return e;});
const store={};
const ctx={
 console, Math, JSON, Number, String,
 document:{
  getElementById:id=>ids[id],
  createElement:t=>new El(t),
  querySelectorAll:sel=>sel==='.chipbtn'?chips:sel==='.act'?acts:[],
  addEventListener:()=>{}
 },
 localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>{store[k]=v;}},
 navigator:{}, location:{protocol:'https:'}
};
vm.createContext(ctx);
vm.runInContext(script,ctx);
function assert(c,m){if(!c){console.error('ASSERT FAIL',m);process.exit(1);}}
assert(ids.bank.textContent==='400,000','initial bank '+ids.bank.textContent);
// minimum bet: 10,000 alone cannot deal; 30,000 can
chips[0].click();
assert(ids.betTotal.textContent==='10,000'&&ids.dealBtn.disabled,'below min bet deal disabled');
assert(ids.why.innerHTML.includes('あと 20,000ウォン'),'below min bet hint shows shortfall: '+ids.why.innerHTML);
ids.dealBtn.click();
assert(ids.dealBtn.textContent==='ゲーム開始','below min bet no game started');
chips[0].click();chips[0].click();
assert(ids.betTotal.textContent==='30,000'&&!ids.dealBtn.disabled,'min bet reached deal enabled');
ids.clearBtn.click();
assert(ids.betTotal.textContent==='0'&&ids.bank.textContent==='400,000','clear refunds');
// bet 100, deal, play with stand/hit until done, repeat 50 games, bank never NaN/negative-ish
let gamesDone=0;
for(let g=0;g<50;g++){
  if(ids.dealBtn.textContent==='次のゲーム')ids.dealBtn.click();
  // ensure a bet exists; if betTotal 0 click 25 chip
  if(ids.betTotal.textContent==='0')chips[1].click(); // 50,000
  assert(ids.betTotal.textContent!=='0','bet placed game '+g);
  ids.dealBtn.click();
  let guard=0;
  while(ids.dealBtn.textContent!=='次のゲーム'&&guard++<30){
    const h=acts[0],s=acts[1];
    if(!s.disabled)s.click();else if(!h.disabled)h.click();else break;
  }
  assert(ids.dealBtn.textContent==='次のゲーム','game finished '+g+' verdict='+ids.verdict.textContent);
  const bank=Number(ids.bank.textContent.replace(/,/g,''));
  assert(isFinite(bank)&&bank>=0,'bank sane '+bank);
  gamesDone++;
  if(bank<30000){ids.resetBtn.click();}
}
console.log('DOM stub: played',gamesDone,'games, final bank',ids.bank.textContent,'acc',ids.acc.textContent,'saved',store['bj-game']);
// --- stacked-shoe UI test: split + double + settle accounting ---
ids.resetBtn.click();
assert(ids.bank.textContent==='400,000','reset bank');
chips[2].click(); // bet 100,000
assert(ids.bank.textContent==='300,000'&&ids.betTotal.textContent==='100,000','bet deducted once: '+ids.bank.textContent+'/'+ids.betTotal.textContent);
const C=r=>({rank:r,suit:'♠'});
// draw order (pop from end): P8, D6, P8, D10 | split: h+3, second+10 | double h+10 | dealer 16+9 bust
ctx.shoe=Array.from({length:60},()=>C('2')).concat([C('9'),C('10'),C('10'),C('3'),C('10'),C('8'),C('6'),C('8')]);
ids.dealBtn.click();
assert(ids.bank.textContent==='300,000','no double deduction on deal: '+ids.bank.textContent);
acts[3].click(); // SPLIT (correct vs 6)
assert(ids.bank.textContent==='200,000','split stakes second 100,000: '+ids.bank.textContent);
acts[2].click(); // DOUBLE on 11 (correct)
assert(ids.bank.textContent==='100,000','double stakes: '+ids.bank.textContent);
acts[1].click(); // STAND on 18
// dealer 6+10=16 draws 9 -> bust. Hands: 21 bet200,000 win +200,000, 18 bet100,000 win +100,000.
// bank: 100,000 + 400,000 + 200,000 = 700,000, then next bet 100,000 prefilled -> 600,000
console.log('after settle bank',ids.bank.textContent,'verdict',ids.verdict.textContent);
assert(ids.bank.textContent==='600,000','settle accounting: '+ids.bank.textContent);
assert(ids.verdict.textContent.includes('300,000'),'net +300,000 verdict: '+ids.verdict.textContent);
// wrong-action message: deal again with stacked shoe, hit hard 14 vs 5 (correct: stand)
ids.dealBtn.click(); // 次のゲーム -> bet phase, bet 100,000 held
ctx.shoe=Array.from({length:60},()=>C('2')).concat([C('10'),C('9'),C('2'),C('5'),C('5'),C('5'),C('9')]); // P9,D5,P5,D2 | hit +2=16 | stand, dealer 7+10=17
ids.dealBtn.click();
acts[0].click(); // HIT 14 vs 5 = wrong
console.log('wrong-action verdict:',ids.verdict.textContent);
assert(ids.verdict.textContent.includes('スタンド'),'advice shown');
acts[1].click();
console.log('stacked-shoe split/double/settle/advice checks passed, bank',ids.bank.textContent);

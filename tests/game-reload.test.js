// 回帰テスト: リロードを繰り返しても持ちチップ＋賭け金の合計が減らないこと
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
// 同じ localStorage(store) でページを開き直す = リロードの再現
function openPage(store){
 const ids={};['bank','betTotal','acc','dealerCards','dealerHand','playerHands','verdict','why','dealBtn','clearBtn','resetBtn','offDot','offStatus']
  .forEach(id=>ids[id]=new El('div'));
 const chips=[10000,50000,100000,500000,1000000].map(v=>{const e=new El('button');e.dataset.chip=String(v);return e;});
 const acts=['H','S','D','P'].map(a=>{const e=new El('button');e.dataset.a=a;return e;});
 const ctx={
  console, Math, JSON, Number, String,
  document:{
   getElementById:id=>ids[id],
   createElement:t=>new El(t),
   querySelectorAll:sel=>sel==='.chipbtn'?chips:sel==='.act'?acts:[],
   addEventListener:()=>{}
  },
  localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>{store[k]=v;}},
  navigator:{}, location:{protocol:'https:'}, performance:{now:()=>1000}
 };
 vm.createContext(ctx);
 vm.runInContext(script,ctx);
 const num=id=>Number(ids[id].textContent.replace(/,/g,''));
 return {ids,chips,acts,ctx,bank:()=>num('bank'),bet:()=>num('betTotal'),total:()=>num('bank')+num('betTotal')};
}
function assert(c,m){if(!c){console.error('ASSERT FAIL',m);process.exit(1);}}

// 1. 賭けてからリロードを繰り返しても減らない
{
 const store={};
 let p=openPage(store);
 assert(p.bank()===400000&&p.bet()===0,'fresh start');
 p.chips[1].click(); // 50,000 賭ける
 assert(p.bank()===350000&&p.bet()===50000&&p.total()===400000,'after bet');
 for(let i=0;i<5;i++){
  p=openPage(store); // リロード
  assert(p.total()===400000,'reload '+(i+1)+' total unchanged: bank='+p.bank()+' bet='+p.bet());
  assert(p.bank()===350000&&p.bet()===50000,'reload '+(i+1)+' bank/bet restored');
 }
 console.log('reload after bet: total stable at 400,000 over 5 reloads');
}
// 2. ミニマム未満の賭け金でもリロードで減らない
{
 const store={};
 let p=openPage(store);
 p.chips[0].click(); // 10,000
 for(let i=0;i<3;i++){ p=openPage(store); assert(p.total()===400000&&p.bet()===10000,'below-min reload '+(i+1)); }
 console.log('reload below min bet: total stable');
}
// 3. 精算後（次の賭け金が自動で用意された状態）でリロードしても減らない
{
 const store={};
 let p=openPage(store);
 p.chips[2].click(); // 100,000
 const C=r=>({rank:r,suit:'♠'});
 // P10,D9,P9,D7 -> 19 vs 16, stand, dealer draws 10 bust -> +100,000
 p.ctx.shoe=Array.from({length:60},()=>C('2')).concat([C('10'),C('7'),C('9'),C('9'),C('10')]);
 p.ids.dealBtn.click();
 p.acts[1].click(); // STAND
 assert(p.ids.dealBtn.textContent==='次のゲーム','settled');
 const total=p.total();
 assert(total===500000,'after win total 500,000: bank='+p.bank()+' bet='+p.bet());
 for(let i=0;i<5;i++){
  p=openPage(store);
  assert(p.total()===total,'post-settle reload '+(i+1)+' total unchanged: bank='+p.bank()+' bet='+p.bet());
 }
 console.log('reload after settle: total stable at 500,000 over 5 reloads');
}
// 4. プレイ中（賭け金が手に乗った状態）でリロードしても合計が減らない
{
 const store={};
 let p=openPage(store);
 p.chips[2].click(); // 100,000
 const C=r=>({rank:r,suit:'♠'});
 p.ctx.shoe=Array.from({length:60},()=>C('2')).concat([C('7'),C('9'),C('5'),C('10')]); // P10,D5,P9,D7
 p.ids.dealBtn.click();
 assert(p.bank()===300000,'mid-play bank');
 for(let i=0;i<3;i++){
  p=openPage(store);
  assert(p.total()===400000,'mid-play reload '+(i+1)+' total refunded: bank='+p.bank()+' bet='+p.bet());
 }
 console.log('reload mid-play: stake refunded, total stable at 400,000');
}
// 5. 旧版(v3)保存データからの引き継ぎでも、その後のリロードで減らない
{
 const store={'bj-game':JSON.stringify({v:3,bank:300000,lastBet:100000,decisions:10,decisionsOk:7})};
 let p=openPage(store);
 assert(p.bank()===300000&&p.bet()===100000&&p.total()===400000,'v3 migration restores prepared bet: bank='+p.bank()+' bet='+p.bet());
 assert(p.ids.acc.textContent==='70%','v3 accuracy carried over');
 for(let i=0;i<3;i++){
  p=openPage(store);
  assert(p.total()===400000,'v3 migration reload '+(i+1)+' total unchanged');
 }
 console.log('v3 migration: total stable at 400,000');
}
// 6. 通常の手ではゲーム開始直後に精算されず、操作できる
{
 const store={};
 const p=openPage(store);
 p.chips[1].click(); // 50,000
 const C=r=>({rank:r,suit:'♠'});
 p.ctx.shoe=Array.from({length:60},()=>C('2')).concat([C('10'),C('7'),C('9'),C('5'),C('10')]); // P10,D5,P9,D7 = 19 vs 12
 p.ids.dealBtn.click();
 assert(p.ids.dealBtn.textContent==='ゲーム開始','normal hand not settled immediately');
 assert(p.ids.verdict.textContent==='','no verdict before acting');
 assert(!p.acts[1].disabled,'stand enabled after deal');
 // 開始タップの余波（400ms以内の操作クリック）は無視される
 p.acts[1].listeners.click.forEach(f=>f({timeStamp:1100}));
 assert(p.ids.dealBtn.textContent==='ゲーム開始','ghost click right after deal ignored');
 // 少し待ってからの操作は通る
 p.acts[1].listeners.click.forEach(f=>f({timeStamp:2000}));
 assert(p.ids.dealBtn.textContent==='次のゲーム','stand after wait settles');
 // 次のゲームへ進むと前回の勝敗表示が消える
 p.ids.dealBtn.click();
 assert(p.ids.verdict.textContent==='','verdict cleared for next game');
 console.log('normal hand: playable after deal, ghost tap ignored, verdict cleared');
}
// 7. 即決着するのはブラックジャックのときだけ
{
 const store={};
 const p=openPage(store);
 p.chips[1].click();
 const C=r=>({rank:r,suit:'♠'});
 p.ctx.shoe=Array.from({length:60},()=>C('2')).concat([C('9'),C('10'),C('5'),C('A')]); // P A,D5,P10,D9 = BJ
 p.ids.dealBtn.click();
 assert(p.ids.dealBtn.textContent==='次のゲーム','player BJ settles immediately');
 assert(p.total()===475000,'BJ pays 3:2, total 475,000: '+p.total());
 console.log('blackjack: immediate settle with 3:2 payout');
}
// 8. カードが出てもボタン位置がずれないよう、手の表示場所の高さが確保されている
assert(/\.hands\{[^}]*min-height:/.test(html),'hands area reserves height');
console.log('game-reload tests passed');

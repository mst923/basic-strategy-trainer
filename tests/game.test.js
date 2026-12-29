const fs=require('fs');
function extract(path,start,end){const s=fs.readFileSync(path,'utf8');return s.slice(s.indexOf(start),s.indexOf(end)+end.length);}
const gameHtml='/home/hatch/workspace/basic-strategy-pwa/game/index.html';
const trainerHtml='/home/hatch/workspace/basic-strategy-pwa/index.html';
// strategy comparison: load both in separate contexts
const vm=require('vm');
function loadStrategy(path){const ctx={};vm.createContext(ctx);
 vm.runInContext(extract(path,'function hardAction','/* ===== STRATEGY END ===== */'),ctx);return ctx;}
const g=loadStrategy(gameHtml), t=loadStrategy(trainerHtml);
let mism=0,total=0;
for(let d=2;d<=11;d++){
 for(let h=5;h<=21;h++){total++;if(g.hardAction(h,d)!==t.hardAction(h,d))mism++;}
 for(let o=2;o<=9;o++){total++;if(g.softAction(o,d)!==t.softAction(o,d))mism++;}
 for(let r=2;r<=11;r++){total++;if(g.pairAction(r,d)!==t.pairAction(r,d))mism++;}
}
console.log('strategy compare',total,'mismatches',mism);
// game logic
const ctx={};vm.createContext(ctx);
vm.runInContext(extract(gameHtml,'function hardAction','/* ===== GAME LOGIC END ===== */'),ctx);
const C=(...rs)=>rs.map(r=>({rank:r,suit:'♠'}));
let fails=[];
function eq(name,got,want){if(got!==want)fails.push(name+': got '+got+' want '+want);}
eq('BJ 3:2',ctx.settleHand(C('A','K'),C('10','7'),100,false),150);
eq('BJ vs BJ',ctx.settleHand(C('A','K'),C('A','Q'),100,false),0);
eq('dealer BJ',ctx.settleHand(C('10','9'),C('A','Q'),100,false),-100);
eq('split 21 not BJ',ctx.settleHand(C('A','K'),C('10','7'),100,true),100);
eq('win',ctx.settleHand(C('10','9'),C('10','8'),50,false),50);
eq('lose',ctx.settleHand(C('10','8'),C('10','9'),50,false),-50);
eq('push',ctx.settleHand(C('10','8'),C('9','9'),50,false),0);
eq('bust',ctx.settleHand(C('10','8','5'),C('10','6','9'),50,false),-50);
eq('dealer bust',ctx.settleHand(C('10','8'),C('10','6','9'),50,false),50);
eq('double win settle',ctx.settleHand(C('5','6','10'),C('10','8'),200,false),200);
eq('soft17 stand',ctx.dealerShouldHit(C('A','6')),false);
eq('dealer 16 hit',ctx.dealerShouldHit(C('10','6')),true);
eq('dealer soft16 hit',ctx.dealerShouldHit(C('A','5')),true);
eq('A A value',ctx.handValue(C('A','A')).total,12);
eq('A 6 10 value',ctx.handValue(C('A','6','10')).total,17);
eq('A 6 10 soft',ctx.handValue(C('A','6','10')).soft,false);
// correctForHand fallbacks
eq('11v6 double',ctx.correctForHand(C('5','6'),{rank:'6'},{canDouble:true,canSplit:false}),'D');
eq('11v6 no double',ctx.correctForHand(C('5','6'),{rank:'6'},{canDouble:false,canSplit:false}),'H');
eq('A7v5 double',ctx.correctForHand(C('A','7'),{rank:'5'},{canDouble:true,canSplit:false}),'D');
eq('A7v5 no double stand',ctx.correctForHand(C('A','7'),{rank:'5'},{canDouble:false,canSplit:false}),'S');
eq('88v10 split',ctx.correctForHand(C('8','8'),{rank:'10'},{canDouble:true,canSplit:true}),'P');
eq('88v10 no split hit',ctx.correctForHand(C('8','8'),{rank:'10'},{canDouble:true,canSplit:false}),'H');
eq('55v6 double',ctx.correctForHand(C('5','5'),{rank:'6'},{canDouble:true,canSplit:true}),'D');
eq('AAv6 split',ctx.correctForHand(C('A','A'),{rank:'6'},{canDouble:true,canSplit:true}),'P');
eq('AA no split hit',ctx.correctForHand(C('A','A'),{rank:'6'},{canDouble:true,canSplit:false}),'H');
eq('hard14v5 stand',ctx.correctForHand(C('9','5'),{rank:'5'},{canDouble:true,canSplit:false}),'S');
eq('3card soft18 v9 hit',ctx.correctForHand(C('A','2','5'),{rank:'9'},{canDouble:false,canSplit:false}),'H');
eq('3card soft18 v6 stand',ctx.correctForHand(C('A','2','5'),{rank:'6'},{canDouble:false,canSplit:false}),'S');
// shoe composition
const shoe=ctx.buildShoe(6);
eq('MIN_BET',ctx.MIN_BET,30000);
eq('START_BANK',ctx.START_BANK,1000000);
eq('shoe size',shoe.length,312);
const counts={};shoe.forEach(c=>counts[c.rank]=(counts[c.rank]||0)+1);
eq('aces in shoe',counts['A'],24);eq('tens in shoe',counts['10'],24);
// full-game simulation with basic strategy, bank conservation check
let bank=1000000;const bet=100;let games=0,bjs=0,splits=0,doubles=0;
let simShoe=ctx.buildShoe(6);
const draw=()=>{if(simShoe.length<52)simShoe=ctx.buildShoe(6);return simShoe.pop();};
for(let n=0;n<20000;n++){
 games++;bank-=bet;
 let dealer=[draw(),draw()];
 let hands=[{cards:[draw(),draw()],bet:bet,fromSplit:false,splitAces:false,done:false}];
 // note deal order differs from UI but irrelevant for EV/conservation
 if(ctx.isBlackjack(hands[0].cards,false)||ctx.isBlackjack(dealer,false)){
   const r=ctx.settleHand(hands[0].cards,dealer,bet,false);bank+=bet+r;if(ctx.isBlackjack(hands[0].cards,false))bjs++;continue;
 }
 for(let i=0;i<hands.length;i++){
   let h=hands[i];
   while(!h.done){
     if(ctx.handValue(h.cards).total>=21){h.done=true;break;}
     const canD=h.cards.length===2&&!h.splitAces&&bank>=h.bet;
     const canP=h.cards.length===2&&!h.splitAces&&hands.length<4&&ctx.rankValue(h.cards[0].rank)===ctx.rankValue(h.cards[1].rank)&&bank>=h.bet;
     const a=ctx.correctForHand(h.cards,dealer[0],{canDouble:canD,canSplit:canP});
     if(a==='H'){h.cards.push(draw());}
     else if(a==='S'){h.done=true;}
     else if(a==='D'){doubles++;bank-=h.bet;h.bet*=2;h.cards.push(draw());h.done=true;}
     else if(a==='P'){splits++;bank-=h.bet;const aces=h.cards[0].rank==='A';
       const second={cards:[h.cards.pop()],bet:h.bet,fromSplit:true,splitAces:aces,done:false};
       h.fromSplit=true;h.splitAces=aces;hands.splice(i+1,0,second);
       h.cards.push(draw());second.cards.push(draw());
       if(aces){h.done=true;second.done=true;}}
   }
 }
 if(hands.some(h=>ctx.handValue(h.cards).total<=21))while(ctx.dealerShouldHit(dealer))dealer.push(draw());
 hands.forEach(h=>{bank+=h.bet+ctx.settleHand(h.cards,dealer,h.bet,h.fromSplit);});
}
const evPerGame=(bank-1000000)/games/bet*100;
console.log('sim games',games,'BJ',bjs,'splits',splits,'doubles',doubles,'EV% per bet',evPerGame.toFixed(3));
console.log(fails.length?('FAILURES:\n'+fails.join('\n')):'all unit checks passed');
process.exit(fails.length||mism?1:0);

// ---- DOM/UI tests ----

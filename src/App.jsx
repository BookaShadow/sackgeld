import React, { useState, useEffect, useRef, useCallback } from "react";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import {
  Wallet, PiggyBank, Sprout, Heart, Plus, Check, Sparkles, Lock,
  Gift, X, Coins, TrendingUp, ArrowRight, Pencil, Trash2, Shield,
  Calendar, ChevronRight,
} from "lucide-react";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL, SUPABASE_ANON_KEY, FAMILY_CODE } from "./config.js";

/* ---------- Supabase ---------- */
const configured = SUPABASE_URL && SUPABASE_ANON_KEY && !SUPABASE_URL.includes("HIER") && !SUPABASE_ANON_KEY.includes("HIER");
const sb = configured ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

/* ---------- Design ---------- */
const C = { paper: "#FBF8F2", card: "#FFFFFF", ink: "#2A2622", inkSoft: "#7A736B", line: "#ECE6DB", brand: "#2F7D5B" };
const POTS = {
  ausgeben:    { key: "ausgeben",    label: "Ausgeben",    sub: "für jetzt",       color: "#E0894A", Icon: Wallet },
  sparen:      { key: "sparen",      label: "Sparen",      sub: "für ein Ziel",    color: "#3F7CAC", Icon: PiggyBank },
  investieren: { key: "investieren", label: "Investieren", sub: "lass es wachsen", color: "#2F7D5B", Icon: Sprout },
  guteTat:     { key: "guteTat",     label: "Gute Tat",    sub: "für andere",      color: "#D6557A", Icon: Heart },
};
const SCEN = {
  zins:  { label: "Nur Zins", sub: "planbar, immer +" },
  markt: { label: "Markt",    sub: "simuliert, mit Auf und Ab" },
  smi:   { label: "SMI",      sub: "nach echten Indexbewegungen" },
};
const SMI = [0.004,-0.006,0.009,0.002,-0.011,0.015,-0.003,0.007,-0.018,-0.009,0.012,0.005,-0.004,0.010,0.001,-0.007,0.013,-0.002,0.006,-0.015,0.008,0.003,-0.005,0.011,-0.001,0.004,-0.009,0.014,0.002,-0.006,0.007,-0.012,0.016,-0.003,0.005,0.009,-0.008,0.002,0.011,-0.004];

const tint = (hex, a) => { const h = hex.replace("#",""); const r=parseInt(h.slice(0,2),16),g=parseInt(h.slice(2,4),16),b=parseInt(h.slice(4,6),16); return `rgba(${r},${g},${b},${a})`; };
const fr = (v) => "Fr. " + (Math.round((v||0)*100)/100).toFixed(2);
const r2 = (v) => Math.round(v*100)/100;
const potsOf = (k) => (k.investOn ? ["ausgeben","sparen","investieren","guteTat"] : ["ausgeben","sparen","guteTat"]);
const todayStamp = () => new Date().toISOString().slice(0,10);
const daysBetween = (a, b) => Math.floor((new Date(b) - new Date(a)) / 86400000);

/* ---------- Seed ---------- */
function makeSeed() {
  const maraHist = [22,23.4,21.9,24.8,26.1,25.3,28.0,29.7,30.4,31.2].map((v,i)=>({i,v}));
  return {
    currentKidId: "mara",
    trialDay: 47, trialLength: 60, unlocked: false,
    kids: [
      { id:"mara", name:"Mara", pin:"", investOn:true, scenario:"markt", ratePct:5, allocLocked:false,
        periodDays:7, periodAmount:5, lastPeriodDate: todayStamp(),
        pots:{ ausgeben:8.5, sparen:24, investieren:31.2, guteTat:6 },
        goal:{ label:"Kopfhörer", target:60 }, invest:maraHist,
        alloc:{ ausgeben:40, sparen:30, investieren:20, guteTat:10 },
        chores:[{id:"c1",label:"Tisch decken",reward:1},{id:"c2",label:"Velo putzen",reward:3}],
        txns:[{id:"t1",ts:Date.now()-6e8,type:"Sackgeld",pot:"alle",amount:5,note:"Woche 18"},
              {id:"t2",ts:Date.now()-3e8,type:"Wertentwicklung",pot:"investieren",amount:0.8,note:"Markt"},
              {id:"t3",ts:Date.now()-1e8,type:"Ausgegeben",pot:"ausgeben",amount:-3.5,note:"Glace"}],
        pendingAlloc:0, pendingAllocNote:"", pendingSpend:null },
      { id:"nico", name:"Nico", pin:"", investOn:false, scenario:"zins", ratePct:5, allocLocked:true,
        periodDays:7, periodAmount:3, lastPeriodDate: todayStamp(),
        pots:{ ausgeben:4, sparen:7.5, guteTat:2 }, goal:null, invest:[],
        alloc:{ ausgeben:50, sparen:30, guteTat:20 },
        chores:[{id:"c3",label:"Spielsachen aufräumen",reward:1}],
        txns:[{id:"t4",ts:Date.now()-2e8,type:"Sackgeld",pot:"alle",amount:3,note:"Woche 19"}],
        pendingAlloc:0, pendingAllocNote:"", pendingSpend:null },
    ],
  };
}

/* =====================================================================
   App
   ===================================================================== */
export default function App() {
  const [s, setS] = useState(makeSeed);
  const [modal, setModal] = useState(null);
  const [confetti, setConfetti] = useState(false);
  const [status, setStatus] = useState(configured ? "connecting" : "local");
  // activeRole: "kind" | "eltern" — per Kid, stored in sessionStorage
  const [unlockedKids, setUnlockedKids] = useState({}); // {kidId: true} if PIN entered this session
  const hydrated = useRef(false);
  const lastSynced = useRef("");

  /* --- Supabase laden & Live-Sync --- */
  useEffect(() => {
    if (!sb) { hydrated.current = true; return; }
    let channel;
    (async () => {
      try {
        const { data, error } = await sb.from("haushalt").select("state").eq("id", FAMILY_CODE).maybeSingle();
        if (error) throw error;
        if (data?.state?.kids) { lastSynced.current = JSON.stringify(data.state); setS(data.state); }
        else { const seed = makeSeed(); lastSynced.current = JSON.stringify(seed);
          await sb.from("haushalt").upsert({ id: FAMILY_CODE, state: seed, updated_at: new Date().toISOString() }); setS(seed); }
        hydrated.current = true; setStatus("live");
        channel = sb.channel("haushalt-" + FAMILY_CODE)
          .on("postgres_changes", { event:"*", schema:"public", table:"haushalt", filter:`id=eq.${FAMILY_CODE}` },
            (payload) => { const ns = payload.new?.state; if (ns) { const j = JSON.stringify(ns); if (j !== lastSynced.current) { lastSynced.current = j; setS(ns); } } })
          .subscribe();
      } catch(e) { console.error(e); hydrated.current = true; setStatus("error"); }
    })();
    return () => { if (channel && sb) sb.removeChannel(channel); };
  }, []);

  /* --- Speichern --- */
  useEffect(() => {
    if (!hydrated.current || !sb) return;
    const j = JSON.stringify(s); if (j === lastSynced.current) return;
    lastSynced.current = j;
    const t = setTimeout(() => {
      sb.from("haushalt").upsert({ id: FAMILY_CODE, state: s, updated_at: new Date().toISOString() })
        .then(({ error }) => { if (error) { console.error(error); setStatus("error"); } else setStatus("live"); });
    }, 400);
    return () => clearTimeout(t);
  }, [s]);

  /* --- Automatische Sackgeld-Perioden --- */
  useEffect(() => {
    if (!hydrated.current) return;
    const today = todayStamp();
    setS((p) => {
      let changed = false;
      const kids = p.kids.map((k) => {
        if (!k.periodDays || !k.periodAmount || !k.lastPeriodDate) return k;
        const elapsed = daysBetween(k.lastPeriodDate, today);
        const periods = Math.floor(elapsed / k.periodDays);
        if (periods < 1) return k;
        changed = true;
        let nk = { ...k };
        for (let i = 0; i < periods; i++) {
          const note = `Automatisch (alle ${k.periodDays} Tage)`;
          nk = addTxnPure(nk, { type:"Sackgeld", pot:"alle", amount: k.periodAmount, note });
          if (k.allocLocked) nk = distributePure(nk, k.periodAmount);
          else nk = { ...nk, pendingAlloc: r2(nk.pendingAlloc + k.periodAmount), pendingAllocNote: note };
          // Invest-Wertentwicklung pro Periode
          if (nk.investOn && (nk.pots.investieren||0) > 0) {
            let factor;
            if (nk.scenario==="zins") factor = 1 + nk.ratePct/100;
            else if (nk.scenario==="smi") factor = 1 + SMI[Math.floor(Math.random()*SMI.length)];
            else factor = 1 + 0.035 + 0.085*(Math.random()*2-1);
            const nv = Math.max(0, r2(nk.pots.investieren * factor));
            const delta = r2(nv - nk.pots.investieren);
            nk.pots = { ...nk.pots, investieren: nv };
            nk = pushInvestPure(nk, nv);
            nk = addTxnPure(nk, { type:"Wertentwicklung", pot:"investieren", amount:delta, note: SCEN[nk.scenario].label });
          }
        }
        const newDate = new Date(k.lastPeriodDate);
        newDate.setDate(newDate.getDate() + periods * k.periodDays);
        nk.lastPeriodDate = newDate.toISOString().slice(0,10);
        return nk;
      });
      return changed ? { ...p, kids } : p;
    });
  }, [hydrated.current]);

  /* --- Pure helper (keine closures auf setS) --- */
  function addTxnPure(k, t) { return { ...k, txns: [{ id:"t"+Math.random().toString(36).slice(2), ts:Date.now(), ...t }, ...k.txns].slice(0,60) }; }
  function pushInvestPure(k, v) { return { ...k, invest: [...k.invest, { i:k.invest.length, v:r2(v) }].slice(-48) }; }
  function distributePure(k, amount) {
    const keys = potsOf(k); const sum = keys.reduce((a,p)=>a+(k.alloc[p]||0),0)||1;
    let nk={...k,pots:{...k.pots}}, investAdded=0, used=0;
    keys.forEach((p,idx) => { const a = idx===keys.length-1 ? r2(amount-used) : r2(amount*(k.alloc[p]||0)/sum);
      used+=a; nk.pots[p]=r2(nk.pots[p]+a); if(p==="investieren") investAdded+=a; });
    if(investAdded>0) nk=pushInvestPure(nk, nk.pots.investieren);
    return nk;
  }

  const kid = s.kids.find((k) => k.id === s.currentKidId) || s.kids[0];
  const isParent = !!unlockedKids[kid.id];
  const setKid = (id, fn) => setS((p) => ({ ...p, kids: p.kids.map((k) => (k.id===id ? fn(k) : k)) }));
  const celebrate = () => { setConfetti(true); setTimeout(()=>setConfetti(false), 2600); };

  function creditMoney(id, amount, note) { if(!(amount>0)) return;
    setKid(id, (k) => { const before=k.pots.sparen; let nk=addTxnPure(k,{type:"Sackgeld",pot:"alle",amount,note});
      if(k.allocLocked){nk=distributePure(nk,amount); if(k.goal&&before<k.goal.target&&nk.pots.sparen>=k.goal.target) setTimeout(celebrate,60);}
      else nk={...nk,pendingAlloc:r2(k.pendingAlloc+amount),pendingAllocNote:note}; return nk; }); }
  function confirmAlloc(id, splits) {
    setKid(id, (k) => { const before=k.pots.sparen; let nk={...k,pots:{...k.pots}},investAdded=0;
      potsOf(k).forEach((p)=>{const a=splits[p]||0;nk.pots[p]=r2(nk.pots[p]+a);if(p==="investieren")investAdded+=a;});
      nk.pendingAlloc=0; nk.pendingAllocNote="";
      if(investAdded>0) nk=pushInvestPure(nk,nk.pots.investieren);
      if(k.goal&&before<k.goal.target&&nk.pots.sparen>=k.goal.target) setTimeout(celebrate,60); return nk; });
    setModal(null);
  }
  function requestSpend(id,amount,note){setKid(id,(k)=>({...k,pendingSpend:{amount:Math.min(amount,k.pots.ausgeben),note}}));setModal(null);}
  function approveSpend(id){setKid(id,(k)=>{if(!k.pendingSpend)return k;const a=k.pendingSpend.amount;
    return{...addTxnPure({...k,pots:{...k.pots,ausgeben:r2(k.pots.ausgeben-a)}},{type:"Ausgegeben",pot:"ausgeben",amount:-a,note:k.pendingSpend.note||"Ausgabe"}),pendingSpend:null};});}
  function movePot(id,from,to,amount){
    setKid(id,(k)=>{amount=Math.min(amount,k.pots[from]);if(!(amount>0))return k;
      let nk={...k,pots:{...k.pots}};nk.pots[from]=r2(nk.pots[from]-amount);
      if(to==="cash") nk=addTxnPure(nk,{type:"Ausbezahlt",pot:from,amount:-amount,note:`aus ${POTS[from].label}`});
      else{const before=nk.pots.sparen;nk.pots[to]=r2(nk.pots[to]+amount);
        nk=addTxnPure(nk,{type:"Umgebucht",pot:to,amount,note:`${POTS[from].label} → ${POTS[to].label}`});
        if(to==="sparen"&&k.goal&&before<k.goal.target&&nk.pots.sparen>=k.goal.target) setTimeout(celebrate,60);}
      if(from==="investieren"||to==="investieren") nk=pushInvestPure(nk,nk.pots.investieren||0); return nk; });
    setModal(null);
  }
  function setGoal(id,label,target){setKid(id,(k)=>({...k,goal:target>0?{label,target}:null}));setModal(null);}
  function doChore(id,c){setKid(id,(k)=>{const before=k.pots.sparen;
    let nk=addTxnPure(k,{type:"Ämtli",pot:"alle",amount:c.reward,note:c.label});
    if(k.allocLocked){nk=distributePure(nk,c.reward);if(k.goal&&before<k.goal.target&&nk.pots.sparen>=k.goal.target)setTimeout(celebrate,60);}
    else nk={...nk,pendingAlloc:r2(k.pendingAlloc+c.reward),pendingAllocNote:c.label};return nk;});}
  function saveChore(id,c){setKid(id,(k)=>{const ex=k.chores.some((x)=>x.id===c.id);
    return{...k,chores:ex?k.chores.map((x)=>x.id===c.id?c:x):[...k.chores,{...c,id:"c"+Math.random().toString(36).slice(2,6)}]};});setModal(null);}
  function delChore(id,cid){setKid(id,(k)=>({...k,chores:k.chores.filter((x)=>x.id!==cid)}));}
  function setAlloc(id,alloc){setKid(id,(k)=>({...k,alloc}));}
  function toggleLock(id){setKid(id,(k)=>({...k,allocLocked:!k.allocLocked}));}
  function toggleInvest(id){setKid(id,(k)=>{
    if(k.investOn){const bal=k.pots.investieren||0;const np={...k.pots};delete np.investieren;np.sparen=r2((np.sparen||0)+bal);
      const na={...k.alloc};const inv=na.investieren||0;delete na.investieren;na.sparen=(na.sparen||0)+inv;
      let nk={...k,investOn:false,pots:np,alloc:na,invest:[]};
      if(bal>0)nk=addTxnPure(nk,{type:"Umgebucht",pot:"sparen",amount:bal,note:"Investieren aufgelöst → Sparen"});return nk;
    }else return{...k,investOn:true,pots:{...k.pots,investieren:0},alloc:{...k.alloc,investieren:0},invest:[{i:0,v:0}]};
  });}
  function deleteKid(id){
    setS((p)=>{const kids=p.kids.filter((k)=>k.id!==id);
      return{...p,kids,currentKidId:kids.length>0?(kids[0].id):null};});
    setUnlockedKids((u)=>{const n={...u};delete n[id];return n;});
    setModal(null);
  }
  function addKid(name,investOn,pin,periodDays,periodAmount){
    const id="k"+Math.random().toString(36).slice(2,7);
    setS((p)=>({...p,currentKidId:id,kids:[...p.kids,{id,name,pin,investOn,scenario:"zins",ratePct:5,allocLocked:true,
      periodDays,periodAmount,lastPeriodDate:todayStamp(),
      pots:investOn?{ausgeben:0,sparen:0,investieren:0,guteTat:0}:{ausgeben:0,sparen:0,guteTat:0},
      goal:null,invest:investOn?[{i:0,v:0}]:[],
      alloc:investOn?{ausgeben:40,sparen:30,investieren:20,guteTat:10}:{ausgeben:50,sparen:30,guteTat:20},
      chores:[],txns:[],pendingAlloc:0,pendingAllocNote:"",pendingSpend:null}]}));
    setUnlockedKids((u)=>({...u,[id]:true}));
    setModal(null);
  }
  function setPinAndUnlock(id, pin) {
    setKid(id, (k) => ({ ...k, pin }));
    setUnlockedKids((u) => ({ ...u, [id]: true }));
    setModal(null);
  }
  function unlockParent(id) { setUnlockedKids((u) => ({ ...u, [id]: true })); setModal(null); }
  function lockParent(id) { setUnlockedKids((u) => { const n={...u}; delete n[id]; return n; }); }

  if (!s.kids || s.kids.length === 0) {
    return (<div className="min-h-screen flex items-center justify-center p-6" style={{ background: C.paper, color: C.ink }}>
      <StyleBlock />
      <div className="text-center">
        <div className="grid h-16 w-16 place-items-center rounded-2xl mx-auto mb-4" style={{ background: C.brand }}><Sprout size={32} color="#fff" /></div>
        <div className="font-display text-2xl font-700 mb-1">Sackgeld</div>
        <p className="text-sm mb-6" style={{ color: C.inkSoft }}>Noch kein Kind angelegt. Fang hier an.</p>
        <button onClick={() => setModal({ type: "addKid" })} className="rounded-2xl px-6 py-3 font-700 text-white" style={{ background: C.brand }}>Erstes Kind anlegen</button>
      </div>
      {modal?.type === "addKid" && <AddKid onClose={() => setModal(null)} onAdd={addKid} />}
    </div>);
  }

  return (
    <div className="min-h-screen w-full font-body" style={{ background: C.paper, color: C.ink }}>
      <StyleBlock />
      {confetti && <Confetti />}
      <div className="mx-auto w-full max-w-md px-4 pb-10 pt-4">
        <TopBar s={s} setS={setS} kid={kid} status={status} isParent={isParent}
          onAddKid={() => setModal({ type: "addKid" })}
          onLock={() => lockParent(kid.id)}
          onUnlockParent={() => {
            if (!kid.pin) setModal({ type: "setPin" });
            else setModal({ type: "enterPin" });
          }} />

        {isParent
          ? <ParentView s={s} kid={kid} setKid={setKid}
              onUnlock={() => setModal({ type: "unlock" })}
              onSackgeld={() => setModal({ type: "sackgeld" })}
              onGift={() => setModal({ type: "gift" })}
              onApprove={() => approveSpend(kid.id)}
              onChore={(c) => doChore(kid.id, c)}
              onManagePot={(p) => setModal({ type: "managePot", pot: p })}
              onEditChore={(c) => setModal({ type: "chore", chore: c })}
              onDelChore={(cid) => delChore(kid.id, cid)}
              onAlloc={(a) => setAlloc(kid.id, a)}
              onToggleLock={() => toggleLock(kid.id)}
              onToggleInvest={() => toggleInvest(kid.id)}
              onDeleteKid={() => setModal({ type: "deleteKid" })}
              onEditPeriod={() => setModal({ type: "period" })}
              setKidScenario={(sc) => setKid(kid.id, (k) => ({ ...k, scenario: sc }))}
              setRate={(r) => setKid(kid.id, (k) => ({ ...k, ratePct: r }))} />
          : <KidView kid={kid}
              onAllocate={() => setModal({ type: "alloc" })}
              onSpend={() => setModal({ type: "spend" })}
              onGoal={() => setModal({ type: "goal" })} />}
      </div>

      {modal?.type === "unlock"     && <Unlock onClose={() => setModal(null)} onBuy={() => { setS((p)=>({...p,unlocked:true})); setModal(null); }} />}
      {modal?.type === "addKid"     && <AddKid onClose={() => setModal(null)} onAdd={addKid} />}
      {modal?.type === "setPin"     && <SetPin onClose={() => setModal(null)} onSave={(pin) => setPinAndUnlock(kid.id, pin)} />}
      {modal?.type === "enterPin"   && <EnterPin kid={kid} onClose={() => setModal(null)} onSuccess={() => unlockParent(kid.id)} />}
      {modal?.type === "sackgeld"   && <AmountModal title="Sackgeld gutschreiben" hint={kid.allocLocked?"Wird automatisch verteilt.":"Wird dem Kind zum Aufteilen vorgelegt."} cta="Gutschreiben" withNote notePh="z.B. Woche 20" onClose={() => setModal(null)} onSubmit={(a,n) => { creditMoney(kid.id,a,n||"Sackgeld"); setModal(null); }} />}
      {modal?.type === "gift"       && <AmountModal title="Geldgeschenk erfassen" hint="Kind gibt dir das Bargeld – du buchst es ein." cta="Einbuchen" withNote notePh="z.B. von Grosi" onClose={() => setModal(null)} onSubmit={(a,n) => { creditMoney(kid.id,a,n||"Geschenk"); setModal(null); }} />}
      {modal?.type === "alloc"      && <AllocModal kid={kid} onClose={() => setModal(null)} onConfirm={(sp) => confirmAlloc(kid.id,sp)} />}
      {modal?.type === "spend"      && <SpendModal kid={kid} onClose={() => setModal(null)} onRequest={(a,n) => requestSpend(kid.id,a,n)} />}
      {modal?.type === "goal"       && <GoalModal kid={kid} onClose={() => setModal(null)} onSave={(l,t) => setGoal(kid.id,l,t)} />}
      {modal?.type === "managePot"  && <ManagePotModal kid={kid} from={modal.pot} onClose={() => setModal(null)} onMove={(from,to,amt) => movePot(kid.id,from,to,amt)} />}
      {modal?.type === "chore"      && <ChoreModal chore={modal.chore} onClose={() => setModal(null)} onSave={(c) => saveChore(kid.id,c)} />}
      {modal?.type === "deleteKid"  && <ConfirmModal title={`${kid.name} löschen?`} text="Alle Daten dieses Kindes werden unwiderruflich gelöscht." cta="Ja, löschen" danger onClose={() => setModal(null)} onConfirm={() => deleteKid(kid.id)} />}
      {modal?.type === "period"     && <PeriodModal kid={kid} onClose={() => setModal(null)} onSave={(days,amount) => { setKid(kid.id,(k)=>({...k,periodDays:days,periodAmount:amount,lastPeriodDate:todayStamp()})); setModal(null); }} />}
    </div>
  );
}

/* ---------- Kopfzeile ---------- */
function StatusChip({ status }) {
  const map = { live:[C.brand,"Live · synchron"], connecting:["#E0894A","verbinde …"], local:[C.inkSoft,"Lokal (ohne Cloud)"], error:["#D6557A","offline"] };
  const [c,l] = map[status]||map.local;
  return (<div className="flex items-center gap-1.5 text-xs mt-1" style={{ color: C.inkSoft }}><span className="inline-block h-2 w-2 rounded-full" style={{ background: c }} />{l}</div>);
}
function TopBar({ s, setS, kid, status, isParent, onAddKid, onLock, onUnlockParent }) {
  const nextDate = kid.lastPeriodDate && kid.periodDays
    ? (() => { const d=new Date(kid.lastPeriodDate); d.setDate(d.getDate()+kid.periodDays); return d.toLocaleDateString("de-CH",{day:"numeric",month:"short"}); })()
    : null;
  return (
    <div className="mb-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="grid h-9 w-9 place-items-center rounded-xl" style={{ background: C.brand }}><Sprout size={20} color="#fff" /></div>
          <div><div className="font-display text-lg font-700 leading-none" style={{ letterSpacing:"-0.01em" }}>Sackgeld</div>
            <StatusChip status={status} /></div>
        </div>
        <button onClick={isParent ? onLock : onUnlockParent}
          className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-600"
          style={{ background: isParent ? tint(C.brand,0.12) : "#fff", color: isParent ? C.brand : C.inkSoft, border:`1px solid ${isParent ? tint(C.brand,0.3) : C.line}` }}>
          {isParent ? <><Shield size={14}/> Eltern</> : <><Lock size={14}/> Eltern</>}
        </button>
      </div>
      <div className="mt-3 flex items-center gap-2 overflow-x-auto pb-1">
        {s.kids.map((k)=>{ const active=k.id===kid.id; return (
          <button key={k.id} onClick={() => setS((p)=>({...p,currentKidId:k.id}))} className="shrink-0 rounded-full px-3 py-1.5 text-sm font-600"
            style={{ background:active?C.ink:"#fff", color:active?"#fff":C.ink, border:`1px solid ${active?C.ink:C.line}` }}>{k.name}</button>); })}
        {isParent && <button onClick={onAddKid} className="grid h-8 w-8 shrink-0 place-items-center rounded-full" style={{ border:`1px dashed ${C.inkSoft}`, color:C.inkSoft }}><Plus size={16}/></button>}
      </div>
      {nextDate && <div className="mt-2 flex items-center gap-1 text-xs" style={{ color: C.inkSoft }}><Calendar size={12}/> nächstes Sackgeld: {nextDate}</div>}
    </div>
  );
}

/* ---------- gemeinsame UI ---------- */
function Toggle({ on, onChange }) {
  return (<button onClick={()=>onChange(!on)} aria-pressed={on} className="relative h-6 w-11 shrink-0 rounded-full transition" style={{ background:on?C.brand:C.line }}>
    <span className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all" style={{ left:on?"1.375rem":"0.125rem" }} /></button>);
}
function AllocSliders({ keys, value, onChange }) {
  const total = keys.reduce((a,k)=>a+(value[k]||0),0);
  return (<div><div className="space-y-3">{keys.map((k)=>{const pot=POTS[k];const Icon=pot.Icon;const others=total-(value[k]||0);const maxV=100-others;return(
    <div key={k}><div className="mb-1 flex items-center justify-between text-sm">
      <span className="flex items-center gap-1.5 font-600" style={{color:pot.color}}><Icon size={14}/>{pot.label}</span>
      <span className="font-display font-700">{value[k]||0}%</span></div>
      <input type="range" min="0" max="100" value={value[k]||0} onChange={(e)=>onChange({...value,[k]:Math.min(Number(e.target.value),maxV)})} className="w-full" style={{accentColor:pot.color}} /></div>);})}</div>
    <div className="mt-2 text-center text-xs font-600" style={{color:total===100?C.brand:POTS.ausgeben.color}}>{total===100?"100 % verteilt ✓":`Noch ${100-total}% zu verteilen`}</div></div>);
}

/* ---------- KIND-Ansicht ---------- */
function KidView({ kid, onAllocate, onSpend, onGoal }) {
  const total = potsOf(kid).reduce((a,p)=>a+kid.pots[p],0);
  return (<div>
    {kid.pendingAlloc>0&&(<button onClick={onAllocate} className="mb-4 flex w-full items-center justify-between rounded-2xl px-4 py-3 text-left" style={{background:tint(C.brand,0.1),border:`1px solid ${tint(C.brand,0.35)}`}}>
      <span className="flex items-center gap-2 font-600" style={{color:C.brand}}><Sparkles size={18}/>{fr(kid.pendingAlloc)} aufteilen</span><ArrowRight size={18} color={C.brand}/></button>)}
    <div className="mb-1 text-sm" style={{color:C.inkSoft}}>Hallo {kid.name}, du hast insgesamt</div>
    <div className="mb-5 font-display text-4xl font-700" style={{letterSpacing:"-0.02em"}}>{fr(total)}</div>
    {kid.investOn&&<InvestHero kid={kid}/>}
    <div className="mt-4 grid grid-cols-2 gap-3">
      {potsOf(kid).filter((p)=>!(kid.investOn&&p==="investieren")).map((p)=>(
        <PotTile key={p} pot={POTS[p]} value={kid.pots[p]} extra={p==="sparen"&&kid.goal?{target:kid.goal.target,label:kid.goal.label}:null} onClick={p==="sparen"?onGoal:undefined}/>))}
    </div>
    <div className="mt-4 flex gap-3">
      <button onClick={onSpend} className="flex-1 rounded-2xl py-3 font-600 text-white" style={{background:POTS.ausgeben.color}}>Ich möchte ausgeben</button>
      <button onClick={onGoal} className="rounded-2xl px-4 py-3 font-600" style={{background:"#fff",border:`1px solid ${C.line}`}}>Sparziel</button>
    </div>
    {kid.pendingSpend&&(<div className="mt-4 rounded-2xl px-4 py-3 text-sm" style={{background:tint(POTS.ausgeben.color,0.12)}}>Antrag <b>{fr(kid.pendingSpend.amount)}</b>{kid.pendingSpend.note?` für ${kid.pendingSpend.note}`:""} – wartet auf Mama/Papa.</div>)}
    <History txns={kid.txns}/>
  </div>);
}
function InvestHero({ kid }) {
  const last=kid.invest[kid.invest.length-1]?.v??kid.pots.investieren; const first=kid.invest[0]?.v??last; const up=last>=first; const g=POTS.investieren.color;
  return (<div className="rounded-3xl p-4" style={{background:tint(g,0.08),border:`1px solid ${tint(g,0.3)}`}}>
    <div className="flex items-start justify-between">
      <div className="flex items-center gap-3"><TreeStage value={kid.pots.investieren} color={g}/>
        <div><div className="flex items-center gap-1.5 text-sm font-600" style={{color:g}}><Sprout size={15}/> Investieren</div>
          <div className="font-display text-3xl font-700" style={{letterSpacing:"-0.02em"}}>{fr(kid.pots.investieren)}</div></div></div>
      <div className="rounded-full px-2 py-1 text-xs font-600" style={{background:up?tint(g,0.16):tint(POTS.guteTat.color,0.16),color:up?g:POTS.guteTat.color}}>{SCEN[kid.scenario].label} {up?"▲":"▼"}</div>
    </div>
    <div className="mt-2 h-24 w-full"><ResponsiveContainer width="100%" height="100%">
      <AreaChart data={kid.invest} margin={{top:6,right:4,left:4,bottom:0}}>
        <defs><linearGradient id="ig" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={g} stopOpacity={0.45}/><stop offset="100%" stopColor={g} stopOpacity={0.04}/></linearGradient></defs>
        <XAxis dataKey="i" hide/><YAxis hide domain={["dataMin","dataMax"]}/>
        <Tooltip formatter={(v)=>fr(v)} labelFormatter={()=>""} contentStyle={{borderRadius:12,border:`1px solid ${C.line}`,fontSize:12}}/>
        <Area type="monotone" dataKey="v" stroke={g} strokeWidth={2.5} fill="url(#ig)"/>
      </AreaChart></ResponsiveContainer></div>
    <div className="mt-1 text-xs" style={{color:C.inkSoft}}>Dein Geld arbeitet für dich.</div>
  </div>);
}
function TreeStage({ value, color }) {
  const stage=value<8?1:value<25?2:value<55?3:4;
  return (<svg width="46" height="56" viewBox="0 0 46 56" aria-hidden>
    <ellipse cx="23" cy="50" rx="15" ry="4" fill={tint(color,0.18)}/>
    <rect x="21" y={Math.max(14,44-stage*8)} width="4" height={stage*8+4} rx="2" fill={color}/>
    {stage>=1&&<circle cx="23" cy={Math.max(14,44-stage*8)} r="6" fill={color} opacity="0.9"/>}
    {stage>=2&&<circle cx="14" cy={Math.max(20,50-stage*8)} r="5" fill={color} opacity="0.75"/>}
    {stage>=3&&<circle cx="32" cy={Math.max(18,48-stage*8)} r="5" fill={color} opacity="0.75"/>}
    {stage>=4&&<circle cx="23" cy={Math.max(8,38-stage*8)} r="5.5" fill={color} opacity="0.85"/>}
  </svg>);
}
function PotTile({ pot, value, extra, onClick }) {
  const Icon=pot.Icon; const pct=extra?Math.min(100,Math.round((value/extra.target)*100)):null;
  return (<button onClick={onClick} disabled={!onClick} className="rounded-2xl p-3 text-left" style={{background:"#fff",border:`1px solid ${C.line}`,cursor:onClick?"pointer":"default"}}>
    <div className="flex items-center gap-1.5 text-sm font-600" style={{color:pot.color}}><span className="grid h-6 w-6 place-items-center rounded-lg" style={{background:tint(pot.color,0.14)}}><Icon size={14}/></span>{pot.label}</div>
    <div className="mt-1.5 font-display text-2xl font-700" style={{letterSpacing:"-0.01em"}}>{fr(value)}</div>
    {extra?(<div className="mt-2"><div className="h-1.5 w-full rounded-full" style={{background:C.line}}><div className="h-1.5 rounded-full" style={{width:pct+"%",background:pot.color}}/></div>
      <div className="mt-1 text-xs" style={{color:C.inkSoft}}>{pct}% · {extra.label}</div></div>):<div className="mt-1 text-xs" style={{color:C.inkSoft}}>{pot.sub}</div>}
  </button>);
}

/* ---------- ELTERN-Ansicht ---------- */
function ParentView(props) {
  const {s,kid,onUnlock,onSackgeld,onGift,onApprove,onChore,onManagePot,onEditChore,onDelChore,onAlloc,onToggleLock,onToggleInvest,onDeleteKid,onEditPeriod,setKidScenario,setRate}=props;
  const nextDate = kid.lastPeriodDate&&kid.periodDays ? (()=>{const d=new Date(kid.lastPeriodDate);d.setDate(d.getDate()+kid.periodDays);return d.toLocaleDateString("de-CH",{day:"numeric",month:"long",year:"numeric"});})() : "—";
  return (<div>
    {!s.unlocked?(
      <div className="mb-4 flex items-center justify-between rounded-2xl px-4 py-3" style={{background:tint(C.brand,0.08),border:`1px solid ${tint(C.brand,0.3)}`}}>
        <div className="text-sm"><div className="font-600">Gratis-Test: Tag {s.trialDay} von {s.trialLength}</div><div style={{color:C.inkSoft}}>danach einmalig – kein Abo</div></div>
        <button onClick={onUnlock} className="rounded-full px-3 py-1.5 text-sm font-600 text-white" style={{background:C.brand}}>Freischalten</button></div>
    ):(<div className="mb-4 flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-600" style={{background:tint(C.brand,0.1),color:C.brand}}><Check size={16}/> Vollversion · einmalig freigeschaltet</div>)}

    {kid.pendingSpend&&(
      <div className="mb-4 rounded-2xl p-4" style={{background:"#fff",border:`1px solid ${tint(POTS.ausgeben.color,0.5)}`}}>
        <div className="text-sm font-600">Auszahlungsantrag von {kid.name}</div>
        <div className="mt-1 text-sm" style={{color:C.inkSoft}}>{fr(kid.pendingSpend.amount)}{kid.pendingSpend.note?` · ${kid.pendingSpend.note}`:""}</div>
        <div className="mt-3 flex gap-2"><button onClick={onApprove} className="flex-1 rounded-xl py-2 text-sm font-600 text-white" style={{background:POTS.ausgeben.color}}>Bestätigen (Bargeld geben)</button>
          <button onClick={()=>props.setKid(kid.id,(k)=>({...k,pendingSpend:null}))} className="rounded-xl px-3 py-2 text-sm font-600" style={{border:`1px solid ${C.line}`}}>Ablehnen</button></div></div>)}

    <div className="grid grid-cols-2 gap-3"><ActionBtn icon={Coins} label="Sackgeld" sub="manuell gutschreiben" onClick={onSackgeld}/><ActionBtn icon={Gift} label="Geschenk" sub="einbuchen" onClick={onGift}/></div>

    <Card title={`${kid.name}s Töpfe`} hint="Tippen zum Umbuchen oder Leeren">
      <div className="space-y-2">{potsOf(kid).map((p)=>{const pot=POTS[p];const Icon=pot.Icon;return(
        <button key={p} onClick={()=>onManagePot(p)} className="flex w-full items-center justify-between rounded-xl px-2 py-1.5 text-left" style={{background:tint(pot.color,0.05)}}>
          <span className="flex items-center gap-2 text-sm"><span className="grid h-7 w-7 place-items-center rounded-lg" style={{background:tint(pot.color,0.14),color:pot.color}}><Icon size={15}/></span>{pot.label}</span>
          <span className="flex items-center gap-2"><span className="font-display font-700">{fr(kid.pots[p])}</span><Pencil size={13} color={C.inkSoft}/></span></button>);})}</div>
      {kid.pendingAlloc>0&&<div className="mt-3 rounded-lg px-3 py-2 text-xs" style={{background:tint(C.brand,0.08),color:C.brand}}>{fr(kid.pendingAlloc)} wartet darauf, dass {kid.name} es aufteilt.</div>}
    </Card>

    <Card title="Sackgeld-Periode" action={<button onClick={onEditPeriod} className="text-sm font-600" style={{color:C.brand}}>Ändern</button>}>
      <div className="flex items-center justify-between text-sm">
        <span style={{color:C.inkSoft}}>Alle {kid.periodDays} Tage</span><span className="font-display font-700">{fr(kid.periodAmount)}</span></div>
      <div className="mt-1 text-xs" style={{color:C.inkSoft}}>Nächste Auszahlung: {nextDate}</div>
    </Card>

    <Card title="Investier-Topf">
      <div className="flex items-center justify-between"><div><div className="text-sm font-600">Vierter Topf «Investieren»</div><div className="text-xs" style={{color:C.inkSoft}}>du entscheidest, ob {kid.name} ihn hat</div></div><Toggle on={kid.investOn} onChange={onToggleInvest}/></div>
      {kid.investOn&&(<div className="mt-3">
        <div className="text-xs font-600" style={{color:C.inkSoft}}>Anlage-Lernmodus</div>
        <div className="mt-1.5 flex gap-1.5">{Object.keys(SCEN).map((v)=>{const on=kid.scenario===v;return(
          <button key={v} onClick={()=>setKidScenario(v)} className="flex-1 rounded-xl p-2 text-left" style={{background:on?"#fff":"transparent",border:`1.5px solid ${on?POTS.investieren.color:C.line}`}}>
            <div className="text-xs font-700">{SCEN[v].label}</div><div className="text-xs leading-tight" style={{color:C.inkSoft,fontSize:10}}>{SCEN[v].sub}</div></button>);})}</div>
        {kid.scenario==="zins"&&(<div className="mt-3 flex items-center gap-2 text-sm"><span style={{color:C.inkSoft}}>Zins pro Periode</span>
          <input type="number" min="0" max="50" value={kid.ratePct} onChange={(e)=>setRate(Math.max(0,Math.min(50,Number(e.target.value)||0)))} className="w-16 rounded-lg px-2 py-1 text-right" style={{border:`1px solid ${C.line}`}}/><span style={{color:C.inkSoft}}>%</span></div>)}
        {kid.scenario==="smi"&&<div className="mt-2 text-xs" style={{color:C.inkSoft}}>Folgt einer Stichprobe echter SMI-Bewegungen.</div>}
      </div>)}
    </Card>

    <Card title="Aufteilung beim Eingang">
      <div className="mb-3 flex items-center justify-between"><div><div className="text-sm font-600">{kid.name} darf selbst aufteilen</div>
        <div className="text-xs" style={{color:C.inkSoft}}>{kid.allocLocked?"Aus: feste Aufteilung unten gilt":"An: Kind verteilt selbst"}</div></div><Toggle on={!kid.allocLocked} onChange={onToggleLock}/></div>
      <div style={{opacity:kid.allocLocked?1:0.5,pointerEvents:kid.allocLocked?"auto":"none"}}>
        <div className="mb-1 text-xs font-600" style={{color:C.inkSoft}}>Feste Aufteilung</div>
        <AllocSliders keys={potsOf(kid)} value={kid.alloc} onChange={onAlloc}/></div>
    </Card>

    <Card title="Ämtli" action={<button onClick={()=>onEditChore(null)} className="flex items-center gap-1 text-sm font-600" style={{color:C.brand}}><Plus size={15}/>neu</button>}>
      {kid.chores.length===0&&<div className="text-xs" style={{color:C.inkSoft}}>Noch keine Ämtli.</div>}
      <div className="space-y-2">{kid.chores.map((c)=>(
        <div key={c.id} className="flex items-center justify-between text-sm">
          <span>{c.label} · <span style={{color:C.inkSoft}}>{fr(c.reward)}</span></span>
          <span className="flex items-center gap-1.5">
            <button onClick={()=>onChore(c)} className="rounded-full px-3 py-1 text-xs font-600" style={{background:tint(C.brand,0.12),color:C.brand}}>erledigt</button>
            <button onClick={()=>onEditChore(c)} className="grid h-7 w-7 place-items-center rounded-lg" style={{border:`1px solid ${C.line}`}}><Pencil size={13}/></button>
            <button onClick={()=>onDelChore(c.id)} className="grid h-7 w-7 place-items-center rounded-lg" style={{border:`1px solid ${C.line}`,color:POTS.guteTat.color}}><Trash2 size={13}/></button>
          </span></div>))}</div>
    </Card>

    <button onClick={onDeleteKid} className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-600" style={{color:POTS.guteTat.color,border:`1px solid ${tint(POTS.guteTat.color,0.3)}`}}>
      <Trash2 size={16}/> {kid.name} löschen</button>

    <History txns={kid.txns}/>
  </div>);
}
function Card({ title, hint, action, children }) {
  return (<div className="mt-4 rounded-2xl p-4" style={{background:"#fff",border:`1px solid ${C.line}`}}>
    <div className="mb-2 flex items-center justify-between"><div><div className="text-sm font-600">{title}</div>{hint&&<div className="text-xs" style={{color:C.inkSoft}}>{hint}</div>}</div>{action}</div>{children}</div>);
}
function ActionBtn({ icon: Icon, label, sub, onClick }) {
  return (<button onClick={onClick} className="rounded-2xl p-4 text-left" style={{background:"#fff",border:`1px solid ${C.line}`}}>
    <span className="grid h-9 w-9 place-items-center rounded-xl" style={{background:tint(C.brand,0.12),color:C.brand}}><Icon size={18}/></span>
    <div className="mt-2 text-sm font-700">{label}</div><div className="text-xs" style={{color:C.inkSoft}}>{sub}</div></button>);
}
function History({ txns }) {
  if(!txns?.length) return null;
  return (<div className="mt-5"><div className="mb-2 text-sm font-600">Verlauf</div><div className="space-y-1.5">
    {txns.slice(0,8).map((t)=>{const pos=t.amount>=0;return(
      <div key={t.id} className="flex items-center justify-between rounded-xl px-3 py-2 text-sm" style={{background:"#fff",border:`1px solid ${C.line}`}}>
        <span><span className="font-600">{t.type}</span> <span style={{color:C.inkSoft}}>· {t.note}</span></span>
        <span className="font-display font-700" style={{color:pos?C.brand:POTS.ausgeben.color}}>{pos?"+":""}{fr(t.amount).replace("Fr. ","")}</span></div>);})}
  </div></div>);
}

/* ---------- Modals ---------- */
function Shell({ children, onClose }) {
  return (<div className="fixed inset-0 z-40 flex items-end justify-center p-3 sm:items-center" style={{background:"rgba(20,16,12,0.45)"}} onClick={onClose}>
    <div className="w-full max-w-md rounded-3xl p-5" style={{background:C.card}} onClick={(e)=>e.stopPropagation()}>{children}</div></div>);
}
function ModalHead({ title, onClose }) {
  return (<div className="mb-3 flex items-center justify-between"><div className="font-display text-lg font-700">{title}</div>
    <button onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full" style={{background:tint(C.ink,0.06)}}><X size={16}/></button></div>);
}
function PinInput({ value, onChange, placeholder }) {
  return (<input type="password" inputMode="numeric" maxLength={4} value={value} onChange={(e)=>onChange(e.target.value.replace(/\D/g,"").slice(0,4))} placeholder={placeholder||"••••"}
    className="w-full rounded-xl px-3 py-3 text-center text-2xl tracking-widest" style={{border:`1px solid ${C.line}`,letterSpacing:"0.4em"}} />);
}
function SetPin({ onClose, onSave }) {
  const [pin,setPin]=useState(""); const [pin2,setPin2]=useState(""); const [step,setStep]=useState(1);
  const ok=pin.length===4&&pin===pin2;
  return (<Shell onClose={onClose}><ModalHead title="Eltern-PIN festlegen" onClose={onClose}/>
    <p className="-mt-1 mb-4 text-sm" style={{color:C.inkSoft}}>Mit diesem PIN öffnest du die Eltern-Ansicht. Kinder kennen ihn nicht.</p>
    {step===1?(<><div className="mb-1 text-xs font-600" style={{color:C.inkSoft}}>PIN wählen (4 Ziffern)</div>
      <PinInput value={pin} onChange={setPin}/>
      <button disabled={pin.length!==4} onClick={()=>setStep(2)} className="mt-4 w-full rounded-2xl py-3 font-700 text-white" style={{background:pin.length===4?C.brand:C.line}}>Weiter</button></>
    ):(<><div className="mb-1 text-xs font-600" style={{color:C.inkSoft}}>PIN wiederholen</div>
      <PinInput value={pin2} onChange={setPin2}/>
      {pin2.length===4&&!ok&&<div className="mt-1 text-xs text-center" style={{color:POTS.guteTat.color}}>PIN stimmt nicht überein.</div>}
      <button disabled={!ok} onClick={()=>onSave(pin)} className="mt-4 w-full rounded-2xl py-3 font-700 text-white" style={{background:ok?C.brand:C.line}}>PIN speichern & entsperren</button></>)}
  </Shell>);
}
function EnterPin({ kid, onClose, onSuccess }) {
  const [pin,setPin]=useState(""); const [err,setErr]=useState(false);
  useEffect(()=>{ if(pin.length===4){ if(pin===kid.pin){onSuccess();}else{setErr(true);setTimeout(()=>{setPin("");setErr(false);},800);} } },[pin]);
  return (<Shell onClose={onClose}><ModalHead title="Eltern-PIN eingeben" onClose={onClose}/>
    <p className="-mt-1 mb-4 text-sm" style={{color:C.inkSoft}}>Gib den 4-stelligen Eltern-PIN ein.</p>
    <PinInput value={pin} onChange={setPin}/>
    {err&&<div className="mt-2 text-center text-sm font-600" style={{color:POTS.guteTat.color}}>Falscher PIN.</div>}
  </Shell>);
}
function Unlock({ onClose, onBuy }) {
  return (<Shell onClose={onClose}>
    <div className="mb-2 grid h-12 w-12 place-items-center rounded-2xl" style={{background:tint(C.brand,0.12)}}><Lock size={22} color={C.brand}/></div>
    <div className="font-display text-xl font-700">Einmalig freischalten</div>
    <p className="mt-1 text-sm" style={{color:C.inkSoft}}>Alle Funktionen, alle Kinder, für immer. <b>Kein Abo</b>, keine Folgekosten.</p>
    <div className="my-4 flex items-baseline gap-2"><span className="font-display text-3xl font-700">CHF 12.–</span><span className="text-sm" style={{color:C.inkSoft}}>einmalig</span></div>
    <button onClick={onBuy} className="w-full rounded-2xl py-3 font-700 text-white" style={{background:C.brand}}>Jetzt freischalten</button>
    <button onClick={onClose} className="mt-2 w-full rounded-2xl py-2.5 text-sm font-600" style={{color:C.inkSoft}}>Später</button>
    <div className="mt-2 text-center text-xs" style={{color:C.inkSoft}}>Demo – keine echte Zahlung.</div></Shell>);
}
function AddKid({ onClose, onAdd }) {
  const [name,setName]=useState(""); const [inv,setInv]=useState(true);
  const [pin,setPin]=useState(""); const [pin2,setPin2]=useState("");
  const [days,setDays]=useState(7); const [amount,setAmount]=useState("");
  const pinOk=pin.length===4&&pin===pin2; const amtV=Number(amount);
  return (<Shell onClose={onClose}><ModalHead title="Kind hinzufügen" onClose={onClose}/>
    <div className="space-y-3">
      <div><div className="mb-1 text-xs font-600" style={{color:C.inkSoft}}>Name</div>
        <input autoFocus value={name} onChange={(e)=>setName(e.target.value)} placeholder="z.B. Lena" className="w-full rounded-xl px-3 py-2.5" style={{border:`1px solid ${C.line}`}}/></div>
      <div className="flex items-center justify-between rounded-xl p-3" style={{border:`1px solid ${C.line}`}}>
        <div><div className="text-sm font-600">Investier-Topf</div><div className="text-xs" style={{color:C.inkSoft}}>jederzeit änderbar</div></div><Toggle on={inv} onChange={setInv}/></div>
      <div className="grid grid-cols-2 gap-2">
        <div><div className="mb-1 text-xs font-600" style={{color:C.inkSoft}}>Periode (Tage)</div>
          <input type="number" min="1" max="365" value={days} onChange={(e)=>setDays(Math.max(1,Number(e.target.value)||7))} className="w-full rounded-xl px-3 py-2.5 text-right" style={{border:`1px solid ${C.line}`}}/></div>
        <div><div className="mb-1 text-xs font-600" style={{color:C.inkSoft}}>Betrag (Fr.)</div>
          <input type="number" min="0" step="0.5" value={amount} onChange={(e)=>setAmount(e.target.value)} placeholder="0.00" className="w-full rounded-xl px-3 py-2.5 text-right" style={{border:`1px solid ${C.line}`}}/></div>
      </div>
      <div><div className="mb-1 text-xs font-600" style={{color:C.inkSoft}}>Eltern-PIN (4 Ziffern)</div>
        <PinInput value={pin} onChange={setPin} placeholder="PIN wählen"/></div>
      <div><div className="mb-1 text-xs font-600" style={{color:C.inkSoft}}>PIN wiederholen</div>
        <PinInput value={pin2} onChange={setPin2} placeholder="PIN bestätigen"/>
        {pin2.length===4&&!pinOk&&<div className="mt-1 text-xs text-center" style={{color:POTS.guteTat.color}}>PIN stimmt nicht überein.</div>}</div>
    </div>
    <button disabled={!name.trim()||!pinOk||!(amtV>0)} onClick={()=>onAdd(name.trim(),inv,pin,days,amtV)} className="mt-5 w-full rounded-2xl py-3 font-700 text-white" style={{background:name.trim()&&pinOk&&amtV>0?C.brand:C.line}}>Hinzufügen</button>
  </Shell>);
}
function PeriodModal({ kid, onClose, onSave }) {
  const [days,setDays]=useState(kid.periodDays||7); const [amount,setAmount]=useState(kid.periodAmount||"");
  const amtV=Number(amount);
  return (<Shell onClose={onClose}><ModalHead title="Sackgeld-Periode" onClose={onClose}/>
    <p className="-mt-1 mb-4 text-sm" style={{color:C.inkSoft}}>Wie oft und wie viel bekommt {kid.name}? Die nächste Periode startet ab heute neu.</p>
    <div className="grid grid-cols-2 gap-3">
      <div><div className="mb-1 text-xs font-600" style={{color:C.inkSoft}}>Alle X Tage</div>
        <input type="number" min="1" max="365" value={days} onChange={(e)=>setDays(Math.max(1,Number(e.target.value)||1))} className="w-full rounded-xl px-3 py-2.5 text-right text-lg" style={{border:`1px solid ${C.line}`}}/></div>
      <div><div className="mb-1 text-xs font-600" style={{color:C.inkSoft}}>Betrag Fr.</div>
        <input type="number" min="0" step="0.5" value={amount} onChange={(e)=>setAmount(e.target.value)} placeholder="0.00" className="w-full rounded-xl px-3 py-2.5 text-right text-lg" style={{border:`1px solid ${C.line}`}}/></div>
    </div>
    <button disabled={!(amtV>0&&days>0)} onClick={()=>onSave(days,amtV)} className="mt-4 w-full rounded-2xl py-3 font-700 text-white" style={{background:amtV>0&&days>0?C.brand:C.line}}>Speichern</button>
  </Shell>);
}
function AmountModal({ title, hint, cta, onClose, onSubmit, withNote, notePh }) {
  const [a,setA]=useState(""); const [n,setN]=useState(""); const v=Number(a);
  return (<Shell onClose={onClose}><ModalHead title={title} onClose={onClose}/>
    {hint&&<p className="-mt-1 mb-3 text-sm" style={{color:C.inkSoft}}>{hint}</p>}
    <div className="flex items-center gap-2"><span className="text-lg font-600" style={{color:C.inkSoft}}>Fr.</span>
      <input autoFocus type="number" min="0" step="0.5" value={a} onChange={(e)=>setA(e.target.value)} placeholder="0.00" className="w-full rounded-xl px-3 py-2.5 text-lg" style={{border:`1px solid ${C.line}`}}/></div>
    {withNote&&<input value={n} onChange={(e)=>setN(e.target.value)} placeholder={notePh} className="mt-3 w-full rounded-xl px-3 py-2.5" style={{border:`1px solid ${C.line}`}}/>}
    <button disabled={!(v>0)} onClick={()=>onSubmit(v,n)} className="mt-4 w-full rounded-2xl py-3 font-700 text-white" style={{background:v>0?C.brand:C.line}}>{cta}</button></Shell>);
}
function AllocModal({ kid, onClose, onConfirm }) {
  const keys=potsOf(kid); const [pct,setPct]=useState(()=>{const o={};keys.forEach((k)=>(o[k]=kid.alloc[k]??0));return o;});
  const total=keys.reduce((a,k)=>a+(pct[k]||0),0); const amount=kid.pendingAlloc; const ok=total===100;
  const splits={};let used=0;keys.forEach((k,i)=>{splits[k]=i===keys.length-1?r2(amount-used):r2(amount*(pct[k]||0)/100);used+=splits[k];});
  return (<Shell onClose={onClose}><ModalHead title={`${fr(amount)} aufteilen`} onClose={onClose}/>
    <p className="-mt-1 mb-3 text-sm" style={{color:C.inkSoft}}>{kid.pendingAllocNote} · verteile auf deine Töpfe.</p>
    <AllocSliders keys={keys} value={pct} onChange={setPct}/>
    <div className="mt-2 space-y-1">{keys.map((k)=>(<div key={k} className="flex justify-between text-xs" style={{color:C.inkSoft}}><span>{POTS[k].label}</span><span className="font-600">{fr(splits[k])}</span></div>))}</div>
    <button disabled={!ok} onClick={()=>onConfirm(splits)} className="mt-3 w-full rounded-2xl py-3 font-700 text-white" style={{background:ok?C.brand:C.line}}>{ok?"In die Töpfe legen":"Erst 100 % verteilen"}</button></Shell>);
}
function SpendModal({ kid, onClose, onRequest }) {
  const [a,setA]=useState(""); const [n,setN]=useState(""); const v=Number(a); const max=kid.pots.ausgeben; const ok=v>0&&v<=max;
  return (<Shell onClose={onClose}><ModalHead title="Ich möchte ausgeben" onClose={onClose}/>
    <p className="-mt-1 mb-3 text-sm" style={{color:C.inkSoft}}>Im Topf «Ausgeben»: <b>{fr(max)}</b>. Mehr geht nicht.</p>
    <div className="flex items-center gap-2"><span className="text-lg font-600" style={{color:C.inkSoft}}>Fr.</span>
      <input autoFocus type="number" min="0" step="0.5" value={a} onChange={(e)=>setA(e.target.value)} placeholder="0.00" className="w-full rounded-xl px-3 py-2.5 text-lg" style={{border:`1px solid ${v>max?POTS.ausgeben.color:C.line}`}}/></div>
    {v>max&&<div className="mt-1 text-xs" style={{color:POTS.ausgeben.color}}>So viel hast du im Ausgeben-Topf nicht.</div>}
    <input value={n} onChange={(e)=>setN(e.target.value)} placeholder="Wofür? z.B. Glace" className="mt-3 w-full rounded-xl px-3 py-2.5" style={{border:`1px solid ${C.line}`}}/>
    <button disabled={!ok} onClick={()=>onRequest(v,n)} className="mt-4 w-full rounded-2xl py-3 font-700 text-white" style={{background:ok?POTS.ausgeben.color:C.line}}>Antrag an Mama/Papa</button></Shell>);
}
function GoalModal({ kid, onClose, onSave }) {
  const [l,setL]=useState(kid.goal?.label||""); const [t,setT]=useState(kid.goal?.target||""); const tv=Number(t);
  return (<Shell onClose={onClose}><ModalHead title="Sparziel" onClose={onClose}/>
    <input autoFocus value={l} onChange={(e)=>setL(e.target.value)} placeholder="Wofür sparst du? z.B. Lego" className="w-full rounded-xl px-3 py-2.5" style={{border:`1px solid ${C.line}`}}/>
    <div className="mt-3 flex items-center gap-2"><span className="text-lg font-600" style={{color:C.inkSoft}}>Fr.</span>
      <input type="number" min="0" step="1" value={t} onChange={(e)=>setT(e.target.value)} placeholder="Zielbetrag" className="w-full rounded-xl px-3 py-2.5 text-lg" style={{border:`1px solid ${C.line}`}}/></div>
    <button disabled={!(tv>0&&l.trim())} onClick={()=>onSave(l.trim(),tv)} className="mt-4 w-full rounded-2xl py-3 font-700 text-white" style={{background:tv>0&&l.trim()?POTS.sparen.color:C.line}}>Ziel setzen</button>
    {kid.goal&&<button onClick={()=>onSave("",0)} className="mt-2 w-full py-2 text-sm font-600" style={{color:C.inkSoft}}>Ziel entfernen</button>}</Shell>);
}
function ManagePotModal({ kid, from, onClose, onMove }) {
  const fromPot=POTS[from]; const [amt,setAmt]=useState(""); const [to,setTo]=useState("cash");
  const v=Number(amt); const max=kid.pots[from]; const ok=v>0&&v<=max; const targets=potsOf(kid).filter((p)=>p!==from);
  return (<Shell onClose={onClose}><ModalHead title={`Topf: ${fromPot.label}`} onClose={onClose}/>
    <div className="mb-3 text-sm" style={{color:C.inkSoft}}>Aktuell <b style={{color:C.ink}}>{fr(max)}</b>.</div>
    <div className="flex items-center gap-2"><span className="text-lg font-600" style={{color:C.inkSoft}}>Fr.</span>
      <input autoFocus type="number" min="0" step="0.5" value={amt} onChange={(e)=>setAmt(e.target.value)} placeholder="0.00" className="w-full rounded-xl px-3 py-2.5 text-lg" style={{border:`1px solid ${v>max?POTS.ausgeben.color:C.line}`}}/>
      <button onClick={()=>setAmt(String(max))} className="shrink-0 rounded-xl px-3 py-2.5 text-sm font-600" style={{border:`1px solid ${C.line}`}}>Alles</button></div>
    <div className="mt-3 text-xs font-600" style={{color:C.inkSoft}}>Ziel</div>
    <div className="mt-1.5 flex flex-wrap gap-1.5">
      <button onClick={()=>setTo("cash")} className="rounded-full px-3 py-1.5 text-sm font-600" style={{background:to==="cash"?C.ink:"#fff",color:to==="cash"?"#fff":C.ink,border:`1px solid ${to==="cash"?C.ink:C.line}`}}>Auszahlen (raus)</button>
      {targets.map((p)=>(<button key={p} onClick={()=>setTo(p)} className="rounded-full px-3 py-1.5 text-sm font-600" style={{background:to===p?POTS[p].color:"#fff",color:to===p?"#fff":POTS[p].color,border:`1px solid ${to===p?POTS[p].color:C.line}`}}>{POTS[p].label}</button>))}</div>
    <button disabled={!ok} onClick={()=>onMove(from,to,v)} className="mt-4 w-full rounded-2xl py-3 font-700 text-white" style={{background:ok?C.brand:C.line}}>{to==="cash"?"Auszahlen":`Umbuchen zu ${POTS[to].label}`}</button></Shell>);
}
function ChoreModal({ chore, onClose, onSave }) {
  const [l,setL]=useState(chore?.label||""); const [r,setR]=useState(chore?.reward??""); const rv=Number(r);
  return (<Shell onClose={onClose}><ModalHead title={chore?"Ämtli bearbeiten":"Neues Ämtli"} onClose={onClose}/>
    <input autoFocus value={l} onChange={(e)=>setL(e.target.value)} placeholder="Aufgabe, z.B. Abfall raustragen" className="w-full rounded-xl px-3 py-2.5" style={{border:`1px solid ${C.line}`}}/>
    <div className="mt-3 flex items-center gap-2"><span className="text-sm font-600" style={{color:C.inkSoft}}>Belohnung Fr.</span>
      <input type="number" min="0" step="0.5" value={r} onChange={(e)=>setR(e.target.value)} placeholder="0.00" className="w-28 rounded-xl px-3 py-2.5 text-right" style={{border:`1px solid ${C.line}`}}/></div>
    <button disabled={!(l.trim()&&rv>0)} onClick={()=>onSave({id:chore?.id,label:l.trim(),reward:rv})} className="mt-4 w-full rounded-2xl py-3 font-700 text-white" style={{background:l.trim()&&rv>0?C.brand:C.line}}>{chore?"Speichern":"Anlegen"}</button></Shell>);
}
function ConfirmModal({ title, text, cta, danger, onClose, onConfirm }) {
  return (<Shell onClose={onClose}><ModalHead title={title} onClose={onClose}/>
    <p className="-mt-1 mb-5 text-sm" style={{color:C.inkSoft}}>{text}</p>
    <button onClick={onConfirm} className="w-full rounded-2xl py-3 font-700 text-white" style={{background:danger?POTS.guteTat.color:C.brand}}>{cta}</button>
    <button onClick={onClose} className="mt-2 w-full py-2.5 text-sm font-600" style={{color:C.inkSoft}}>Abbrechen</button></Shell>);
}

/* ---------- Konfetti & Styles ---------- */
function Confetti() {
  const cols=[POTS.ausgeben.color,POTS.sparen.color,POTS.investieren.color,POTS.guteTat.color,"#F2C14E"];
  return (<div className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
    {Array.from({length:26}).map((_,i)=>(<span key={i} className="confetti-bit" style={{left:(Math.random()*100)+"%",background:cols[i%cols.length],animationDelay:(Math.random()*0.5)+"s",width:8,height:12,top:"-16px",position:"absolute",borderRadius:2}}/>))}
    <div className="absolute inset-x-0 top-1/3 text-center"><span className="font-display text-2xl font-700" style={{color:POTS.sparen.color}}>Sparziel erreicht! 🎉</span></div></div>);
}
function StyleBlock() {
  return (<style>{`
    @import url('https://fonts.googleapis.com/css2?family=Fredoka:wght@400;500;600;700&family=Inter:wght@400;500;600&display=swap');
    .font-display{font-family:'Fredoka',ui-rounded,'SF Pro Rounded',system-ui,sans-serif;}
    .font-body{font-family:'Inter',system-ui,-apple-system,Segoe UI,sans-serif;}
    .font-600{font-weight:600}.font-700{font-weight:700}
    *:focus-visible{outline:3px solid ${C.brand};outline-offset:2px;}
    input[type=number]{-moz-appearance:textfield}
    input[type=password]{letter-spacing:0.3em}
    @keyframes cf{0%{transform:translateY(0) rotate(0);opacity:1}100%{transform:translateY(110vh) rotate(540deg);opacity:0.9}}
    .confetti-bit{animation:cf 2.4s linear forwards}
    @media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
  `}</style>);
}

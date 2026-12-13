/* ============================================================
   baby's fun! おうちごはん フェーズ0 共通データ
   ・保護者画面／園の入力画面／Sketchbook管理画面で共通
   ・DBは未定のため、いまはブラウザの保存領域（localStorage）を共通の置き場にしている
     → 同じブラウザで3画面を開くと、入力→表示→計測がつながる
   ・本番では BF.store の読み書きを API に差し替える
   ============================================================ */
const BF = (() => {
  const KEY = 'bf_phase0_v1';
  const DATE = '2026-11-10';            // デモ用の固定日付（献立Labo 11月データに合わせる）
  const DATE_LABEL = '11月10日（火）';
  const FACILITY = { id:'himawari', name:'ひまわり保育園', code:'BF-0001', labo:'K1001' };  // labo＝献立Laboの園ID（試作用の仮の値）

  const CLASSES = [
    { id:'hiyoko', name:'ひよこ組', age:'0歳' },
    { id:'risu',   name:'りす組',   age:'1歳' },
    { id:'usagi',  name:'うさぎ組', age:'2歳' }
  ];

  /* 園児名簿（本番は献立Labo・園児サポートから取得）。family は保護者リンクのID */
  const CHILDREN = [
    { id:'yui',    name:'田中 ゆい',   call:'ゆいちゃん',   cls:'hiyoko', age:'9ヶ月',    type:'baby',   stage:'中期',   allergy:['卵'],  family:'tanaka' },
    { id:'rin',    name:'伊藤 りん',   call:'りんちゃん',   cls:'hiyoko', age:'10ヶ月',   type:'baby',   stage:'後期',   allergy:[],      family:'ito' },
    { id:'mei',    name:'鈴木 めい',   call:'めいちゃん',   cls:'hiyoko', age:'7ヶ月',    type:'baby',   stage:'中期',   allergy:[],      family:'suzuki' },
    { id:'kou',    name:'山本 こう',   call:'こうくん',     cls:'hiyoko', age:'11ヶ月',   type:'baby',   stage:'後期',   allergy:[],      family:null },
    { id:'saki',   name:'中村 さき',   call:'さきちゃん',   cls:'hiyoko', age:'8ヶ月',    type:'baby',   stage:'中期',   allergy:[],      family:null },
    { id:'himari', name:'加藤 ひまり', call:'ひまりちゃん', cls:'risu',   age:'1歳5ヶ月', type:'baby',   stage:'完了期', allergy:['小麦'], family:'kato' },
    { id:'hinata', name:'佐藤 ひなた', call:'ひなたちゃん', cls:'risu',   age:'1歳',      type:'infant', allergy:[],      family:'sato' },
    { id:'haruto', name:'小林 はると', call:'はるとくん',   cls:'risu',   age:'1歳8ヶ月', type:'infant', allergy:[],      family:null },
    { id:'mio',    name:'吉田 みお',   call:'みおちゃん',   cls:'risu',   age:'1歳3ヶ月', type:'infant', allergy:['乳'],  family:null },
    { id:'sora',   name:'山田 そら',   call:'そらくん',     cls:'risu',   age:'1歳10ヶ月',type:'infant', allergy:[],      family:null },
    { id:'hana',   name:'田中 はな',   call:'はなちゃん',   cls:'usagi',  age:'2歳',      type:'infant', allergy:[],      family:'tanaka' },
    { id:'sosuke', name:'伊藤 そうすけ', call:'そうすけくん', cls:'usagi', age:'2歳',     type:'infant', allergy:[],      family:'ito' },
    { id:'yuto',   name:'佐々木 ゆうと', call:'ゆうとくん', cls:'usagi',  age:'2歳4ヶ月', type:'infant', allergy:[],      family:null },
    { id:'aoi',    name:'松本 あおい', call:'あおいちゃん', cls:'usagi',  age:'2歳6ヶ月', type:'infant', allergy:['卵'],  family:null },
    { id:'kenta',  name:'井上 けんた', call:'けんたくん',   cls:'usagi',  age:'2歳2ヶ月', type:'infant', allergy:[],      family:null },
    { id:'sakura', name:'木村 さくら', call:'さくらちゃん', cls:'usagi',  age:'2歳9ヶ月', type:'infant', allergy:[],      family:null }
  ];

  /* 11/10 の献立（献立Labo）。ing は「残した食材」の候補 */
  const MENUS = {
    baby: {
      lunch: [
        { n:'7倍がゆ', alt:{ '完了期':'軟飯' }, ing:['おかゆ'] },
        { n:'白身魚とかぼちゃのとろとろ煮', ing:['白身魚','かぼちゃ'], first:true },
        { n:'野菜スープ', ing:['にんじん','たまねぎ','キャベツ'] }
      ],
      snack: [ { n:'りんごのすりおろし', ing:['りんご'] } ]
    },
    infant: {
      lunch: [
        { n:'鶏とほうれん草の和風スパゲティ', ing:['鶏肉','玉ねぎ','ほうれん草'], sub:{ '小麦':'ごはん' } },
        { n:'シーチキンサラダ', ing:['ツナ','にんじん','キャベツ','きゅうり'], sub:{ '卵':'卵不使用マヨドレ' } },
        { n:'プリン・スキムミルク', ing:['プリン','スキムミルク'], sub:{ '乳':'豆乳プリン・麦茶' } }
      ],
      snack: [
        { n:'にんじんおかかおにぎり', ing:['ごはん','にんじん','かつお節'] },
        { n:'パリパリ昆布', ing:['昆布'] }
      ]
    }
  };
  const MEALS = [ { id:'lunch', name:'昼食', time:'11:00' }, { id:'snack', name:'おやつ', time:'15:00' } ];
  const AMOUNTS = ['おかわり','完食','ほぼ完食','半分','少し','食べず'];
  const FULL = a => a==='おかわり' || a==='完食' || a==='ほぼ完食';
  const REASONS = ['苦手そう','時間切れ','眠そう','体調','その他'];
  const PHRASES = ['よく食べました','初めての食材も問題なく食べました','自分でスプーンを持って食べました','眠くなって少なめでした','おかわりしました','苦手な野菜もひと口がんばりました'];
  const SEND_DEADLINE = '16:30';

  const dishesFor = (c, meal) => {
    const base = (c.type==='baby' ? MENUS.baby : MENUS.infant)[meal] || [];
    return base.map(d => {
      let n = d.alt && d.alt[c.stage] ? d.alt[c.stage] : d.n;
      const subAl = d.sub ? c.allergy.find(a => d.sub[a]) : null;
      return { key:d.n, n, ing:d.ing, first:!!d.first, sub: subAl ? { al:subAl, to:d.sub[subAl] } : null };
    });
  };

  /* ---- 保存 ---- */
  const blank = () => ({ records:{}, events:[], msgs:[], staff:{ tutorial:false } });
  let mem = null;
  function load(){
    if (mem) return mem;
    try { mem = JSON.parse(localStorage.getItem(KEY)) || blank(); } catch(e){ mem = blank(); }
    if (!mem.records) mem = blank();
    return mem;
  }
  function save(){ try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch(e){} }
  function reload(){ mem = null; const r = load(); if (typeof applyRoster==='function') applyRoster(); return r; }
  function reset(){ mem = blank(); save(); try { localStorage.removeItem('bf_phase0_photos_v1'); } catch(e){} pmem = null; applyRoster(); }

  const rk = (date, id) => date + '|' + id;
  function getRec(id, date){ return load().records[rk(date||DATE, id)] || null; }
  function ensureRec(id, date){
    const s = load(), k = rk(date||DATE, id);
    if (!s.records[k]) s.records[k] = { meals:{ lunch:{}, snack:{} }, milk:[], comment:'', absent:false, status:'draft', updatedAt:null, sentAt:null };
    return s.records[k];
  }
  function touch(rec){ rec.updatedAt = nowISO(); if (rec.status==='sent') rec.status = 'edited'; save(); }

  function mealDone(c, rec, meal){
    if (!rec) return false;
    const m = rec.meals[meal] || {};
    return dishesFor(c, meal).every(d => m[d.key] && m[d.key].a);
  }
  function childState(c, date){
    const r = getRec(c.id, date);
    if (r && r.absent) return 'absent';
    if (r && (r.status==='sent')) return 'sent';
    if (r && r.status==='edited') return 'edited';
    if (mealDone(c, r, 'lunch')) return 'ready';
    return 'todo';
  }

  /* ---- 計測イベント ---- */
  function nowISO(){
    // デモ日付＋現在時刻（端末の時刻）で記録する
    const n = new Date();
    return DATE + 'T' + String(n.getHours()).padStart(2,'0') + ':' + String(n.getMinutes()).padStart(2,'0') + ':' + String(n.getSeconds()).padStart(2,'0');
  }
  function log(type, params){
    const s = load();
    s.events.push(Object.assign({ t:nowISO(), type }, actor||{}, params||{}));
    if (s.events.length > 3000) s.events = s.events.slice(-3000);
    save();
  }
  const EVENTS = [
    { name:'staff_login',       surface:'園',     trigger:'保育園ID＋保育士PINでログインした', params:'facility, staff',       kpi:'—' },
    { name:'staff_account',     surface:'園',     trigger:'保育士アカウントを追加・PIN再発行・停止した', params:'facility, action',  kpi:'—' },
    { name:'staff_open',        surface:'園',     trigger:'入力画面を開いた',                 params:'class',                 kpi:'—' },
    { name:'tutorial_complete', surface:'園',     trigger:'チュートリアルを最後まで見た',     params:'step数',               kpi:'導入時のつまずき' },
    { name:'record_bulk',       surface:'園',     trigger:'「まとめて完食」を押した',         params:'class, meal, 人数',     kpi:'入力時間' },
    { name:'record_input',      surface:'園',     trigger:'量・残した食材・理由を入力した',   params:'child, meal, dish, 量', kpi:'食材単位の記録率' },
    { name:'photo_upload',      surface:'園',     trigger:'食後（または配膳見本）の写真を撮った', params:'child, meal, 種類', kpi:'写真入力の利用率' },
    { name:'ai_analyze',        surface:'園',     trigger:'写真をAIで解析した',               params:'child, meal, 秒数, 成否', kpi:'入力時間・解析の成功率' },
    { name:'ai_apply',          surface:'園',     trigger:'AIの結果を反映した（量／ひとこと／写真）', params:'child, 反映した項目, 直した料理数', kpi:'AIの一致率（直された割合）' },
    { name:'record_send',       surface:'園',     trigger:'保護者に配信した',                 params:'class, 人数, 時刻',     kpi:'入力率・お迎え前配信率' },
    { name:'msg_read',          surface:'園',     trigger:'保護者からの連絡を既読にした',     params:'kind',                  kpi:'—' },
    { name:'app_open',          surface:'保護者', trigger:'家族リンクからアプリを開いた',     params:'family, 初回か',        kpi:'初回ログイン率・WAU' },
    { name:'screen_view',       surface:'保護者', trigger:'画面を切り替えた',                 params:'family, screen',        kpi:'エンゲージメント' },
    { name:'record_view',       surface:'保護者', trigger:'園が配信した今日の記録を見た',     params:'family, child',         kpi:'当日閲覧率' },
    { name:'food_check',        surface:'保護者', trigger:'食材チェックを記録した',           params:'family, child, 食材',   kpi:'食材チェック利用率' },
    { name:'home_note',         surface:'保護者', trigger:'おうちの様子を園に送った',   params:'family, kind',          kpi:'園との往復' },
    { name:'fac_issue',         surface:'管理',   trigger:'保育園を登録してIDを発番した',     params:'facility, code',        kpi:'—' },
    { name:'child_edit',        surface:'管理',   trigger:'園児を追加・編集・退園にした',     params:'child, 変更した項目',   kpi:'データ鮮度' },
    { name:'roster_import',     surface:'管理',   trigger:'献立Laboの園児CSVを取り込んだ',    params:'施設, 新規・更新・退園の件数', kpi:'データ鮮度（年1回）' },
    { name:'home_log',          surface:'保護者', trigger:'おうちの食事を記録した',           params:'family, child, 時間帯, 食材, 量', kpi:'家庭の食事記録率（データ販売の基礎）' },
    { name:'home_photo',        surface:'保護者', trigger:'おうちごはんの写真（食べる前・後）を撮った', params:'family, child, 時間帯, 前/後', kpi:'家庭の食事記録率' },
    { name:'nutri_view',        surface:'保護者', trigger:'栄養レポートを見た',               params:'family, child, 栄養素', kpi:'エンゲージメント' },
    { name:'shop_click',        surface:'保護者', trigger:'Green Beans へ遷移した',           params:'family, 商品',          kpi:'送客（Phase2以降）' }
  ];

  /* ---- 保護者 → 園 ---- */
  function addMsg(m){ const s = load(); s.msgs.unshift(Object.assign({ id:'m'+Date.now()+Math.floor(Math.random()*999), t:nowISO(), read:false }, m)); save(); }

  /* ---- 保護者画面向け：配信済みの記録だけを返す ---- */
  function parentRecord(childId){
    const c = CHILDREN.find(x => x.id===childId);
    const r = getRec(childId);
    if (!c || !r || !r.sentAt || r.absent) return null;
    const snap = r.sent || r;        // 配信時点のスナップショット
    const out = { meals:{}, milk:snap.milk||[], comment:snap.comment||'', sentAt:r.sentAt, photo: snap.photoShow ? (getPhoto(photoKey(childId,'lunch')) || getPhoto(photoKey(childId,'snack'))) : null };
    MEALS.forEach(m => { out.meals[m.id] = dishesFor(c, m.id).map(d => {
      const v = (snap.meals[m.id]||{})[d.key] || {};
      return { n:d.n, ing:d.ing, first:d.first, sub:d.sub, a:v.a||null, left:v.left||[], reason:v.reason||'' };
    }); });
    return out;
  }

  /* ---- 写真（記録とは別の置き場。本番はストレージに保存してURLだけDBに持つ） ---- */
  const PKEY = 'bf_phase0_photos_v1';
  let pmem = null;
  function photos(){ if (pmem) return pmem; try { pmem = JSON.parse(localStorage.getItem(PKEY)) || {}; } catch(e){ pmem = {}; } return pmem; }
  function setPhoto(key, dataUrl){
    const p = photos(); if (dataUrl) p[key] = dataUrl; else delete p[key];
    try { localStorage.setItem(PKEY, JSON.stringify(p)); return true; } catch(e){ delete p[key]; return false; }
  }
  const getPhoto = key => photos()[key] || null;
  const photoKey = (childId, meal, date) => (date||DATE) + '|' + childId + '|' + meal;
  const sampleKey = (cls, type, meal, date) => (date||DATE) + '|sample|' + cls + '|' + type + '|' + meal;
  function reloadPhotos(){ pmem = null; }

  /* ---- 献立Laboから取り込んだ園児名簿（あれば既定の名簿と差し替える） ---- */
  const DEFAULT_CHILDREN = CHILDREN.slice();
  function applyRoster(){
    const s = load();
    const list = s.roster && s.roster.children && s.roster.children.length ? s.roster.children.filter(c => c.active!==false && c.type!=='toddler' && c.facility===FACILITY.id) : DEFAULT_CHILDREN;
    CHILDREN.splice(0, CHILDREN.length, ...list);
  }
  applyRoster();
  /* デザイン確認用：今日の記録を「園から配信済み」の状態で入れる（記録があれば触らない） */
  function demoSeed(){
    CHILDREN.forEach((c, i) => { const rec = ensureRec(c.id); if (rec.sentAt) return;
      MEALS.forEach(m => dishesFor(c, m.id).forEach((d, j) => { rec.meals[m.id][d.key] = { a: (i%4===1 && j===1) ? '半分' : '完食', left:[], reason:'' }; }));
      rec.status = 'sent'; rec.sentAt = DATE + 'T15:10:00';
      rec.sent = JSON.parse(JSON.stringify({ meals:rec.meals, milk:rec.milk, comment:rec.comment, photoShow:false })); });
    save();
  }
  function saveRoster(children, meta){
    const s = load();
    const hist = (s.roster && s.roster.history) || [];
    s.roster = { children, importedAt:meta.at, file:meta.file, history:[meta].concat(hist).slice(0,20) };
    save(); applyRoster();
  }

  /* ============ 栄養（園＋おうち） ============
     ・値は「日本食品標準成分表」をもとにした1〜2歳の1食分の概算。本番は献立Laboの栄養計算に置き換える
     ・目標は「日本人の食事摂取基準」の1〜2歳／6〜11ヶ月の値を男女平均した目安（管理栄養士の確認前の仮置き） */
  const NUTS = [
    { k:'kcal', n:'エネルギー', u:'kcal' },
    { k:'p',    n:'たんぱく質', u:'g' },
    { k:'ca',   n:'カルシウム', u:'mg' },
    { k:'fe',   n:'鉄',         u:'mg' }
  ];
  const TARGET = { infant:{ kcal:925, p:20, ca:425, fe:4.5 }, baby:{ kcal:650, p:20, ca:250, fe:4.75 } };
  // [id, 名前, 区分, 1食分g, 100gあたり kcal, たんぱく質, Ca, 鉄, アレルギー, 赤黄緑, 離乳食で出せる段階]
  const FOOD_RAW = [
    ['rice','ごはん','主食',80,156,2.5,3,0.1,'','黄','完了期'],
    ['kayu','おかゆ','主食',80,65,1.1,1,0,'','黄','初期'],
    ['bread','食パン','主食',30,248,8.9,22,0.5,'小麦','黄','後期'],
    ['udon','うどん','主食',80,95,2.6,6,0.2,'小麦','黄','中期'],
    ['natto','納豆','主菜',20,190,16.5,90,3.3,'大豆','赤','後期'],
    ['tofu','豆腐','主菜',40,73,7.0,93,1.5,'大豆','赤','初期'],
    ['egg','卵','主菜',30,142,12.2,46,1.5,'卵','赤','中期'],
    ['chicken','鶏肉','主菜',30,190,16.6,5,0.6,'鶏肉','赤','中期'],
    ['pork','豚肉','主菜',30,171,20.5,4,0.7,'豚肉','赤','後期'],
    ['salmon','鮭','主菜',30,124,22.3,14,0.5,'さけ','赤','中期'],
    ['shirasu','しらす','主菜',10,113,24.5,280,0.4,'','赤','中期'],
    ['milk','牛乳','乳製品',100,61,3.3,110,0.02,'乳','赤','完了期'],
    ['yogurt','ヨーグルト','乳製品',70,56,3.6,120,0,'乳','赤','中期'],
    ['cheese','チーズ','乳製品',15,313,22.7,630,0.3,'乳','赤','後期'],
    ['formula','ミルク（育児用）','乳製品',150,66,1.5,49,0.78,'乳','赤','初期'],
    ['carrot','にんじん','副菜',20,35,0.7,28,0.2,'','緑','初期'],
    ['spinach','ほうれん草','副菜',20,23,2.6,69,0.9,'','緑','初期'],
    ['komatsuna','小松菜','副菜',20,14,1.6,150,2.1,'','緑','中期'],
    ['broccoli','ブロッコリー','副菜',20,30,3.9,41,0.9,'','緑','中期'],
    ['pumpkin','かぼちゃ','副菜',30,80,1.6,14,0.5,'','緑','初期'],
    ['tomato','トマト','副菜',20,20,0.7,7,0.2,'','緑','初期'],
    ['banana','バナナ','果物',50,93,1.1,6,0.3,'バナナ','緑','初期'],
    ['apple','りんご','果物',40,53,0.1,3,0.1,'りんご','緑','初期'],
    ['mikan','みかん','果物',50,49,0.7,21,0.2,'オレンジ','緑','中期'],
    ['misosoup','みそ汁（豆腐・わかめ）','汁物',100,27,2.0,20,0.4,'大豆','緑','後期']
  ];
  const STAGE_ORDER = ['初期','中期','後期','完了期'];
  const FOODS = FOOD_RAW.map(([id,n,cat,g,kcal,p,ca,fe,al,grp,st]) => ({ id, n, cat, g, grp, stage:st, al: al ? al.split('・') : [],
    kcal:kcal*g/100, p:p*g/100, ca:ca*g/100, fe:fe*g/100 }));
  const foodOK = (c, f) => !(f.al||[]).some(a => (c.allergy||[]).includes(a)) && (c.type!=='baby' || STAGE_ORDER.indexOf(f.stage) <= STAGE_ORDER.indexOf(c.stage||'完了期'));
  const portionScale = c => c.type==='baby' ? ({'初期':.3,'中期':.5,'後期':.7,'完了期':.85})[c.stage||'完了期'] : 1;
  // 園の昼食＋おやつを全部食べたときの量（1日分）。Ca・鉄は給与栄養目標からの概算（献立Labo連携後に実値へ）
  const EN_FULL = { infant:{ kcal:406, p:16.4, ca:225, fe:2.3 }, baby:{ kcal:180, p:7, ca:80, fe:1.0 } };
  const RATIO = { 'おかわり':1.1, '完食':1, 'ほぼ完食':.9, '半分':.5, '少し':.25, '食べず':0 };
  const AMT = [ ['全部',1], ['半分',.5], ['少し',.25] ];

  function homeLogs(childId, date){ const s = load(); s.home = s.home || {}; return s.home[(date||DATE)+'|'+childId] || []; }
  function addHomeLog(childId, date, item){ const s = load(); s.home = s.home || {}; const k = (date||DATE)+'|'+childId; (s.home[k] = s.home[k] || []).push(Object.assign({ t:nowISO() }, item)); save(); }
  function delHomeLog(childId, date, i){ const s = load(); const k = (date||DATE)+'|'+childId; if (s.home && s.home[k]){ s.home[k].splice(i,1); save(); } }

  const zero = () => ({ kcal:0, p:0, ca:0, fe:0 });
  const addN = (a, b, r) => { NUTS.forEach(x => a[x.k] += (b[x.k]||0) * (r==null?1:r)); return a; };
  function homeNut(c, date){
    const sc = portionScale(c), out = zero();
    homeLogs(c.id, date).forEach(l => { const f = FOODS.find(x=>x.id===l.food); if (f) addN(out, f, l.amt * (f.id==='formula' ? 1 : sc)); });
    return out;
  }
  function enNut(c, date){
    const r = getRec(c.id, date); if (!r || !r.sentAt || r.absent) return null;
    const snap = r.sent || r, out = zero();
    const vals = []; ['lunch','snack'].forEach(m => dishesFor(c, m).forEach(d => { const v = (snap.meals[m]||{})[d.key]; if (v && v.a) vals.push(RATIO[v.a]); }));
    if (vals.length) addN(out, EN_FULL[c.type==='baby'?'baby':'infant'], vals.reduce((a,b)=>a+b,0)/vals.length);
    const ml = (snap.milk||[]).reduce((a,x)=>a+x.ml,0); if (ml) addN(out, FOODS.find(f=>f.id==='formula'), ml/150);
    return out;
  }
  // 過去の日はサンプル（固定の乱数）。今日だけ実データ
  function seeded(str){ let h = 2166136261; for (const ch of str) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ t>>>15, 1|t); t ^= t + Math.imul(t ^ t>>>7, 61|t); return ((t ^ t>>>14)>>>0)/4294967296; }; }
  const LOW = { yui:'fe', hana:'ca', himari:'fe', hinata:'p', sosuke:'ca', rin:'fe', mei:'ca' };
  function history(c, days){
    const out = [], base = new Date(DATE+'T00:00:00');
    for (let i = days-1; i >= 0; i--){
      const d = new Date(base); d.setDate(d.getDate()-i);
      const ds = d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
      const label = (d.getMonth()+1)+'/'+d.getDate(), wd = d.getDay();
      if (i===0 || homeLogs(c.id, ds).length || getRec(c.id, ds)){ out.push({ date:ds, label, en:enNut(c, ds), home:homeNut(c, ds), sample:false, logs:homeLogs(c.id, ds).length }); continue; }
      const R = seeded(c.id+ds), tgt = TARGET[c.type==='baby'?'baby':'infant'], low = LOW[c.id];
      const en = wd===0 ? null : addN(zero(), EN_FULL[c.type==='baby'?'baby':'infant'], .6 + R()*.45);
      const home = zero(); NUTS.forEach(x => { const share = (wd===0 ? .95 : .55) * (x.k===low ? .45 + R()*.2 : .75 + R()*.35); home[x.k] = tgt[x.k] * share; });
      out.push({ date:ds, label, en, home, sample:true, logs:0 });
    }
    return out;
  }

  /* ---- 保育園IDの台帳（Sketchbook管理画面で発番。本番はDB） ---- */
  function facReg(){ const s = load(); return s.facReg && s.facReg.length ? s.facReg : [{ code:FACILITY.code, key:FACILITY.id, name:FACILITY.name, status:'p0', labo:FACILITY.labo }]; }
  function setFacReg(list){ const s = load(); s.facReg = list; save(); }
  /* 献立Laboの園IDでも、Sketchbookの保育園ID（BF-xxxx）でも見つける */
  function findFac(code){ const c = String(code||'').trim().toUpperCase(); if (!c) return null;
    return facReg().find(f => f.code===c || (f.labo && String(f.labo).toUpperCase()===c)) || (c==='F001' ? facReg().find(f=>f.key===FACILITY.id) : null); }
  /* ---- 保育士アカウント（献立Laboに職員アカウントがないため、こちらで持つ）
     試作はブラウザ内に保存。本番はサーバー側でPINをハッシュ化して保存し、5回まちがえたらロックする ---- */
  function pinHash(code, pin){ let h = 2166136261; for (const ch of 'bf|' + code + '|' + pin) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h>>>0).toString(36); }
  const DEFAULT_STAFF = [
    { id:'st1', name:'さとう', role:'admin', pin:'1234' },
    { id:'st2', name:'たなか', role:'staff', pin:'2222' },
    { id:'st3', name:'すずき', role:'staff', pin:'3333' }];
  function staffList(code){ const s = load(); s.staffAcc = s.staffAcc || {};
    if (!s.staffAcc[code] && code===FACILITY.code){ s.staffAcc[code] = DEFAULT_STAFF.map(x => ({ id:x.id, name:x.name, role:x.role, pinH:pinHash(code, x.pin), active:true })); save(); }
    return s.staffAcc[code] || []; }
  function saveStaff(code, list){ const s = load(); s.staffAcc = s.staffAcc || {}; s.staffAcc[code] = list; save(); }
  function genPin(){ const a = new Uint32Array(1); (self.crypto||window.crypto).getRandomValues(a); return String(a[0] % 10000).padStart(4,'0'); }
  function checkPin(code, staffId, pin){ const u = staffList(code).find(x => x.id===staffId && x.active!==false); return !!u && u.pinH===pinHash(code, String(pin||'')); }
  let actor = null;
  function setActor(a){ actor = a ? { staff:a.id, staffName:a.name } : null; }

  /* ---- 家族の招待コード（兄弟関係ごと。アプリのログインに使う。本番はサーバーで発行し推測できない値に） ---- */
  function inviteCode(familyId){
    let h = 2166136261; for (const ch of 'bf-invite:' + familyId) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let out = '';
    for (let i = 0; i < 8; i++){ h = Math.imul(h ^ (h >>> 13), 1274126177); out += A.charAt((h >>> 0) % A.length); if (i === 3) out += '-'; }
    return out;
  }

  const time = iso => iso ? iso.slice(11,16) : '';
  const esc = s => String(s==null?'':s).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));

  return { KEY, DATE, DATE_LABEL, FACILITY, CLASSES, CHILDREN, MENUS, MEALS, AMOUNTS, FULL, REASONS, PHRASES, SEND_DEADLINE, EVENTS,
    NUTS, TARGET, FOODS, AMT, foodOK, homeLogs, addHomeLog, delHomeLog, homeNut, enNut, history, facReg, setFacReg, findFac, inviteCode, demoSeed, staffList, saveStaff, pinHash, genPin, checkPin, setActor, dishesFor, load, save, reload, reset, setPhoto, getPhoto, photoKey, sampleKey, reloadPhotos, applyRoster, saveRoster, DEFAULT_CHILDREN, getRec, ensureRec, touch, mealDone, childState, log, addMsg, parentRecord, time, esc, nowISO };
})();

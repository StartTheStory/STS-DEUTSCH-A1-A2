/* ST-Deutsch developer preview (B2-C2). Content comes in as window.LEVELS. */
{
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
const KEY = window.STORE_KEY || "stdeutsch-dev-v1";
const LEVELS = window.LEVELS || {};
const names = Object.keys(LEVELS);

/* ---------- saved state ---------- */
const store = {lang: "th", level: names[0], units: {}, quiz: {}, cards: {}, drafts: {}, checks: {}};
try { Object.assign(store, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) { /* first visit or storage blocked */ }
if (!LEVELS[store.level]) store.level = names[0];
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* storage blocked */ } };

/* ---------- language ---------- */
const L = (th, en, de) => esc({th, en, de}[store.lang]);
const T = o => esc(typeof o === "string" ? o : o[store.lang] || o.en || "");
const meaning = (th, en) => esc(store.lang === "th" ? th : en);
const D = () => LEVELS[store.level];
const LV = () => store.level.toUpperCase();

/* ---------- helpers ---------- */
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.codePointAt(0)) >>> 0; return h; };
const words = () => (D().vocab || []).flatMap(t => t.words);
const clean = s => s.toLowerCase().replace(/[.,!?;:„“"–…]/g, "").replace(/\s+/g, " ").trim();
const day = (n = 0) => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };

function speak(text, rate = 0.92) {
  if (!("speechSynthesis" in window)) return false;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/…/g, " "));
  const v = speechSynthesis.getVoices().find(x => x.lang.toLowerCase().startsWith("de"));
  if (v) u.voice = v;
  u.lang = "de-DE"; u.rate = rate;
  speechSynthesis.speak(u);
  return true;
}
const sayBtn = t => `<button class="say" type="button" data-say="${esc(t)}" aria-label="${L("ฟังเสียง", "Listen", "Anhören")}">▶</button>`;
const examples = list => `<ul class="ex">${list.map(e => `<li>${sayBtn(e[0])}<b lang="de">${esc(e[0])}</b>${store.lang === "de" ? "" : `<small>${meaning(e[1], e[2])}</small>`}</li>`).join("")}</ul>`;
const table = t => `<div class="scroll"><table>${t.cap ? `<caption>${T(t.cap)}</caption>` : ""}<thead><tr>${t.head.map(c => `<th>${T(c)}</th>`).join("")}</tr></thead><tbody>${t.rows.map(r => `<tr>${r.map(c => `<td>${T(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;

/* ---------- quiz ---------- */
/* First option in the data is the right one; the order on screen depends on the question, so it is stable. */
function normalise(q) {
  if ("rf" in q) return {q: q.q, opts: ["Richtig", "Falsch"], ans: q.rf ? "Richtig" : "Falsch", key: q.key};
  const h = hash(q.q + q.o[0]);
  const opts = q.o.map((o, i) => [hash(o + h), i, o]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
  return {q: q.q, opts, ans: q.o[0], why: q.why, key: q.key};
}
function quiz(box, id, list, onDone) {
  const qs = list.map(normalise);
  let done = 0, right = 0;
  box.innerHTML = qs.map((q, i) => `<div class="q" data-i="${i}"><p lang="de">${i + 1}. ${esc(q.q)}</p><div class="opts">${q.opts.map(o => `<button type="button" lang="de">${esc(o)}</button>`).join("")}</div><div class="why" role="status"></div></div>`).join("") + `<div class="score" hidden></div>`;
  box.onclick = e => {
    const b = e.target.closest(".opts button");
    if (!b || b.disabled) return;
    const el = b.closest(".q"), q = qs[el.dataset.i], ok = b.textContent === q.ans;
    for (const x of el.querySelectorAll(".opts button")) { x.disabled = true; if (x.textContent === q.ans) x.classList.add("ok"); }
    if (!ok) b.classList.add("no");
    $(".why", el).innerHTML = (ok ? "✓ " : "✗ ") + (q.why ? T(q.why) : `<span lang="de">„${esc(q.key)}“</span>`);
    done++; if (ok) right++;
    if (done === qs.length) {
      const pct = Math.round(right / done * 100), s = $(".score", box), old = store.quiz[id];
      store.quiz[id] = {best: Math.max(pct, old ? old.best : 0), last: pct}; save();
      s.hidden = false;
      s.textContent = {th: "ได้", en: "Score:", de: "Ergebnis:"}[store.lang] + ` ${right}/${done} (${pct}%)`;
      if (onDone) onDone(pct);
    }
  };
}
const best = id => store.quiz[id] ? `<span class="done">${L("ดีที่สุด", "Best", "Bestwert")} ${store.quiz[id].best}%</span>` : "";

/* ---------- pages ---------- */
const MENU = [
  ["home", "ภาพรวม", "Overview", "Übersicht"], ["units", "แผนการเรียน", "Study plan", "Kursplan"],
  ["grammar", "ไวยากรณ์", "Grammar", "Grammatik"], ["vocab", "คำศัพท์", "Vocabulary", "Wortschatz"],
  ["phrases", "สำนวนพร้อมใช้", "Phrases", "Redemittel"], ["exam", "เตรียมสอบ", "Exam prep", "Prüfung"],
  ["games", "ศัพท์และเกม", "Games", "Spiele"], ["review", "ทบทวนอัจฉริยะ", "Smart review", "Wiederholen"],
  ["ref", "ตารางอ้างอิง", "Reference tables", "Tabellen"], ["progress", "ความก้าวหน้า", "Progress", "Fortschritt"],
  ["quiz", "แบบฝึกหัด", "Exercises", "Übungen"]];
const view = $("#view");
const head = (id, lead) => `<h2>${L(...MENU.find(m => m[0] === id).slice(1))} ${LV()}</h2><p class="lead">${lead}</p>`;
const back = id => `<p><a class="btn" href="#${id}">← ${L("กลับ", "Back", "Zurück")}</a></p>`;
const unitDone = i => !!store.units[store.level + i];
const dueCards = () => words().filter(w => { const c = store.cards[store.level + ":" + w[0]]; return c && c.due <= day(); });
const INTRO = {
  b2: ["พูดและเขียนความเห็นอย่างมีเหตุผล เข้าใจข่าวและบทความยาว", "Argue your case in speech and writing, and follow news and longer articles.", "Begründet argumentieren und Nachrichten sowie längere Artikel verstehen."],
  c1: ["ใช้ภาษาเชิงวิชาการและทางการได้คล่อง เข้าใจความหมายที่ซ่อนอยู่", "Use academic and formal German with ease and catch implied meaning.", "Bildungs- und Fachsprache sicher nutzen und Zwischentöne verstehen."],
  c2: ["คุมน้ำเสียงและสไตล์ได้ละเอียด อ่านวรรณกรรมและบทความวิจารณ์", "Control tone and style precisely, and read literature and commentary.", "Ton und Stil genau steuern, Literatur und Kommentare lesen."]};

const PAGES = {
  home() {
    const d = D(), n = d.units.length, k = d.units.filter((_, i) => unitDone(i)).length;
    const mocks = [1, 2, 3].filter(s => d["ex" + s + "l"]).length;
    const info = {
      units: `${k}/${n} ${L("หน่วยที่เรียนแล้ว", "units done", "Einheiten fertig")}`,
      grammar: `${d.grammar.length} ${L("หัวข้อ", "topics", "Themen")}`, vocab: `${words().length} ${L("คำ", "words", "Wörter")}`,
      phrases: `${d.phrases.reduce((a, p) => a + p.items.length, 0)} ${L("ประโยค", "phrases", "Wendungen")}`,
      exam: L(`ข้อสอบจำลอง ${mocks} ชุด + คลังอ่าน`, `${mocks} mock tests + reading bank`, `${mocks} Modelltests + Lesebank`),
      games: `6 ${L("เกม", "games", "Spiele")}`, review: `${dueCards().length} ${L("คำถึงเวลาทบทวน", "cards due", "Karten fällig")}`,
      ref: `${d.ref.length} ${L("ตาราง", "tables", "Tabellen")}`, progress: L("ดูว่าถึงไหนแล้ว", "See where you are", "Dein Stand"),
      quiz: `${d.exercises.reduce((a, x) => a + x.qs.length, 0)} ${L("ข้อ", "questions", "Aufgaben")}`};
    view.innerHTML = `<section class="hero"><div><span class="lock">${L("เฉพาะผู้พัฒนา ยังไม่เปิดให้ผู้เรียน", "Developer only, not open to learners", "Nur für die Entwicklung, noch nicht öffentlich")}</span><h1>Deutsch ${LV()}</h1><p>${L(...INTRO[store.level])}</p></div><div class="big" aria-hidden="true">${LV()}</div></section><div class="cards">${MENU.slice(1).map(m => `<a class="card" href="#${m[0]}"><strong>${L(...m.slice(1))}</strong><span>${info[m[0]]}</span></a>`).join("")}</div>`;
  },

  units(i) {
    const d = D();
    if (i === undefined) {
      view.innerHTML = head("units", L("แต่ละหน่วยมีเป้าหมาย เนื้อหาพร้อมตัวอย่าง งานเขียนหรือพูด และแบบฝึกท้ายหน่วย", "Each unit has goals, explanations with examples, a task and a short quiz.", "Jede Einheit hat Ziele, Erklärungen mit Beispielen, eine Aufgabe und ein kurzes Quiz.")) +
        `<div class="cards">${d.units.map((u, k) => `<a class="card" href="#units-${k + 1}"><strong>${k + 1}. ${T(u.title)}</strong><span>${unitDone(k) ? `<span class="done">✓ ${L("เรียนแล้ว", "Done", "Fertig")}</span> ` : ""}${best(`${store.level}-u${k}`)}</span></a>`).join("")}</div>`;
      return;
    }
    const u = d.units[i], id = store.level + i;
    if (!u) return PAGES.units();
    view.innerHTML = back("units") + `<h2>${i + 1}. ${T(u.title)}</h2><p class="lead">${T(u.intro)}</p>
      <div class="box"><h3>${L("เป้าหมายหน่วยนี้", "Goals", "Ziele")}</h3><ul>${u.goals.map(g => `<li>${T(g)}</li>`).join("")}</ul></div>
      ${u.parts.map(p => `<div class="box"><h3>${T(p.title)}</h3><p>${T(p.text)}</p>${examples(p.ex)}</div>`).join("")}
      <p class="tip">${T(u.note)}</p>
      <div class="box"><h3>${L("งานของคุณ", "Your task", "Deine Aufgabe")}</h3><p>${T(u.task)}</p>${draftBox(id + "-task")}</div>
      <div class="box"><h3>${L("แบบฝึกท้ายหน่วย", "Unit quiz", "Quiz zur Einheit")}</h3><div id="quizBox"></div></div>
      <div class="row"><button class="btn main" id="unitDone" type="button"></button>${d.units[i + 1] ? `<a class="btn" href="#units-${i + 2}">${L("หน่วยถัดไป", "Next unit", "Nächste Einheit")} →</a>` : ""}</div>`;
    quiz($("#quizBox"), `${store.level}-u${i}`, u.qs);
    const b = $("#unitDone"), label = () => { b.innerHTML = store.units[id] ? "✓ " + L("เรียนแล้ว (กดเพื่อยกเลิก)", "Done (press to undo)", "Fertig (nochmals drücken zum Zurücksetzen)") : L("ทำเครื่องหมายว่าเรียนแล้ว", "Mark as done", "Als fertig markieren"); };
    label();
    b.onclick = () => { if (store.units[id]) delete store.units[id]; else store.units[id] = 1; save(); label(); };
  },

  grammar(i) {
    const d = D();
    if (i === undefined) {
      view.innerHTML = head("grammar", L("เลือกหัวข้อ อ่านคำอธิบาย ดูตาราง แล้วทำแบบฝึกสั้น", "Pick a topic, read the explanation and tables, then try the short quiz.", "Thema wählen, Erklärung und Tabellen lesen, dann das kurze Quiz machen.")) +
        `<div class="cards">${d.grammar.map((g, k) => `<a class="card" href="#grammar-${k + 1}"><strong>${k + 1}. ${T(g.title)}</strong>${best(`${store.level}-g${k}`)}</a>`).join("")}</div>`;
      return;
    }
    const g = d.grammar[i];
    if (!g) return PAGES.grammar();
    view.innerHTML = back("grammar") + `<h2>${T(g.title)}</h2><div class="box">${g.intro.map(p => `<p>${T(p)}</p>`).join("")}${(g.tables || []).map(table).join("")}</div>
      ${g.tips.map(p => `<p class="tip">${T(p)}</p>`).join("")}
      <div class="box"><h3>${L("ตัวอย่าง", "Examples", "Beispiele")}</h3>${examples(g.ex)}</div>
      <div class="box"><h3>${L("ลองทำ", "Try it", "Probier es aus")}</h3><div id="quizBox"></div></div>
      ${d.grammar[i + 1] ? `<div class="row"><a class="btn" href="#grammar-${i + 2}">${L("หัวข้อถัดไป", "Next topic", "Nächstes Thema")} →</a></div>` : ""}`;
    quiz($("#quizBox"), `${store.level}-g${i}`, g.qs);
  },

  vocab() {
    const d = D();
    view.innerHTML = head("vocab", L("ค้นได้ทั้งเยอรมัน ไทย และอังกฤษ กด + เพื่อเพิ่มเข้าทบทวนอัจฉริยะ", "Search in German, Thai or English. Press + to add a word to smart review.", "Suche auf Deutsch, Thai oder Englisch. Mit + kommt ein Wort in die Wiederholung.")) +
      `<input type="search" id="find" placeholder="${L("ค้นหาคำ", "Search words", "Wort suchen")}" aria-label="${L("ค้นหาคำ", "Search words", "Wort suchen")}"><div class="row">
      <select class="pick" id="theme" aria-label="${L("หมวด", "Topic", "Thema")}"><option value="">${L("ทุกหมวด", "All topics", "Alle Themen")}</option>${d.vocab.map((t, i) => `<option value="${i}">${T(t.title)} (${t.words.length})</option>`).join("")}</select></div><div class="box" id="list"></div>`;
    const draw = () => {
      const f = clean($("#find").value), th = $("#theme").value;
      const list = d.vocab.filter((_, i) => th === "" || i === +th).flatMap(t => t.words).filter(w => !f || clean(w.join(" ")).includes(f));
      $("#list").innerHTML = list.map(w => {
        const art = /^(der|die|das) /.exec(w[0]), on = store.cards[store.level + ":" + w[0]];
        return `<div class="word ${art ? art[1] : ""}"><div>${sayBtn(w[0])}<b lang="de">${esc(w[0])}</b> <button class="say" type="button" data-add="${esc(w[0])}" aria-label="${L("เพิ่มเข้าทบทวน", "Add to review", "Zur Wiederholung")}">${on ? "✓" : "+"}</button><small class="tr">${esc(w[2])}</small></div><div>${store.lang === "de" ? "" : `<div>${meaning(w[1], w[3])}</div>`}<small class="tr" lang="de">${esc(w[4])}</small><div lang="de">${esc(w[5])}</div>${store.lang === "de" ? "" : `<small class="tr">${meaning(w[6], w[7])}</small>`}</div></div>`;
      }).join("") || `<p>${L("ไม่พบคำนี้", "No words found", "Nichts gefunden")}</p>`;
    };
    $("#find").oninput = draw; $("#theme").onchange = draw; draw();
    $("#list").onclick = e => {
      const b = e.target.closest("[data-add]"); if (!b) return;
      const k = store.level + ":" + b.dataset.add;
      if (store.cards[k]) { delete store.cards[k]; b.textContent = "+"; } else { store.cards[k] = {box: 0, due: day()}; b.textContent = "✓"; }
      save();
    };
  },

  phrases() {
    view.innerHTML = head("phrases", L("ประโยคที่หยิบไปใช้ได้ทันทีในการพูด เขียน และสอบ", "Ready-made sentences for speaking, writing and the exam.", "Fertige Sätze zum Sprechen, Schreiben und für die Prüfung.")) +
      D().phrases.map(p => `<div class="box"><h3>${T(p.title)}</h3>${examples(p.items)}</div>`).join("");
  },

  exam(part, no) {
    const d = D(), lv = store.level;
    if (part === undefined) {
      const sets = [1, 2, 3].filter(s => d["ex" + s + "l"]).map(s => `<div class="box"><h3>${L("ข้อสอบจำลองชุดที่", "Mock test", "Modelltest")} ${s}</h3><div class="cards">
        ${[["l", "Lesen"], ["h", "Hören"], ["w", "Schreiben"], ["s", "Sprechen"]].map(([k, n]) => `<a class="card" href="#exam-${k}${s}"><strong lang="de">${n}</strong><span>${"lh".includes(k) ? d["ex" + s + k].reduce((a, x) => a + x.qs.length, 0) + " " + L("ข้อ", "questions", "Aufgaben") : d["ex" + s + k].length + " " + L("งาน", "tasks", "Aufgaben")}</span> ${best(`${lv}-ex${s}${k}`)}</a>`).join("")}</div></div>`).join("");
      view.innerHTML = head("exam", L("เขียนใหม่ตามแนว Goethe-Zertifikat แบบย่อ ไม่ใช่ข้อสอบจริง ไม่เกี่ยวข้องกับ Goethe-Institut", "Original, shortened practice in the style of the Goethe-Zertifikat. Not real exam papers and not affiliated with the Goethe-Institut.", "Eigene, gekürzte Übungen im Stil des Goethe-Zertifikats. Keine echten Prüfungen, keine Verbindung zum Goethe-Institut.")) + sets +
        `<div class="box"><h3>${L("คลังบทอ่าน", "Reading bank", "Lesebank")}</h3><div class="cards">${d.reading.map((r, i) => `<a class="card" href="#exam-r${i + 1}"><strong lang="de">${esc(r.title.de)}</strong><span>${store.lang === "de" ? "" : T(r.title)}</span> ${best(`${lv}-r${i}`)}</a>`).join("")}</div></div>
        <div class="box"><h3>${L("ฝึกเขียนเพิ่ม", "More writing practice", "Mehr Schreibübungen")}</h3><div class="cards">${d.write.map((r, i) => `<a class="card" href="#exam-p${i + 1}"><strong>${T(r.title)}</strong></a>`).join("")}</div></div>`;
      return;
    }
    const n = no + 1;
    if (part === "r" && d.reading[no]) {
      view.innerHTML = back("exam") + readBox(d.reading[no], 0, false);
      quiz($("#quiz0"), `${lv}-r${no}`, d.reading[no].qs, () => { $("#sum0").hidden = false; });
    } else if (part === "p" && d.write[no]) {
      view.innerHTML = back("exam") + writeBox(d.write[no], `${lv}-p${no}`);
    } else if ("lh".includes(part) && d["ex" + n + part]) {
      const list = d["ex" + n + part], listen = part === "h", scores = [];
      view.innerHTML = back("exam") + `<h2><span lang="de">${listen ? "Hören" : "Lesen"}</span> ${LV()} · ${L("ชุด", "Set", "Test")} ${n}</h2>` + list.map((r, i) => readBox(r, i, listen)).join("");
      list.forEach((r, i) => quiz($("#quiz" + i), `${lv}-ex${n}${part}-${i}`, r.qs, pct => {
        $("#sum" + i).hidden = false; if (listen) $("#text" + i).hidden = false;
        scores[i] = pct * r.qs.length;
        if (list.every((_, k) => scores[k] !== undefined)) {
          const all = Math.round(scores.reduce((a, b) => a + b, 0) / list.reduce((a, x) => a + x.qs.length, 0)), id = `${lv}-ex${n}${part}`;
          store.quiz[id] = {best: Math.max(all, store.quiz[id] ? store.quiz[id].best : 0), last: all}; save();
        }
      }));
    } else if ("ws".includes(part) && d["ex" + n + part]) {
      view.innerHTML = back("exam") + `<h2><span lang="de">${part === "w" ? "Schreiben" : "Sprechen"}</span> ${LV()} · ${L("ชุด", "Set", "Test")} ${n}</h2>` +
        d["ex" + n + part].map((t, i) => part === "w" ? writeBox(t, `${lv}-ex${n}w${i}`) : speakBox(t)).join("");
    } else PAGES.exam();
  },

  games(i) {
    if (i === undefined) {
      view.innerHTML = head("games", L("เกมใช้คำศัพท์และประโยคของระดับนี้ สุ่มใหม่ทุกครั้ง", "Games use this level's words and sentences, shuffled every time.", "Die Spiele nutzen Wörter und Sätze dieses Niveaus, jedes Mal neu gemischt.")) +
        `<div class="cards">${GAMES.map((g, k) => `<a class="card" href="#games-${k + 1}"><strong>${L(...g.name)}</strong><span>${L(...g.info)}</span></a>`).join("")}</div>`;
      return;
    }
    if (!GAMES[i]) return PAGES.games();
    view.innerHTML = back("games") + `<h2>${L(...GAMES[i].name)}</h2><p class="lead">${L(...GAMES[i].info)}</p><div class="box" id="game"></div>`;
    GAMES[i].play($("#game"));
  },

  review() {
    const intervals = [0, 1, 3, 7, 14, 30], lv = store.level;
    const known = words().filter(w => store.cards[lv + ":" + w[0]]).length;
    const queue = shuffle(dueCards());
    view.innerHTML = head("review", L("จำได้ คำจะกลับมาห่างขึ้น (1, 3, 7, 14, 30 วัน) ลืม คำจะกลับมาใหม่วันนี้", "Know it and the gap grows (1, 3, 7, 14, 30 days). Forget it and it comes back today.", "Gewusst: Der Abstand wächst (1, 3, 7, 14, 30 Tage). Vergessen: Das Wort kommt heute wieder.")) +
      `<p>${L("ในกล่อง", "In your box", "In der Box")}: ${known}/${words().length}</p><div class="row"><button class="btn" type="button" id="addTen">+ ${L("เพิ่ม 10 คำใหม่", "Add 10 new words", "10 neue Wörter")}</button></div><div class="box flash" id="card"></div>`;
    $("#addTen").onclick = () => { words().filter(w => !store.cards[lv + ":" + w[0]]).slice(0, 10).forEach(w => { store.cards[lv + ":" + w[0]] = {box: 0, due: day()}; }); save(); PAGES.review(); };
    const next = () => {
      const w = queue[0], box = $("#card");
      if (!w) { box.innerHTML = `<h3>${known ? L("วันนี้ทบทวนครบแล้ว", "All done for today", "Für heute fertig") : L("เพิ่มคำแรกเพื่อเริ่ม", "Add your first words to start", "Füge die ersten Wörter hinzu")}</h3>`; return; }
      box.innerHTML = `<b lang="de">${esc(w[0])}</b><div id="answer" hidden><p>${store.lang === "de" ? esc(w[4]) : meaning(w[1], w[3])}</p><p lang="de">${esc(w[5])}</p></div><div class="row">${sayBtn(w[0])}<button class="btn main" type="button" id="show">${L("ดูคำตอบ", "Show answer", "Antwort zeigen")}</button></div>`;
      $("#show").onclick = e => {
        $("#answer").hidden = false;
        e.target.outerHTML = `<button class="btn" type="button" data-know="0">${L("ลืม", "Forgot", "Vergessen")}</button><button class="btn main" type="button" data-know="1">${L("จำได้", "Knew it", "Gewusst")}</button>`;
        box.querySelectorAll("[data-know]").forEach(b => { b.onclick = () => {
          const c = store.cards[lv + ":" + w[0]];
          queue.shift();
          if (b.dataset.know === "1") { c.box = Math.min(5, c.box + 1); c.due = day(intervals[c.box]); } else { c.box = 0; c.due = day(); queue.push(w); }
          save(); next();
        }; });
      };
    };
    next();
  },

  ref() {
    view.innerHTML = head("ref", L("ตารางสรุปไว้เปิดดูเร็วๆ", "Summary tables for a quick look.", "Übersichten zum schnellen Nachschlagen.")) +
      D().ref.map(r => `<div class="box"><h3>${T(r.title)}</h3>${r.tables.map(table).join("")}</div>`).join("");
  },

  progress() {
    const bar = (name, val, max) => `<div class="stat"><span>${name}</span><div class="bar"><i style="width:${max ? val / max * 100 : 0}%"></i></div><span>${val}/${max}</span></div>`;
    const rows = names.map(l => {
      const d = LEVELS[l], ws = d.vocab.flatMap(t => t.words), tests = [...d.units.map((_, i) => `${l}-u${i}`), ...d.grammar.map((_, i) => `${l}-g${i}`), ...d.reading.map((_, i) => `${l}-r${i}`), ...d.exercises.map((_, i) => `${l}-e${i}`)];
      return `<div class="box"><h3>${l.toUpperCase()}</h3>${bar(L("หน่วยที่เรียนแล้ว", "Units done", "Einheiten"), d.units.filter((_, i) => store.units[l + i]).length, d.units.length)}
        ${bar(L("แบบฝึกที่ได้ 60% ขึ้นไป", "Quizzes at 60% or more", "Quiz ab 60 %"), tests.filter(k => store.quiz[k] && store.quiz[k].best >= 60).length, tests.length)}
        ${bar(L("คำที่จำได้แล้ว", "Words learned", "Gelernte Wörter"), ws.filter(w => (store.cards[l + ":" + w[0]] || {}).box >= 3).length, ws.length)}
        ${bar(L("ข้อสอบอ่าน/ฟังที่ผ่าน", "Reading/listening tests passed", "Lesen/Hören bestanden"), ["1l", "1h", "2l", "2h"].filter(k => (store.quiz[`${l}-ex${k}`] || {}).best >= 60).length, 4)}</div>`;
    }).join("");
    view.innerHTML = head("progress", L("เก็บไว้ในเบราว์เซอร์เครื่องนี้เท่านั้น", "Saved only in this browser.", "Nur in diesem Browser gespeichert.")) + rows + `<div class="row"><button class="btn" type="button" id="reset">${L("ล้างความก้าวหน้า", "Reset progress", "Fortschritt löschen")}</button></div>`;
    let sure = false;
    $("#reset").onclick = e => {
      if (!sure) { sure = true; e.target.innerHTML = L("กดอีกครั้งเพื่อยืนยัน ลบแล้วกู้คืนไม่ได้", "Press again to confirm; this can't be undone", "Zum Bestätigen nochmals drücken; endgültig"); return; }
      Object.assign(store, {units: {}, quiz: {}, cards: {}, drafts: {}}); save(); PAGES.progress();
    };
  },

  quiz(i) {
    const d = D();
    if (i === undefined) {
      view.innerHTML = head("quiz", L("เลือกหัวข้อ มีเฉลยและเหตุผลทุกข้อ", "Pick a topic. Every question has an explanation.", "Thema wählen. Zu jeder Aufgabe gibt es eine Erklärung.")) +
        `<div class="cards">${d.exercises.map((x, k) => `<a class="card" href="#quiz-${k + 1}"><strong lang="de">${esc(x.title)}</strong><span>${x.qs.length} ${L("ข้อ", "questions", "Aufgaben")}</span> ${best(`${store.level}-e${k}`)}</a>`).join("")}</div>`;
      return;
    }
    if (!d.exercises[i]) return PAGES.quiz();
    view.innerHTML = back("quiz") + `<h2 lang="de">${esc(d.exercises[i].title)}</h2><div class="box" id="quizBox"></div>`;
    quiz($("#quizBox"), `${store.level}-e${i}`, d.exercises[i].qs);
  }
};

/* ---------- exam blocks ---------- */
function readBox(r, i, listen) {
  const body = `<div class="text" lang="de">${r.text.map(p => `<p>${esc(p)}</p>`).join("")}</div>`;
  return `<div class="box"><h3 lang="de">${esc(r.title.de)}</h3>${listen ? `<div class="row"><button class="btn main" type="button" data-say="${esc(r.text.join(" "))}">▶ ${L("ฟัง", "Play", "Abspielen")}</button><button class="btn" type="button" data-stop>■ ${L("หยุด", "Stop", "Stopp")}</button><button class="btn" type="button" data-show="text${i}">${L("ดูบท", "Show script", "Text zeigen")}</button></div><div id="text${i}" hidden>${body}</div>` : body}
    <div id="quiz${i}"></div><p class="tip" id="sum${i}" hidden>${store.lang === "de" ? "Fertig. Lies die Schlüsselstellen oben noch einmal." : meaning(r.sum.th, r.sum.en)}</p></div>`;
}
const draftBox = id => `<textarea data-draft="${id}" aria-label="${L("พื้นที่เขียน", "Your text", "Dein Text")}" lang="de">${esc(store.drafts[id] || "")}</textarea><p class="tr" data-count="${id}"></p>`;
const tips = list => (list || []).map(t => `<p class="tip">${T(t)}</p>`).join("");
const model = m => `<details class="box"><summary>${L("ดูคำตอบตัวอย่าง", "Show a model answer", "Musterlösung zeigen")}</summary><div class="text" lang="de">${m.map(p => `<p>${esc(p)}</p>`).join("")}</div></details>`;
const writeBox = (t, id) => `<div class="box"><h3>${T(t.title)}</h3><p>${T(t.task)}</p><p class="tr">${t.min}–${t.max} ${L("คำ", "words", "Wörter")}</p>${tips(t.tips)}${draftBox(id)}${model(t.model)}</div>`;
const speakBox = t => `<div class="box"><h3>${T(t.title)}</h3><ul lang="de">${t.cards.map(c => `<li>${esc(c)}</li>`).join("")}</ul>${tips(t.tips)}<div class="row"><button class="btn" type="button" data-timer="240">⏱ 4:00</button></div>${model(t.model)}</div>`;

/* ---------- games ---------- */
const again = (box, play, msg) => { box.innerHTML = `<div class="flash"><b>${msg}</b><div class="row"><button class="btn main" type="button">${L("เล่นอีกครั้ง", "Play again", "Nochmal")}</button></div></div>`; $("button", box).onclick = () => play(box); };
const feedback = ok => ok ? "✓ " + L("ถูกต้อง", "Correct", "Richtig") : "✗ " + L("ยังไม่ถูก", "Not quite", "Nicht ganz");
/* Runs `items` one by one. render(box, item, finish) draws one round and calls finish(ok, solutionHtml). */
function rounds(box, items, play, render) {
  let n = 0, right = 0;
  const step = () => {
    if (n === items.length) return again(box, play, `${right}/${items.length}`);
    box.innerHTML = `<p class="tr">${n + 1}/${items.length}</p><div></div><p class="why" role="status"></p><div class="row" hidden><button class="btn main" type="button">${L("ต่อไป", "Next", "Weiter")}</button></div>`;
    render(box.children[1], items[n], (ok, info) => {
      if (ok) right++;
      n++;
      box.children[2].innerHTML = feedback(ok) + (info ? " · " + info : "");
      box.children[3].hidden = false;
      const b = $("button", box.children[3]); b.onclick = step; b.focus();
    });
  };
  step();
}
const sentences = () => shuffle(words().map(w => [w[5], w[6], w[7]]).filter(s => { const n = s[0].split(" ").length; return n >= 5 && n <= 11; }));
function typing(el, answer, finish) {
  el.insertAdjacentHTML("beforeend", `<form class="row"><input type="text" id="typed" autocomplete="off" autocapitalize="off" spellcheck="false" lang="de" aria-label="${L("คำตอบ", "Answer", "Antwort")}"><div class="row">${["ä", "ö", "ü", "ß"].map(c => `<button class="btn" type="button" data-ch="${c}">${c}</button>`).join("")}</div><button class="btn main">${L("ตรวจ", "Check", "Prüfen")}</button></form>`);
  const input = $("#typed", el), form = $("form", el);
  input.focus();
  form.onclick = e => { const b = e.target.closest("[data-ch]"); if (b) { input.setRangeText(b.dataset.ch, input.selectionStart, input.selectionEnd, "end"); input.focus(); } };
  form.onsubmit = e => { e.preventDefault(); if (input.disabled || !input.value.trim()) return; input.disabled = true; finish(clean(input.value) === clean(answer), `<b lang="de">${esc(answer)}</b>`); };
}
const GAMES = [
  {name: ["der / die / das", "der / die / das", "der / die / das"], info: ["เลือกคำนำหน้าให้ถูก 10 คำ", "Choose the right article for 10 nouns", "Wähle bei 10 Nomen den Artikel"],
   play(box) { rounds(box, shuffle(words().filter(w => /^(der|die|das) /.test(w[0]))).slice(0, 10), GAMES[0].play, (el, w, finish) => {
     const [a, ...rest] = w[0].split(" ");
     el.innerHTML = `<div class="flash"><b lang="de">… ${esc(rest.join(" "))}</b><p>${store.lang === "de" ? esc(w[4]) : meaning(w[1], w[3])}</p></div><div class="opts">${["der", "die", "das"].map(x => `<button type="button">${x}</button>`).join("")}</div>`;
     $(".opts", el).onclick = e => { const b = e.target.closest("button"); if (!b || b.disabled) return; el.querySelectorAll(".opts button").forEach(x => { x.disabled = true; if (x.textContent === a) x.classList.add("ok"); }); if (b.textContent !== a) b.classList.add("no"); finish(b.textContent === a, `<span lang="de">${esc(w[2])}</span>`); };
   }); }},
  {name: ["จับคู่ความหมาย", "Match the meaning", "Bedeutung zuordnen"], info: ["จับคู่คำกับความหมาย 6 คู่", "Match 6 words with their meanings", "Ordne 6 Wörter ihrer Bedeutung zu"],
   play(box) { matching(box, shuffle(words()).slice(0, 6).map(w => [w[0], store.lang === "de" ? w[4] : store.lang === "th" ? w[1] : w[3]]), GAMES[1].play); }},
  {name: ["วลีนาม + กริยา", "Noun + verb", "Nomen + Verb"], info: ["จับคู่นามกับกริยาที่ใช้คู่กัน", "Match each noun with its verb", "Welches Verb passt zum Nomen?"],
   play(box) { const seen = new Set(); matching(box, shuffle(D().pairs).filter(p => !seen.has(p[1]) && seen.add(p[1])).slice(0, 6).map(p => [p[0], p[1], p[2], p[3]]), GAMES[2].play); }},
  {name: ["เรียงประโยค", "Word order", "Sätze ordnen"], info: ["กดคำตามลำดับให้เป็นประโยค 6 ประโยค", "Tap the words in order to build 6 sentences", "Tippe die Wörter in der richtigen Reihenfolge an"],
   play(box) { rounds(box, sentences().slice(0, 6), GAMES[3].play, (el, s, finish) => {
     const target = s[0].split(" "), pool = shuffle(target.map((w, i) => [w, i])), picked = [];
     el.innerHTML = `<p>${store.lang === "de" ? "" : meaning(s[1], s[2])}</p><div class="tiles slot"></div><div class="tiles"></div>`;
     const [slot, rest] = el.querySelectorAll(".tiles"), tile = (x, i) => `<button type="button" lang="de" data-i="${i}">${esc(x[0])}</button>`;
     const draw = () => { slot.innerHTML = picked.map(tile).join(""); rest.innerHTML = pool.map(tile).join(""); };
     draw();
     rest.onclick = e => { const b = e.target.closest("button"); if (!b) return; picked.push(pool.splice(+b.dataset.i, 1)[0]); draw(); if (!pool.length) { slot.onclick = null; finish(picked.map(x => x[0]).join(" ") === s[0], `<b lang="de">${esc(s[0])}</b>`); } };
     slot.onclick = e => { const b = e.target.closest("button"); if (!b) return; pool.push(picked.splice(+b.dataset.i, 1)[0]); draw(); };
   }); }},
  {name: ["สะกดคำ", "Spelling", "Buchstabieren"], info: ["ดูความหมายแล้วพิมพ์คำเยอรมัน 8 คำ", "Read the meaning and type 8 German words", "Lies die Bedeutung und schreib 8 Wörter"],
   play(box) { rounds(box, shuffle(words()).slice(0, 8), GAMES[4].play, (el, w, finish) => {
     el.innerHTML = `<p><strong>${store.lang === "de" ? esc(w[4]) : meaning(w[1], w[3])}</strong></p><p class="tr" lang="de">${esc(w[0].replace(/^(der|die|das|sich) /, "$1 ").split(" ").map(x => /^(der|die|das|sich)$/.test(x) ? x : x[0] + " _".repeat(x.length - 1)).join("  "))}</p>`;
     typing(el, w[0], finish);
   }); }},
  {name: ["ฟังแล้วเขียน", "Dictation", "Diktat"], info: ["ฟังประโยคแล้วพิมพ์ตาม 5 ประโยค", "Listen and type 5 sentences", "Hör zu und schreib 5 Sätze"],
   play(box) { rounds(box, sentences().slice(0, 5), GAMES[5].play, (el, s, finish) => {
     el.innerHTML = `<div class="row"><button class="btn main" type="button" data-say="${esc(s[0])}">▶ ${L("ฟัง", "Play", "Abspielen")}</button><button class="btn" type="button" data-say="${esc(s[0])}" data-rate="0.65">${L("ฟังช้าๆ", "Slowly", "Langsam")}</button></div>`;
     typing(el, s[0], finish);
   }); }}
];
function matching(box, pairs, play) {
  const right = shuffle(pairs.map((p, i) => i));
  let pick = null, left = pairs.length, miss = 0;
  box.innerHTML = `<div class="pairs">${pairs.map((p, i) => `<button type="button" lang="de" data-a="${i}">${esc(p[0])}</button><button type="button" data-b="${right[i]}">${esc(pairs[right[i]][1])}</button>`).join("")}</div><p class="why" role="status"></p>`;
  box.onclick = e => {
    const b = e.target.closest(".pairs button"); if (!b || b.disabled) return;
    if (!pick || ("a" in pick.dataset) === ("a" in b.dataset)) { if (pick) pick.removeAttribute("aria-pressed"); pick = b; b.setAttribute("aria-pressed", "true"); return; }
    const [a, c] = "a" in b.dataset ? [b, pick] : [pick, b], ok = a.dataset.a === c.dataset.b, p = pairs[a.dataset.a];
    pick.removeAttribute("aria-pressed"); pick = null;
    $(".why", box).innerHTML = feedback(ok) + (ok ? ` · <b lang="de">${esc(p[0])}</b> – ${p[2] ? `<b lang="de">${esc(p[1])}</b> · ${store.lang === "de" ? "" : meaning(p[2], p[3])}` : esc(p[1])}` : "");
    if (!ok) { miss++; return; }
    for (const x of [a, c]) { x.disabled = true; x.classList.add("ok"); }
    if (!--left) setTimeout(() => { if (box.isConnected) { box.onclick = null; again(box, play, miss ? `${L("ครบแล้ว พลาด", "Done, misses:", "Fertig, Fehler:")} ${miss}` : L("ครบ ไม่พลาดเลย", "Perfect", "Perfekt")); } }, 1200);
  };
}

/* ---------- shared events ---------- */
let timer;
document.addEventListener("click", e => {
  const s = e.target.closest("[data-say]");
  if (s && !speak(s.dataset.say, +s.dataset.rate || undefined)) s.insertAdjacentHTML("afterend", `<small class="tr">${L("เบราว์เซอร์นี้อ่านออกเสียงไม่ได้", "This browser can't read aloud", "Dieser Browser kann nicht vorlesen")}</small>`);
  if (e.target.closest("[data-stop]") && "speechSynthesis" in window) speechSynthesis.cancel();
  const sh = e.target.closest("[data-show]"); if (sh) { const t = $("#" + sh.dataset.show); t.hidden = !t.hidden; }
  const t = e.target.closest("[data-timer]");
  if (t) {
    clearInterval(timer);
    const end = Date.now() + t.dataset.timer * 1000;
    const tick = () => { const r = Math.max(0, Math.round((end - Date.now()) / 1000)); t.textContent = `⏱ ${Math.floor(r / 60)}:${String(r % 60).padStart(2, "0")}`; if (!r) clearInterval(timer); };
    tick(); timer = setInterval(tick, 500);
  }
  if (!e.target.closest("#menu,#menuBtn") || e.target.closest("#menu a")) toggleMenu(false);
});
const count = el => { const n = (el.value.match(/[\p{L}\p{N}]+/gu) || []).length, c = $(`[data-count="${el.dataset.draft}"]`); if (c) c.innerHTML = `${n} ${L("คำ", "words", "Wörter")}`; };
document.addEventListener("input", e => { const el = e.target; if (el.dataset.draft) { store.drafts[el.dataset.draft] = el.value; save(); count(el); } });
function toggleMenu(on) { $("#menu").classList.toggle("open", on); $("#menuBtn").setAttribute("aria-expanded", on); }
$("#menuBtn").onclick = () => toggleMenu(!$("#menu").classList.contains("open"));

/* ---------- routing: #page, #page-3, #exam-l1 ---------- */
function route() {
  clearInterval(timer);
  toggleMenu(false);
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  const m = /^#([a-z]+)(?:-([a-z]?)(\d+))?$/.exec(location.hash) || [], page = PAGES[m[1]] ? m[1] : "home";
  document.documentElement.lang = store.lang;
  $("#lang").value = store.lang;
  $("#levels").innerHTML = names.map(l => `<button type="button" data-lv="${l}" aria-pressed="${l === store.level}">${l.toUpperCase()}</button>`).join("");
  $("#menu").innerHTML = MENU.map(x => `<a href="#${x[0]}"${x[0] === page ? ' aria-current="page"' : ""}>${L(...x.slice(1))}</a>`).join("") + `<small>${L("เฉพาะผู้พัฒนา", "Developer only", "Nur Entwicklung")}<br>v ${esc(window.SITE_VERSION)}</small>`;
  if (m[3] === undefined) PAGES[page](); else if (page === "exam") PAGES.exam(m[2], m[3] - 1); else PAGES[page](m[3] - 1);
  view.querySelectorAll("[data-draft]").forEach(count);
  scrollTo(0, 0);
}
$("#levels").onclick = e => { const b = e.target.closest("[data-lv]"); if (b) { store.level = b.dataset.lv; save(); route(); } };
$("#lang").onchange = e => { store.lang = e.target.value; save(); route(); };
addEventListener("hashchange", route);
route();
}

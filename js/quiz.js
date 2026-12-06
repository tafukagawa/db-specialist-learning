"use strict";

/* ============================================================
   二択クイズ
   チャットで学んだトピックから作った復習問題です。
   1問ずつ表示し、押した瞬間に正解・不正解と短い解説を出します。
   累計の正解数は localStorage に保存するので、
   ブラウザを閉じても記録が残ります。
   ============================================================ */

/* ---------- 問題データ ----------
   answer は choices の何番目が正解か（0始まり）です。 */
const QUIZ_QUESTIONS = [
  {
    question:
      "社員が1人もいない部署（D40 経理部）も含めて、全部署を出したいときは？",
    choices: [
      "部署マスタ INNER JOIN 社員マスタ",
      "部署マスタ LEFT JOIN 社員マスタ",
    ],
    answer: 1,
    explanation:
      "LEFT JOIN は左の表を全部残します。D40も残り、社員名のところが NULL になります。INNER JOIN では相手のいない D40 は消えてしまいます。",
  },
  {
    question: "INNER JOIN（内結合）で結果に残るのは？",
    choices: [
      "両方の表に相手がいる行だけ",
      "左の表の行は全部",
    ],
    answer: 0,
    explanation:
      "INNER JOIN は「両方にあるものだけ」です。結合相手が見つからない行は結果から落ちます。",
  },
  {
    question: "RIGHT JOIN についての正しい認識は？",
    choices: [
      "自分で書くときは LEFT に統一し、RIGHT は読めれば十分",
      "RIGHT JOIN の方が推奨されるので、基本は RIGHT で書く",
    ],
    answer: 0,
    explanation:
      "RIGHT JOIN は LEFT JOIN の左右を入れ替えたものと同じ結果になります。試験では選択肢として登場するので、向きを読めることが大切です。",
  },
  {
    question:
      "次のSQLは何を出しますか？\nSELECT 部署名 FROM 部署マスタ D\nWHERE EXISTS (\n  SELECT * FROM 社員マスタ E WHERE E.部署コード = D.部署コード\n)",
    choices: [
      "社員が1人以上いる部署",
      "社員が1人もいない部署",
    ],
    answer: 0,
    explanation:
      "EXISTS は「内側の結果が1件でも存在するか」を見ます。社員がいる部署だけが残るので、結果は営業部・開発部・総務部です。",
  },
  {
    question: "社員が1人もいない部署だけを出したいときは？",
    choices: [
      "WHERE EXISTS (...) と書く",
      "WHERE NOT EXISTS (...) と書く",
    ],
    answer: 1,
    explanation:
      "NOT EXISTS は EXISTS の反対で、「存在しない」行を残します。結果は D40 経理部だけになります。",
  },
  {
    question:
      "SQLに出てくる D や E（例: FROM 部署マスタ D）は何ですか？",
    choices: [
      "表につけた別名（あだ名）",
      "データベースの予約語",
    ],
    answer: 0,
    explanation:
      "別名（エイリアス）です。D は Department、E は Employee の頭文字にすることが多いですが、自分で決める名前です。外側と内側の表を区別するために使います。",
  },
  {
    question:
      "社員マスタ（5人）を GROUP BY 部署コード で集計すると、結果は何行になりますか？",
    choices: ["3行", "5行"],
    answer: 0,
    explanation:
      "GROUP BY は行をグループごとに「潰します」。D10・D20・D30 の3グループなので3行です。",
  },
  {
    question: "ウィンドウ関数（例: AVG() OVER (...)）の特徴は？",
    choices: [
      "行を潰さず、各行に集計結果を貼る",
      "GROUP BY と同じく、グループごとの行数に潰れる",
    ],
    answer: 0,
    explanation:
      "ウィンドウ関数は明細の行を残したまま集計結果を付けられます。「部署平均を貼っても社員5人のまま」が典型例です。",
  },
  {
    question: "PARTITION BY 部署コード の意味は？",
    choices: [
      "部署ごとに窓を分けて、その中だけで計算する",
      "部署コードの昇順に並び替える",
    ],
    answer: 0,
    explanation:
      "PARTITION は「分割」という意味です。並び替えは ORDER BY の役割です。",
  },
  {
    question: "給与が同額で並んだとき、RANK() の順位はどうなりますか？",
    choices: [
      "1位、1位、3位（同順位にして次を飛ばす）",
      "1位、1位、2位（飛ばさない）",
    ],
    answer: 0,
    explanation:
      "RANK は同順位の分だけ次を飛ばします。飛ばさないのは DENSE_RANK（1,1,2）、必ずバラバラなのは ROW_NUMBER（1,2,3）です。",
  },
  {
    question:
      "SUM(給与) OVER (ORDER BY 社員コード) は何を計算しますか？",
    choices: [
      "並び順に沿って、自分の行までを足していく累計",
      "全員の合計を全行に同じ値で貼る",
    ],
    answer: 0,
    explanation:
      "OVER の中に ORDER BY があると「その順で、現在行までの範囲」が窓になります。全行に同じ合計が貼られるのは SUM(給与) OVER () の方です。",
  },
  {
    question: "UNION と UNION ALL の違いは？",
    choices: [
      "UNION は重複を消し、UNION ALL は重複を残す",
      "UNION は縦に積み、UNION ALL は横に結合する",
    ],
    answer: 0,
    explanation:
      "どちらも結果を縦に積む集合演算です。違いは重複の扱いだけで、UNION ALL は重複チェックをしない分、速く動くことが多いです。",
  },
];

/* ---------- スコアの保存 ----------
   localStorage のキー名。値 { correct: 正解数, total: 回答数 } を JSON で保存します。 */
const SCORE_KEY = "db-specialist-quiz-score";

function loadScore() {
  try {
    const raw = localStorage.getItem(SCORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed.correct === "number" && typeof parsed.total === "number") {
        return parsed;
      }
    }
  } catch (e) {
    // 保存データが壊れていたら初期値に戻す
  }
  return { correct: 0, total: 0 };
}

function saveScore(score) {
  localStorage.setItem(SCORE_KEY, JSON.stringify(score));
}

/* ---------- クイズの進行状態 ---------- */
let score = loadScore();       // 累計スコア（localStorageと連動）
let currentIndex = 0;          // 今何問目か
let sessionCorrect = 0;        // この周回での正解数
let answered = false;          // 現在の問題に回答済みかどうか

const progressEl = document.getElementById("quiz-progress");
const questionEl = document.getElementById("quiz-question");
const choicesEl = document.getElementById("quiz-choices");
const feedbackEl = document.getElementById("quiz-feedback");
const nextButton = document.getElementById("quiz-next");
const doneEl = document.getElementById("quiz-done");
const scoreEl = document.getElementById("quiz-score");

function renderScore() {
  scoreEl.textContent = score.correct + " / " + score.total;
}

/* 問題を1問表示する */
function renderQuestion() {
  const q = QUIZ_QUESTIONS[currentIndex];
  answered = false;

  progressEl.textContent =
    "第 " + (currentIndex + 1) + " 問 / 全 " + QUIZ_QUESTIONS.length + " 問";
  questionEl.textContent = q.question;
  feedbackEl.hidden = true;
  feedbackEl.textContent = "";
  nextButton.hidden = true;
  doneEl.hidden = true;

  // 選択肢ボタンを作り直す
  choicesEl.innerHTML = "";
  const labels = ["A", "B"];
  q.choices.forEach((choiceText, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = labels[i] + ". " + choiceText;
    button.addEventListener("click", () => answer(i, button));
    choicesEl.appendChild(button);
  });
}

/* 選択肢が押されたときの処理：即時フィードバック＋解説表示 */
function answer(selectedIndex, selectedButton) {
  if (answered) return; // 二重回答を防ぐ（スコアを重複して数えないため）
  answered = true;

  const q = QUIZ_QUESTIONS[currentIndex];
  const isCorrect = selectedIndex === q.answer;

  // 累計スコアを更新して保存する
  score.total += 1;
  if (isCorrect) {
    score.correct += 1;
    sessionCorrect += 1;
  }
  saveScore(score);
  renderScore();

  // ボタンの色付け: 正解は緑、選んだ不正解は赤
  const buttons = choicesEl.querySelectorAll("button");
  buttons.forEach((btn, i) => {
    btn.disabled = true;
    if (i === q.answer) btn.classList.add("correct");
    if (i === selectedIndex && !isCorrect) btn.classList.add("wrong");
  });

  feedbackEl.textContent =
    (isCorrect ? "正解です。\n" : "不正解です。正解は " + (q.answer === 0 ? "A" : "B") + " です。\n") +
    q.explanation;
  feedbackEl.hidden = false;

  nextButton.textContent =
    currentIndex + 1 < QUIZ_QUESTIONS.length ? "次の問題へ" : "結果を見る";
  nextButton.hidden = false;
}

/* 「次の問題へ」: 最後まで行ったら結果を表示する */
nextButton.addEventListener("click", () => {
  currentIndex += 1;
  if (currentIndex < QUIZ_QUESTIONS.length) {
    renderQuestion();
  } else {
    showDone();
  }
});

/* 全問終わったときの表示 */
function showDone() {
  progressEl.textContent = "全 " + QUIZ_QUESTIONS.length + " 問が終わりました";
  questionEl.textContent = "";
  choicesEl.innerHTML = "";
  feedbackEl.hidden = true;
  nextButton.hidden = true;

  doneEl.innerHTML =
    "今回は " + QUIZ_QUESTIONS.length + " 問中 " + sessionCorrect + " 問正解でした。" +
    ' <button type="button" class="small-button" id="quiz-restart">最初からもう一度</button>';
  doneEl.hidden = false;

  // 「もう一度」ボタンで周回をリセットする（累計スコアは残る）
  document.getElementById("quiz-restart").addEventListener("click", () => {
    currentIndex = 0;
    sessionCorrect = 0;
    renderQuestion();
  });
}

/* スコアリセットボタン */
document.getElementById("quiz-reset").addEventListener("click", () => {
  score = { correct: 0, total: 0 };
  saveScore(score);
  renderScore();
});

/* 初期表示 */
renderScore();
renderQuestion();

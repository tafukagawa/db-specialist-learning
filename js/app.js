"use strict";

/* ============================================================
   DBスペシャリスト学習アプリ 本体スクリプト
   役割:
     1. sql.js（ブラウザ内SQLite）を起動する
     2. 社員マスタ・部署マスタを作って初期データを入れる
     3. テーブルの中身を画面に表示する
     4. SQLプレイグラウンド（自由実行＋プリセット）を動かす
   ============================================================ */

/* ---------- 初期データ ----------
   チャットの学習で使っているのと同じデータです。
   D40 経理部は「社員ゼロの部署」で、外部結合の例に使います。 */
const EMPLOYEES = [
  // [社員コード, 社員名, 部署コード, 給与]
  ["E001", "田中", "D10", 350000],
  ["E002", "佐藤", "D10", 420000],
  ["E003", "鈴木", "D20", 380000],
  ["E004", "高橋", "D20", 300000],
  ["E005", "伊藤", "D30", 500000],
];

const DEPARTMENTS = [
  // [部署コード, 部署名]
  ["D10", "営業部"],
  ["D20", "開発部"],
  ["D30", "総務部"],
  ["D40", "経理部"], // 社員が1人もいない部署
];

/* ---------- プリセットクエリ ----------
   ボタンを押すと、そのSQLが入力欄に入ります。
   そのまま「実行する」を押しても、書き換えてから実行してもOKです。 */
const PRESET_QUERIES = [
  {
    label: "INNER JOIN",
    sql:
      "-- 内部結合: 両方の表に相手がいる行だけが残る\n" +
      "-- （D40 経理部は社員がいないので出てこない）\n" +
      "SELECT D.部署コード, D.部署名, E.社員名\n" +
      "FROM 部署マスタ D\n" +
      "INNER JOIN 社員マスタ E ON E.部署コード = D.部署コード\n" +
      "ORDER BY D.部署コード, E.社員コード;",
  },
  {
    label: "LEFT JOIN",
    sql:
      "-- 左外部結合: 左の表（部署マスタ）は全部残る\n" +
      "-- （D40 経理部も残り、社員名が NULL になる）\n" +
      "SELECT D.部署コード, D.部署名, E.社員名\n" +
      "FROM 部署マスタ D\n" +
      "LEFT JOIN 社員マスタ E ON E.部署コード = D.部署コード\n" +
      "ORDER BY D.部署コード, E.社員コード;",
  },
  {
    label: "EXISTS",
    sql:
      "-- EXISTS: 社員が1人以上いる部署だけを出す\n" +
      "-- 内側のSQLが外側の D.部署コード を参照しているので「相関副問合せ」\n" +
      "SELECT D.部署コード, D.部署名\n" +
      "FROM 部署マスタ D\n" +
      "WHERE EXISTS (\n" +
      "  SELECT * FROM 社員マスタ E WHERE E.部署コード = D.部署コード\n" +
      ");",
  },
  {
    label: "NOT EXISTS",
    sql:
      "-- NOT EXISTS: 社員が1人もいない部署だけを出す（結果は D40 経理部のみ）\n" +
      "SELECT D.部署コード, D.部署名\n" +
      "FROM 部署マスタ D\n" +
      "WHERE NOT EXISTS (\n" +
      "  SELECT * FROM 社員マスタ E WHERE E.部署コード = D.部署コード\n" +
      ");",
  },
  {
    label: "RANK() OVER",
    sql:
      "-- RANK(): 部署ごとに給与が高い順の順位を各行に付ける\n" +
      "-- 行は潰れず、社員5人のまま出てくるのがウィンドウ関数の特徴\n" +
      "SELECT 社員名, 部署コード, 給与,\n" +
      "  RANK() OVER (PARTITION BY 部署コード ORDER BY 給与 DESC) AS 部署内順位\n" +
      "FROM 社員マスタ\n" +
      "ORDER BY 部署コード, 部署内順位;",
  },
  {
    label: "AVG() OVER",
    sql:
      "-- AVG() OVER: 各行に「自分の部署の平均給与」を貼る\n" +
      "-- GROUP BY と違い、行は5行のまま減らない\n" +
      "SELECT 社員名, 部署コード, 給与,\n" +
      "  AVG(給与) OVER (PARTITION BY 部署コード) AS 部署平均\n" +
      "FROM 社員マスタ\n" +
      "ORDER BY 部署コード, 社員コード;",
  },
  {
    label: "SUM() OVER（累計）",
    sql:
      "-- SUM() OVER (ORDER BY ...): 上から順に足していく「累計」\n" +
      "-- 通帳の残高のようなイメージ\n" +
      "SELECT 社員コード, 社員名, 給与,\n" +
      "  SUM(給与) OVER (ORDER BY 社員コード) AS 累計\n" +
      "FROM 社員マスタ\n" +
      "ORDER BY 社員コード;",
  },
  {
    label: "SUM() OVER ()（全体合計）",
    sql:
      "-- OVER () が空っぽだと、表全体が1つの窓になり、全行に同じ合計が貼られる\n" +
      "-- 割合（構成比）の計算に使う: 給与 / 全体合計 * 100\n" +
      "SELECT 社員名, 給与,\n" +
      "  SUM(給与) OVER () AS 全体合計,\n" +
      "  ROUND(給与 * 100.0 / SUM(給与) OVER (), 1) AS 割合パーセント\n" +
      "FROM 社員マスタ\n" +
      "ORDER BY 社員コード;",
  },
  {
    label: "UNION",
    sql:
      "-- UNION: 2つのSELECT結果を縦に重ねる。重複する行は消える\n" +
      "-- （佐藤は上下どちらにも出るが、結果では1回だけ）\n" +
      "SELECT 社員名 FROM 社員マスタ WHERE 部署コード = 'D10'\n" +
      "UNION\n" +
      "SELECT 社員名 FROM 社員マスタ WHERE 給与 >= 420000;",
  },
  {
    label: "UNION ALL",
    sql:
      "-- UNION ALL: 重複を消さず、そのまま全部積む\n" +
      "-- （佐藤が2回出てくる。UNION と見比べてください）\n" +
      "SELECT 社員名 FROM 社員マスタ WHERE 部署コード = 'D10'\n" +
      "UNION ALL\n" +
      "SELECT 社員名 FROM 社員マスタ WHERE 給与 >= 420000;",
  },
];

/* データベース本体。初期化が終わるまで null のままにしておく */
let db = null;

/* ============================================================
   汎用: クエリ結果（列名の配列＋値の2次元配列）をHTMLの表にする
   sql.js の db.exec() は [{ columns: [...], values: [[...], ...] }]
   という形で結果を返すので、それを <table> に変換します。
   ============================================================ */
function resultToTableHtml(result) {
  if (!result || result.values.length === 0) {
    return '<p class="note">結果は0件でした。</p>';
  }

  let html = "<table><thead><tr>";
  for (const col of result.columns) {
    html += "<th>" + escapeHtml(col) + "</th>";
  }
  html += "</tr></thead><tbody>";

  for (const row of result.values) {
    html += "<tr>";
    for (const value of row) {
      // NULL はそのまま "NULL" と表示して、空欄と区別できるようにする
      if (value === null) {
        html += "<td>NULL</td>";
      } else if (typeof value === "number") {
        // 数値は右寄せ＋3桁区切りで表示する（元の値は変えていない）
        html += '<td class="num">' + value.toLocaleString("ja-JP") + "</td>";
      } else {
        html += "<td>" + escapeHtml(String(value)) + "</td>";
      }
    }
    html += "</tr>";
  }
  html += "</tbody></table>";
  return html;
}

/* HTMLに文字列を埋め込むときのエスケープ（タグとして解釈されないようにする） */
function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/* ============================================================
   データベースの初期化
   ============================================================ */
async function initDatabase() {
  // sql.js の WebAssembly 本体を CDN から読み込む設定
  const SQL = await initSqlJs({
    locateFile: (file) =>
      "https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.8.0/" + file,
  });

  db = new SQL.Database();

  // テーブル定義（テーブル名・列名は日本語のまま）
  db.run(
    "CREATE TABLE 社員マスタ (" +
      "  社員コード TEXT PRIMARY KEY," +
      "  社員名 TEXT," +
      "  部署コード TEXT," +
      "  給与 INTEGER" +
      ");"
  );
  db.run(
    "CREATE TABLE 部署マスタ (" +
      "  部署コード TEXT PRIMARY KEY," +
      "  部署名 TEXT" +
      ");"
  );

  // 初期データの投入（? のプレースホルダで値を安全に渡す）
  for (const row of EMPLOYEES) {
    db.run("INSERT INTO 社員マスタ VALUES (?, ?, ?, ?);", row);
  }
  for (const row of DEPARTMENTS) {
    db.run("INSERT INTO 部署マスタ VALUES (?, ?);", row);
  }

  renderMasterTables();
  buildPresetButtons();
  document.getElementById("run-status").textContent = "準備ができました。";
}

/* マスタ2つの中身を画面に表示する
   プレイグラウンドで UPDATE 等を実行した後にも呼び直して、表示を最新に保つ */
function renderMasterTables() {
  const emp = db.exec("SELECT * FROM 社員マスタ ORDER BY 社員コード;");
  document.getElementById("employee-table").innerHTML = resultToTableHtml(emp[0]);

  const dep = db.exec("SELECT * FROM 部署マスタ ORDER BY 部署コード;");
  document.getElementById("department-table").innerHTML = resultToTableHtml(dep[0]);
}

/* ============================================================
   SQLプレイグラウンド
   ============================================================ */

/* プリセットボタン一覧を PRESET_QUERIES から作る */
function buildPresetButtons() {
  const container = document.getElementById("preset-buttons");
  container.innerHTML = "";

  for (const preset of PRESET_QUERIES) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = preset.label;
    // ボタンを押したら、そのSQLを入力欄にセットする
    button.addEventListener("click", () => {
      document.getElementById("sql-input").value = preset.sql;
      document.getElementById("sql-error").hidden = true;
    });
    container.appendChild(button);
  }
}

/* 入力欄のSQLを実行して、結果またはエラーを表示する */
function runSql() {
  const sql = document.getElementById("sql-input").value;
  const resultBox = document.getElementById("sql-result");
  const errorBox = document.getElementById("sql-error");
  const status = document.getElementById("run-status");

  errorBox.hidden = true;
  errorBox.textContent = "";

  if (!db) {
    errorBox.textContent = "データベースの準備がまだ終わっていません。少し待ってから実行してください。";
    errorBox.hidden = false;
    return;
  }

  try {
    const results = db.exec(sql);

    if (results.length === 0) {
      // SELECT以外（UPDATE / INSERT / CREATE など）は結果表が返ってこない
      resultBox.innerHTML =
        '<p class="note">実行しました（表示する結果はありませんでした）。</p>';
    } else {
      // 複文を実行した場合は、最後の結果を表示する
      resultBox.innerHTML = resultToTableHtml(results[results.length - 1]);
    }
    status.textContent = "実行しました: " + new Date().toLocaleTimeString("ja-JP");

    // データが変わっているかもしれないので、マスタ表示も更新しておく
    renderMasterTables();
  } catch (error) {
    // SQLite のエラーメッセージをそのまま見せる（学習の手がかりになるため）
    errorBox.textContent = "エラー: " + error.message;
    errorBox.hidden = false;
    status.textContent = "";
  }
}

/* ============================================================
   起動処理
   ============================================================ */
document.getElementById("run-button").addEventListener("click", runSql);

// ページ読み込み時にデータベースを初期化する
initDatabase().catch((error) => {
  const errorBox = document.getElementById("sql-error");
  errorBox.textContent =
    "データベースの初期化に失敗しました。ネットワーク接続を確認してください。詳細: " +
    error.message;
  errorBox.hidden = false;
});

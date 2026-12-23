// ==UserScript==
// @name         Inoreader Colorful Listview
// @namespace    http://inoreader.colorful.list.view
// @version      2.0.0
// @description  Inoreaderの記事リストを、フィードソースごとに自動で色分けする
// @author       zzznu
// @license      LicenseRef-MITNC-1.0
// @match        https://*.inoreader.com/*
// @grant        none
// @inject-into  content
// @run-at       document-end
// @noframes
// @homepageURL  https://github.com/zzznu/inoreader-colorful-listview
// @supportURL   https://github.com/zzznu/inoreader-colorful-listview/issues
// @downloadURL  https://raw.githubusercontent.com/zzznu/inoreader-colorful-listview/main/inoreader-colorful-listview.user.js
// @updateURL    https://raw.githubusercontent.com/zzznu/inoreader-colorful-listview/main/inoreader-colorful-listview.user.js
// ==/UserScript==
//
// Inspired by yamalight/feedly-colorful-list-view
// https://github.com/yamalight/feedly-colorful-list-view

(() => {
  'use strict';

  // ---- 設定 ----
  const TINT = 0.18;        // 通常時の色の濃さ (0-1)
  const TINT_HOVER = 0.32;  // マウスを載せた時の色の濃さ (0-1)
  const SAT_MIN = 35;       // 彩度の下限 (%)
  const SAT_RANGE = 40;     // 彩度の振れ幅 (%)

  // 二重に動かさない（スクリプトマネージャーの再注入など）
  const STYLE_ID = 'ino-colorful-listview';
  if (document.getElementById(STYLE_ID)) return;

  // 記事の行。Inoreaderは全ての表示形式で行を .ar とし、
  // フィードの番号を data-suid に入れている。
  // 読込中の仮の行には data-suid が無いので、自然に対象から外れる
  const ROW = '.ar[data-suid]';

  // 色は行ごとの変数 --ino-color（色相 彩度）で渡すので、
  // フィードが何件あってもスタイルシートはこの1枚で済む。
  // 背景色には触らず半透明の色を上に重ねるので、どのテーマでも文字が読め、
  // Inoreader側の既読・選択中の色も残る。
  // 変数が無い行では background-image が無効になり、何も塗られない。
  // 開いて本文を読んでいる記事（.article_expanded）は、読みやすさのため塗らない
  const LIST_ROW = `#reader_pane ${ROW}:not(.article_expanded)`;
  const color = 'hsl(var(--ino-color) 50% / var(--ino-alpha))';
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    ${LIST_ROW} {
      --ino-alpha: ${TINT};
      background-image: linear-gradient(${color}, ${color}) !important;
    }
    ${LIST_ROW}:hover {
      --ino-alpha: ${TINT_HOVER};
    }
    #reader_pane .article_unreaded .article_feed_title {
      font-weight: bold !important;
    }
  `;
  document.head.append(style);

  // フィードの番号 → 色相(0-359)と彩度。FNV-1aハッシュで、
  // 番号が近いフィード同士でも色が散らばる
  function colorFor(id) {
    let h = 0x811c9dc5;
    for (let i = 0; i < id.length; i++) {
      h = Math.imul(h ^ id.charCodeAt(i), 0x01000193);
    }
    h >>>= 0;
    return `${h % 360} ${SAT_MIN + ((h >>> 9) % (SAT_RANGE + 1))}%`;
  }

  function paint(row) {
    const id = row.dataset.suid;
    if (id) row.style.setProperty('--ino-color', colorFor(id));
  }

  function paintAll(root) {
    for (const row of root.querySelectorAll(ROW)) paint(row);
  }

  // 行は data-suid が付いた状態で追加されるので、追加された要素だけを見れば足りる
  new MutationObserver((records) => {
    for (const { addedNodes } of records) {
      for (const node of addedNodes) {
        if (node.nodeType !== 1) continue;
        if (node.matches(ROW)) paint(node);
        else if (node.firstElementChild) paintAll(node);
      }
    }
  }).observe(document.body, { childList: true, subtree: true });

  paintAll(document);
})();

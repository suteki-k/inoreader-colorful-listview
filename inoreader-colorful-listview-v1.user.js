// ==UserScript==
// @name         Inoreader Colorful Listview
// @namespace    http://inoreader.colorful.list.view
// @version      1.1.0
// @description  Inoreaderの記事リストをフィードソースごとにカラーリングする
// @author       zzznu
// @license      LicenseRef-MITNC-1.0
// @match        https://*.inoreader.com/*
// @match        https://inoreader.com/*
// @grant        GM_addStyle
// @inject-into  content
// @run-at       document-idle
// @noframes
// @homepageURL  https://github.com/zzznu/inoreader-colorful-listview
// @supportURL   https://github.com/zzznu/inoreader-colorful-listview/issues
// @downloadURL  https://raw.githubusercontent.com/zzznu/inoreader-colorful-listview/main/inoreader-colorful-listview.user.js
// @updateURL    https://raw.githubusercontent.com/zzznu/inoreader-colorful-listview/main/inoreader-colorful-listview.user.js
// ==/UserScript==
//
// Inspired by yamalight/feedly-colorful-list-view
// https://github.com/yamalight/feedly-colorful-list-view

(function () {
  'use strict';

  // 二重実行の防止（ユーザースクリプトマネージャーの再注入など）
  const ROOT = document.documentElement;
  if (!ROOT || ROOT.hasAttribute('data-ino-colorful')) return;
  ROOT.setAttribute('data-ino-colorful', '');

  // -------------------------------------------------------
  // 設定（ライト/ダーク両対応）
  // 背景色を上書きせず半透明の色を重ねるため、
  // Inoreader側の地の色（ライト=白 / ダーク=黒）がそのまま残り、
  // どちらのテーマでも文字のコントラストが保たれる
  // -------------------------------------------------------
  const TINT = 0.18;           // 通常時の着色の濃さ(0-1)
  const TINT_HOVER = 0.32;     // ホバー時の着色の濃さ(0-1)
  const SAT_MIN = 35;          // 彩度の下限(%)
  const SAT_RANGE = 40;        // 彩度の振れ幅(%)

  // -------------------------------------------------------
  // セレクタ候補（新旧UI対応）
  // -------------------------------------------------------
  // 意図的に限定的なセレクタのみを使う。
  // [data-index] や .source のような汎用セレクタは、UI変更時に
  // サイドバー等の無関係な要素まで着色してしまうため採用しない。
  // 全て空振りした場合は「何も塗らない」で安全側に倒す
  const ROW_SELECTORS = [
    '.article_tile',           // 新デザイン（タイル/リストビュー共通）
    '.ar',                     // 旧デザイン
  ];
  const TITLE_SELECTORS = [
    '.article_tile_source',    // 新デザイン
    '.article_feed_title',     // 旧デザイン
    '.feed_title',             // 中間デザイン
    '.story_feed_title',       // 別バリアント
  ];
  const ROW_SEL = ROW_SELECTORS.join(',');
  const MAX_TITLE_LEN = 300;   // これより長い文字列はフィード名ではないとみなす
  const COLOR_CACHE_MAX = 2000;

  // -------------------------------------------------------
  // 静的CSS（注入はこの一度だけ。フィード数が増えてもstyleは増えない）
  // 色は行ごとのCSSカスタムプロパティで渡す
  //
  // background-color ではなく background-image に単色グラデーションを敷く。
  // background-color は触らないので、Inoreaderの既読/選択中のハイライトも生き残る
  // -------------------------------------------------------
  const tint = (alpha) => {
    const c = `hsl(var(--ino-h) var(--ino-s) 50% / ${alpha})`;
    return `linear-gradient(${c}, ${c})`;
  };

  const CSS = `
    [data-ino-color] {
      background-image: ${tint(TINT)} !important;
    }
    [data-ino-color]:hover {
      background-image: ${tint(TINT_HOVER)} !important;
    }
    /* 行の中に行が入れ子になったUIでも色が二重に重ならないようにする */
    [data-ino-color] [data-ino-color],
    [data-ino-color] [data-ino-color]:hover {
      background-image: none !important;
    }
    .article_tile.unread .article_tile_source,
    .article_tile.unread .feed_title,
    .article_unreaded .article_feed_title,
    .story_unread .story_feed_title {
      font-weight: bold !important;
    }
  `;

  // GM_addStyle を提供しない環境や、呼び出しが失敗する環境でも止まらないよう
  // 素の <style> 注入で代替する
  function addStyle(css) {
    try {
      if (typeof GM_addStyle === 'function') {
        GM_addStyle(css);
        return;
      }
    } catch (_) { /* フォールバックへ */ }
    const style = document.createElement('style');
    style.textContent = css;
    (document.head || ROOT).appendChild(style);
  }
  addStyle(CSS);

  // -------------------------------------------------------
  // 色計算：FNV-1aハッシュ → 色相0-359 / 彩度SAT_MIN〜SAT_MIN+SAT_RANGE
  // 似た名前のフィードでも色が散らばる
  // -------------------------------------------------------
  const colorCache = new Map();

  function colorFor(title) {
    let c = colorCache.get(title);
    if (c) return c;
    let h = 0x811c9dc5;
    for (let i = 0; i < title.length; i++) {
      h ^= title.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    h >>>= 0;
    c = {
      hue: String(h % 360),
      sat: SAT_MIN + ((h >>> 9) % (SAT_RANGE + 1)) + '%',
    };
    // 想定外の要素を拾い続けても無制限に膨らまないよう上限を設ける
    if (colorCache.size >= COLOR_CACHE_MAX) colorCache.clear();
    colorCache.set(title, c);
    return c;
  }

  // -------------------------------------------------------
  // 行ごとの状態はDOM属性ではなくWeakMapに持つ。
  // 行が消えれば自動で解放され、Inoreaderが行を複製しても
  // 複製側は未処理として正しく塗り直される
  // -------------------------------------------------------
  const painted = new WeakMap();   // row -> 塗った時のフィード名
  let titleSelector = null;        // 一度ヒットしたタイトルセレクタを優先

  function findTitleEl(row) {
    if (titleSelector) {
      const el = row.querySelector(titleSelector);
      if (el) return el;
    }
    for (const sel of TITLE_SELECTORS) {
      if (sel === titleSelector) continue;
      const el = row.querySelector(sel);
      if (el) {
        titleSelector = sel;
        return el;
      }
    }
    return null;
  }

  function clearRow(row) {
    if (!painted.has(row)) return;
    painted.delete(row);
    row.removeAttribute('data-ino-color');
    row.style.removeProperty('--ino-h');
    row.style.removeProperty('--ino-s');
  }

  function colorizeRow(row) {
    const titleEl = findTitleEl(row);
    const title = titleEl ? titleEl.textContent.trim() : '';
    // 仮想スクロールでDOMノードが別記事・読込中表示に再利用された場合、
    // フィード名が取れなければ古い色を残さず消す
    if (!title || title.length > MAX_TITLE_LEN) {
      clearRow(row);
      return;
    }
    const { hue, sat } = colorFor(title);
    // Inoreader側がstyle属性を書き換えて変数が消えた場合も塗り直す
    if (
      painted.get(row) === title &&
      row.hasAttribute('data-ino-color') &&
      row.style.getPropertyValue('--ino-h') === hue
    ) return;
    painted.set(row, title);
    row.style.setProperty('--ino-h', hue);
    row.style.setProperty('--ino-s', sat);
    row.setAttribute('data-ino-color', '');
  }

  // 1行の失敗（想定外のDOMなど）で全体が止まらないよう個別に保護する
  function safeColorize(row) {
    try {
      colorizeRow(row);
    } catch (e) {
      console.debug('[Inoreader Colorful Listview]', e);
    }
  }

  // -------------------------------------------------------
  // 差分処理：MutationObserverの記録から「変化した行」だけを集め、
  // requestAnimationFrame で1フレーム1回まとめて塗る。
  // 毎回ページ全体を走査しないので、記事数が多くても負荷は変化量に比例する
  // -------------------------------------------------------
  const dirty = new Set();
  let scheduled = false;

  function closestRow(node) {
    const el = node.nodeType === 1 ? node : node.parentElement;
    return el ? el.closest(ROW_SEL) : null;
  }

  function collect(records) {
    for (const rec of records) {
      const row = closestRow(rec.target);
      if (row) dirty.add(row);
      if (rec.type !== 'childList') continue;
      for (const n of rec.addedNodes) {
        if (n.nodeType !== 1 || row) continue; // 行の内側の追加は上で拾い済み
        if (n.matches(ROW_SEL)) dirty.add(n);
        else if (n.firstElementChild) {
          for (const r of n.querySelectorAll(ROW_SEL)) dirty.add(r);
        }
      }
    }
  }

  function flush() {
    scheduled = false;
    for (const row of dirty) {
      if (row.isConnected) safeColorize(row);
    }
    dirty.clear();
  }

  const observer = new MutationObserver((records) => {
    collect(records);
    if (dirty.size === 0 || scheduled) return;
    scheduled = true;
    requestAnimationFrame(flush);
  });

  function start() {
    // 自分の書き込みは属性だけなので、childList/characterData の監視ではループしない
    observer.observe(document.body, {
      childList: true,
      characterData: true,
      subtree: true,
    });
    for (const row of document.querySelectorAll(ROW_SEL)) safeColorize(row);
  }

  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start, { once: true });
})();

# 無限脳トレ（MUGEN NOUTORE）

数理・空間・論理の **完全自動生成100種** を、**「考えなくていいタイムラインUI」** と **「散歩できるトポグラフィ脳マップ」** で無限に楽しめる完全クライアントサイドの脳トレ Web アプリです。

- **Live Demo**: https://mugen-noutore.pages.dev/
- **License**: [GNU General Public License v3.0 (GPL-3.0)](./LICENSE)

---

## 主な特徴

- **100% プロシージャル無限生成（全100種）**
  - 知識系・漢字系・数列系を排し、乱数シードとアルゴリズムから毎回新しく問題を生成できる種目のみ100種類を収録しています。
  - 3領域構成：**数理・計算（36種）** / **空間・図形（32種）** / **論理・古典（32種）**
- **無限レベルアップ & 種目別リセット**
  - 1回クリアするたびに即座に `Lv.+1`（`Lv.1 → Lv.∞`、ミスしてもレベルは下がりません）。
  - 盤面サイズや桁数・手数もレベルに応じて段階的に拡張（例：数独 `4×4 → 9×9`、魔方陣 `3×3 → 5×5`、ライツアウト `3×3 → 7×7`、スライドパズル `8 → 15 → 24`、ハノイの塔 `3 → 7` 段、カックロ・ひとりにしてくれ等）。
  - 各ゲームカードおよびトポグラフィ詳細から、種目ごとにいつでも `Lvリセット` が可能です。
- **解答スピード連動スコア & 絶対レート**
  - 解答にかかった秒数に応じてスコアが変動し、全体の絶対レート（`Rate`）と領域別レーダーに反映されます。
- **2つのUIモード**
  - **タイムラインモード（デフォルト）**: [「考えなくていいUI」](https://note.com/ritar/n/n9e960988c8c8) に着想を得た縦一直線カードフィード。メニュー選択なしで1問目からすぐ遊べます。
  - **トポグラフィモード**: 3領域100種を俯瞰・検索・絞り込みできるマップ＆リストと3軸レーダーチャート。
- **フラッシュ系スタートボタン方式**
  - フラッシュ暗算や経路記憶など一瞬で消える問題は、準備画面から `スタート` を押してから表示が始まります。
- **アカウント不要の進捗引き継ぎ（保存キー）**
  - 進捗はブラウザの `localStorage` に自動保存され、ヘッダーの鍵アイコンから `MNT1-` 形式の保存キーを発行・復元することで別端末へ移行できます。
- **モバイル対応・ダーク/ライト切替・効果音ON/OFF**
  - バックエンド・DB・トラッキング一切なしの完全静的サイトとして動作します。

## 収録領域（全100種）

| 領域 | 種目数 | 代表的な種目 |
| :--- | ---: | :--- |
| **数理・計算** | 36 | 瞬間暗算、フラッシュ暗算、魔方陣、メイクテン、最大公約数・最小公倍数、素因数分解、2進数/16進数変換、モジュロ演算、連立方程式、確率計算 など |
| **空間・図形** | 32 | メンタルローテーション、3面サイコロ転がし、仲間外れ探索、最短経路・経路記憶、積み木カウント、線対称・点対称、重心推定、スライドパズル、ノノグラム など |
| **論理・古典** | 32 | ミニ数独（`4×4 → 9×9`）、不等号数独、ライツアウト、ハノイの塔、レイヴン視覚行列、ヒット＆ブロー、真理値表・論理回路、最短経路（ダイクストラ）、ビルディングパズル、ミニカックロ、ひとりにしてくれ など |

## 技術スタック

- **Frontend**: React 19 + TypeScript 5
- **Build Tool**: Vite 6
- **Icons**: Lucide React
- **Hosting**: Cloudflare Pages（完全静的配信）

## ローカル開発

```bash
npm install
npm run dev
```

型チェック・本番ビルド：

```bash
npm run typecheck
npm run build
```

生成された `dist/` を Cloudflare Pages / GitHub Pages / Vercel / Netlify などの静的ホスティングへそのまま配置できます。

## ライセンス

このプロジェクトは **GNU General Public License v3.0 (GPL-3.0)** のもとで公開されています。詳細は [LICENSE](./LICENSE) をご覧ください。

---

## English Summary

**MUGEN NOUTORE** is an open-source, 100% client-side brain-training web application featuring **100 purely procedural infinite puzzles** across three domains (**Calculation 36**, **Spatial 32**, **Logic & Classics 32**). It offers a frictionless vertical Timeline feed alongside a searchable Topography map, monotonic infinite leveling (`Lv.1 → ∞`) with per-game reset, speed-based scoring, and serverless save-key export/import (`MNT1-`).

Licensed under **GNU GPL-3.0**. See [LICENSE](./LICENSE) for full terms.

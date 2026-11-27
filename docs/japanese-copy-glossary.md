# FoldLens 日本語UIの用語方針

略語・固有名・識別子を保ち、操作と説明は自然な日本語で書きます。英文の単語を部分置換して日本語の文を作らず、件数・状態・対象範囲から各言語の文全体を構成します。

| 原語 | 基本表記 |
| --- | --- |
| Chain / Residue / Atom / Ligand | 鎖 / 残基 / 原子 / リガンド |
| prediction / model / ensemble | 予測 / 予測モデル / 読み込んだモデル群 |
| interface / contact | 界面 / 接触 |
| confidence / uncertainty | 予測信頼度 / 不確かさ |
| distinct coordinates | 異なる座標セット |
| reproducibility | モデル間の一致（独立した予測実行の再現性とは区別） |
| prediction variability | モデル間の位置のばらつき |
| finding / evidence | 所見 / 根拠 |
| supporting / counter / unknown | 所見を支持する根拠 / 所見を弱める根拠 / このデータだけでは判断できないこと |
| contact overlap / unaligned | 接触一致率 / 未重ね合わせ |
| synthetic data / metadata | 人工データ / 基本情報（文献では書誌情報） |
| reference / alignment | 基準モデル / 重ね合わせ |
| saved view / representation | 保存した表示設定 / 表示形式 |
| private（研究ノート） | 標準の書き出しに含めない |
| withdraw | 取り下げる / 取り下げ済み |
| export / sign in / credits | 書き出す / ログイン / クレジット |

AlphaFold 3、FoldLens、PAE、pLDDT、ipTM、pTM、RMSD、iRMSD、UniProt、InterPro、Quick、Deep、Researcherは原表記を保ちます。ファイル名・ID・配列・原子名・残基名・残基番号・数値・単位・閾値・版番号は翻訳しません。利用者の文章と出典の原題も保ちます。

説明はです・ます、ボタンは短い動作名を基本にします。「未取得」「評価不可」「該当なし」「0」を区別します。計算上の接触を結合の証明、モデル間の差を分子運動、座標の違いを独立した予測実行の証明とは表現しません。形式・整合性の確認を科学的検証と呼びません。

画面・動的文言・エラー・レポート・読み上げラベルにも同じ方針を適用します。表示用の翻訳は保存済みデータ、解析の識別子、計算条件を変更しません。

同じ指標の評価区分は画面間で揃えます。ipTMは0.8以上・0.6以上、pTMは0.8以上・0.5以上を区分の境として表示します（実験的な正しさの判定ではありません）。しきい値は「以上」「以下」「超」を省略せず、過半数は50%超とします。

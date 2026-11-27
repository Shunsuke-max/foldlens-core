import type { UiLocale } from './uiCopy';

type NoticeTemplate = { id: string; pattern: RegExp; ja: (...values: string[]) => string };
/** Complete-message templates for parser output, including saved sessions from older versions. */
const templates: NoticeTemplate[] = [
  { id:'demoCoordinates', pattern:/^Demo structure: PDB 4HLA\. All five entries reuse the same experimental coordinates; only the illustrative confidence values vary\.$/, ja:()=>'PDB 4HLAの実験構造を使うサンプルです。5件とも座標は同一で、説明用の信頼度の値だけが異なります。' },
  { id: 'lookupWait', pattern: /^Please\ wait\ before\ another\ provider\ request\.$/, ja: () => '取得先の回数制限があります。時間をおいて再試行してください。' },
  { id: 'lookupMissing', pattern: /^No\ record\ found\ for\ this\ identifier\.$/, ja: () => 'このIDに該当する記録は見つかりませんでした。' },
  { id: 'lookupUnavailable', pattern: /^Provider\ unavailable\ or\ rate\ limited\.\ This\ is\ not\ a\ negative\ research\ result\.$/, ja: () => '取得先の障害または回数制限により取得できません。研究結果が否定されたことを意味しません。' },
  { id: 'lookupNone', pattern: /^No\ matches\ within\ this\ query\.\ Not\ proof\ of\ absence\.$/, ja: () => 'この検索条件で該当する記録はありません。記録が存在しないことの証明ではありません。' },
  { id: 'lookupFirst', pattern: /^First\ page\ only\.\ Coverage\ shown\ per\ source;\ full\ text\ not\ fetched\.$/, ja: () => '最初のページのみ取得しています。取得範囲は出典ごとに表示します。全文は取得していません。' },
  { id: 'lookupFailed', pattern: /^Provider\ request\ failed\ \(network,\ timeout,\ redirect,\ oversized\ or\ invalid\ response\)\.\ Manual\ entry\ remains\ available\.$/, ja: () => '取得先に接続できないか、応答を読み取れませんでした。手動での記録は引き続き利用できます。' },
  { id: 'missingPae', pattern: /^No PAE array was found; the structure is still available\.$/, ja: () => 'PAEデータが見つかりませんでした。構造の表示は利用できます。' },
  { id: 'missingPlddt', pattern: /^No AlphaFold pLDDT values were found; experimental B-factors are not interpreted as confidence\.$/, ja: () => 'AlphaFoldのpLDDT値が見つかりませんでした。実験構造のB因子は予測信頼度として扱いません。' },
  { id: 'syntheticTeaching', pattern: /^Synthetic teaching data:.*$/, ja: () => '人工的に作成した主鎖座標と説明用の信頼度を使う学習用データです。AF3の予測や実験構造ではありません。乱数シードは記録されていません。' },
  { id: 'scenario', pattern: /^Scenario: (stable|disagreement|ambiguous)\..*$/, ja: s => '学習用の例：' + ({stable:'類似した配置',disagreement:'異なる配置を含む',ambiguous:'過半数に共通する配置なし'} as Record<string,string>)[s] + '。所見は通常の解析ルールで算出しており、結論を事前に固定していません。' },
  { id: 'unsupportedJson', pattern: /^(\d+) JSON (?:file was|files were) ignored because the content was not a supported object\.$/, ja: n => '未対応の形式のため、JSONファイル'+n+'件を読み込みませんでした。' },
  { id: 'duplicateCopies', pattern: /^(\d+) duplicate top-level structure (?:copy was|copies were) removed\.$/, ja: n => '最上位にあった重複した構造ファイル'+n+'件を除きました。' },
  { id: 'auxiliaryTemplates', pattern: /^(\d+) auxiliary template structure (?:file was|files were) skipped\.$/, ja: n => '補助的なテンプレート構造ファイル'+n+'件を比較対象から除きました。' },
  { id: 'ignoredFiles', pattern: /^(\d+) (?:unrelated auxiliary|unsupported) (?:file was|files were) skipped during import\.$/, ja: n => '対象外の補助ファイル'+n+'件を読み込みませんでした。' },
  { id: 'topModelOnly', pattern: /^Opened the top-ranked model only\. Other predictions in this result were not loaded\.$/, ja: () => 'ランキング最上位のモデルのみ読み込みました。他のモデルは読み込んでいません。すべてのモデルを確認する場合は、ZIPを開き直してください。' },
  { id: 'missingStructure', pattern: /^No \.cif or \.mmcif structure was found\.$/, ja: () => 'CIFまたはmmCIFの構造ファイルがありません。構造ファイルを含むZIP・フォルダを選択してください。' },
  { id: 'selectFiles', pattern: /^Choose an AlphaFold 3 ZIP, folder, CIF, or JSON output\.$/, ja: () => 'AlphaFold 3のZIP・出力フォルダ・CIF・JSONを選択してください。' },
  { id: 'maxFiles', pattern: /^Choose at most ([\d,]+) files per import\.$/, ja: n => '一度に読み込めるファイルは'+n+'件までです。対象を絞って選択してください。' },
  { id: 'oneZip', pattern: /^Choose one ZIP at a time, or extract the archives and import their result files together\.$/, ja: () => 'ZIPは一度に1つ選択してください。複数の結果を読み込む場合は、展開して結果ファイルをまとめて選択してください。' },
  { id: 'zipLimit', pattern: /^This ZIP is larger than 256 MB\..*$/, ja: () => 'ZIPが256 MiBを超えています。展開し、最上位モデルのファイルなど、必要な範囲を選択してください。' },
  { id: 'fileLimit', pattern: /^This ZIP contains more than ([\d,]+) entries\..*$/, ja: n => 'ZIP内のファイル数が上限（'+n+'件）を超えています。展開して、必要な結果ファイルのみを選択してください。' },
  { id: 'tokenLimit', pattern: /^This (?:structure|confidence file|confidence matrix) exceeds the ([\d,]+)-token limit\..*$/, ja: n => 'データがトークン数の上限（'+n+'）を超えています。より小さい結果を読み込んでください。' },
  { id: 'fileBytes', pattern: /^“(.+)” expands beyond the 256 MB per-file limit\.$/, ja: name => '「'+name+'」は展開後の上限256 MiBを超えています。対象を絞ってください。' },
  { id: 'inconsistentConfidence', pattern: /^Confidence arrays have inconsistent token or atom counts(?: in .+)?\. Import matching confidence files\.$/, ja: () => '信頼度データのトークン数または原子数が一致しません。同じ予測モデルの構造ファイルと信頼度JSONを選択してください。' },
  { id: 'inputLimit', pattern: /^(?:Expanded (?:Zstandard )?input exceeds the 256 MiB limit\.|Input JSON exceeds the 256 MiB limit\..*|The selected structure and confidence files exceed 256 MB\..*|All models exceed the current 256 MB in-memory import limit\..*)$/, ja: () => '展開後のデータが上限256 MiBを超えています。最上位モデルなど、必要なファイルのみを選択してください。' },
  { id: 'topLimit', pattern: /^(?:The top model exceeds the current 256 MB in-memory import limit\.|The structure and confidence data exceed the current 256 MB in-memory import limit, including the top model\.)$/, ja: () => '最上位モデルもメモリ上の読み込み上限256 MiBを超えています。より小さい結果を選択してください。' },
  { id: 'rankingMissing', pattern: /^Ranking metadata is incomplete or unavailable;.*$/, ja: () => 'ランキング情報が不足しているため、最上位モデルを選べません。すべてのモデルを読み込むか、必要なモデルのファイルを直接選択してください。' },
  { id: 'decompression', pattern: /^Cannot decompress (.+): (.*)$/, ja: name => '「'+name+'」を展開できませんでした。圧縮ファイルの状態や形式を確認してください。' },
  { id: 'longFilename', pattern: /^This ZIP contains an unusually long file name.*$/, ja: () => 'ZIPに長すぎるファイル名が含まれています。必要なファイルを展開し、名前を短くして読み込んでください。' },
  { id: 'archiveSizes', pattern: /^This ZIP contains invalid entry sizes and was not opened\.$/, ja: () => 'ZIP内のファイルサイズ情報に不整合があります。ZIPを作り直すか、展開したファイルを読み込んでください。' },
  { id: 'compressionRatio', pattern: /^“(.+)” has an unsafe compression ratio and was not opened\.$/, ja: name => '「'+name+'」は展開サイズが大きすぎるため開けませんでした。展開して必要なファイルを選択してください。' },
  { id: 'fileOrNameLimit', pattern: /^This import exceeds the 2,000-file or filename limit\..*$/, ja: () => 'ファイル数またはファイル名の長さが上限を超えています。必要なファイルのみを選択してください。' },
  { id: 'network', pattern: /^(?:Failed to fetch|Load failed|NetworkError.*|Network request failed)$/, ja: () => '接続できませんでした。ネットワーク接続を確認し、もう一度お試しください。' },
];
const errorMessages: Record<string,string> = {
  'This analysis was changed in another window. Reopen it before saving to preserve the newer changes.':'別のウィンドウで解析が変更されました。新しい変更を保つため、解析を開き直してから保存してください。',
  'Research changed in another window. Export your work before reopening.':'別のウィンドウで研究ノートが変更されました。未保存の内容をJSONに書き出してから開き直してください。',
  'A revision reason is required.':'変更理由を入力してください。',
  'Metadata-only source cannot substantiate a reported experiment':'基本情報のみの出典では、実験結果の報告を根拠として登録できません。抄録や該当部分を確認してください。',
  'Metadata does not establish a reported result':'基本情報のみでは報告された結果を確認できません。抄録や該当部分を確認してください。',
  'Excerpt is not present at its source position':'抜粋が出典の指定位置と一致しません。取得した原文から抜粋し直してください。',
  'Research revision must increase.':'更新する版番号が保存済みの版より新しくありません。最新の研究ノートを開き直してください。',
  'Saved history cannot be replaced. Append a revision.':'保存済みの履歴は置き換えられません。新しい版として訂正してください。',
  'Desktop cloud connection is not configured.':'このMac版のクラウド接続は未設定です。ローカル機能は利用できます。',
  'Open the sign-in link in your email on this Mac.':'このMacでメールのログインリンクを開いてください。',
  'This sign-in link is invalid, expired, or already used. Request a new link.':'ログインリンクが無効か、期限切れ、または使用済みです。新しいリンクを送信してください。',
  'The sign-in email could not be sent. Please retry.':'ログイン用メールを送信できませんでした。時間をおいて再試行してください。',
  'Your session expired. Sign in again.':'ログインの有効期限が切れました。ログインし直してください。',
  'Please sign in again.':'ログインし直してください。',
  'Sign in to use cloud AI.':'クラウドAIを使うにはログインしてください。',
  'Enter a valid email address.':'有効なメールアドレスを入力してください。',
  'Login refresh could not connect. Retry when online.':'ログイン状態を更新できませんでした。ネットワーク接続を確認して再試行してください。',
  'This AF3 result contains .zst-compressed files. Decompress them first, or regenerate the output without --compress_large_output_files.':'Zstandard圧縮（.zst）のファイルが含まれています。展開したファイルを選ぶか、--compress_large_output_filesを使わずに出力し直してください。',
};

export function localizeNotice(value: string, locale: UiLocale): string {
  if (locale === 'en' || !value) return value;
  for (const template of templates) {
    const match = value.match(template.pattern);
    if (match) return template.ja(...match.slice(1));
  }
  if (errorMessages[value]) return errorMessages[value];
  // A Japanese file name inside an English sentence does not make it translated.
  if (/^[ぁ-んァ-ン一-龯「]/.test(value)) return value;
  return '元データの注意事項：'+value;
}
export function localizeError(value: string, locale: UiLocale): string {
  if (locale === 'en') return value;
  if (errorMessages[value]) return errorMessages[value];
  if (/^(?:Unexpected token|Unexpected end of JSON|JSON Parse error|Expected .+ in JSON)/i.test(value)) return 'JSONの形式を読み取れませんでした。正しいファイルか、内容が途中で切れていないか確認してください。';
  const translated = localizeNotice(value, locale);
  if (!translated.startsWith('元データの注意事項：')) return translated;
  // Only explicit cause phrases qualify; e.g. regenerate and JSON token are unrelated.
  if (/\b(?:QuotaExceededError|storage|save failed|saving failed)\b/i.test(value)) return '保存できませんでした。保存を再試行するか、復元用データを書き出してください。';
  if (/\b(?:quota exceeded|insufficient credits?|rate[- ]limit(?:ed)?|request limit|credit limit)\b/i.test(value)) return '利用枠または取得回数の上限に達しました。利用状況を確認し、時間をおいて再試行してください。';
  if (/\b(?:unauthorized|authentication failed|auth expired|sign[ -]in required|access token expired|invalid auth(?:entication)? token)\b/i.test(value)) return 'ログイン状態を確認できませんでした。ログインし直して、もう一度お試しください。';
  return '処理を完了できませんでした。詳細を確認してください。';
}

/** Import paths and arbitrary job names are data, not text to translate. */
export function localizeImportDetail(value: string, locale: UiLocale): string {
  if (locale === 'en') return value;
  const exact: Record<string,string> = {
    'Measuring expanded files before extraction':'展開前にファイルのサイズを確認しています',
    'Matching structures with confidence files':'構造と信頼度ファイルの対応を確認しています',
    'Checking deterministic evidence and cached Finding versions':'計算による根拠と保存済み所見の版を確認しています',
    'The ZIP has been checked. Nothing has been extracted yet.':'ZIPの確認が完了しました。ファイルはまだ展開していません',
    'Keeping the result and conversation history together':'解析結果と会話履歴をまとめて保存しています',
  };
  if (exact[value]) return exact[value];
  let m = value.match(/^(\d+) (selected files|files ready to parse|files)$/);
  if (m) return ({'selected files':'展開対象：','files ready to parse':'読み取り準備完了：',files:'ファイル数：'} as Record<string,string>)[m[2]] + m[1] + '件';
  m = value.match(/^(\d+) predictions? · deterministic local analysis$/);
  return m ? `${m[1]}モデルを端末内で解析しています` : value;
}

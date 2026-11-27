/** UI messages use stable IDs; data, names, and identifiers are never translated here. */
export type UiLocale = 'en' | 'ja';
export const UI_MESSAGES = {
  "ui.models": {
    "en": "Models",
    "ja": "表示モデル"
  },
  "ui.model": {
    "en": "Model",
    "ja": "モデル"
  },
  "ui.predictions": {
    "en": "Predictions",
    "ja": "予測モデル"
  },
  "ui.predictedAlignedError": {
    "en": "Predicted aligned error",
    "ja": "予測アラインメント誤差（PAE）"
  },
  "ui.ref": {
    "en": "Ref:",
    "ja": "基準："
  },
  "ui.reference": {
    "en": "Reference",
    "ja": "基準モデル"
  },
  "ui.reference.44dc4a": {
    "en": "Reference:",
    "ja": "基準モデル："
  },
  "ui.referenceModel": {
    "en": "Reference model",
    "ja": "基準モデル"
  },
  "ui.displayedModels": {
    "en": "Displayed models",
    "ja": "表示モデル"
  },
  "ui.displayedModelsControls": {
    "en": "Displayed models controls",
    "ja": "表示モデルの操作"
  },
  "ui.visibleModels": {
    "en": "Visible models",
    "ja": "表示するモデル"
  },
  "ui.referenceAlwaysShown": {
    "en": "Reference · always shown",
    "ja": "基準モデル・常に表示"
  },
  "ui.referenceOnly": {
    "en": "Reference only",
    "ja": "基準モデルのみ"
  },
  "ui.showAllAvailable": {
    "en": "Show all available",
    "ja": "重ね合わせ可能なモデルをすべて表示"
  },
  "ui.showReferenceOnly": {
    "en": "Show reference only",
    "ja": "基準モデルのみ表示"
  },
  "ui.matchingResiduesUnavailable": {
    "en": "Matching residues unavailable.",
    "ja": "対応する残基を確認できません。"
  },
  "ui.unavailable": {
    "en": "Unavailable",
    "ja": "評価不可"
  },
  "ui.notAvailable": {
    "en": "Not available",
    "ja": "データなし"
  },
  "ui.unknown": {
    "en": "Unknown",
    "ja": "不明"
  },
  "ui.none": {
    "en": "None",
    "ja": "なし"
  },
  "ui.noneSelected": {
    "en": "None selected",
    "ja": "未選択"
  },
  "ui.close": {
    "en": "Close",
    "ja": "閉じる"
  },
  "ui.show": {
    "en": "Show",
    "ja": "表示"
  },
  "ui.hide": {
    "en": "Hide",
    "ja": "非表示"
  },
  "ui.all": {
    "en": "All",
    "ja": "すべて"
  },
  "ui.nA": {
    "en": "N/A",
    "ja": "評価不可"
  },
  "ui.proteinNames": {
    "en": "Protein names",
    "ja": "タンパク質名"
  },
  "ui.namesFromExplicitInputMetadataAreFilledAutomaticallyPreviousExactSequenceMatchesAreSu": {
    "en": "Names from explicit input metadata are filled automatically. Previous exact-sequence matches are suggestions only. Copied to other models only when chain correspondence is unambiguous. Numbers remain those in the input structure.",
    "ja": "入力データに明記された名前を自動入力します。同一配列に付けた過去の名前は候補として表示します。鎖の対応が明確な場合にのみ他のモデルへ反映します。残基番号は入力構造のままです。"
  },
  "ui.proteinName": {
    "en": "Protein name",
    "ja": "タンパク質名"
  },
  "ui.saveProteinNames": {
    "en": "Save protein names",
    "ja": "タンパク質名を保存"
  },
  "ui.proteinNamesSavedForThisAnalysis": {
    "en": "Protein names saved for this analysis.",
    "ja": "この解析のタンパク質名を保存しました。"
  },
  "ui.futureSuggestionsCouldNotBeSavedOnThisDevice": {
    "en": "Future suggestions could not be saved on this device.",
    "ja": "この端末に、今後の名前候補を保存できませんでした。"
  },
  "ui.conflictingInputNamesOrSequencesConfirmThisChainManually": {
    "en": "Conflicting input names or sequences. Confirm this chain manually.",
    "ja": "入力の名前や配列が一致していません。この鎖の名前を確認してください。"
  },
  "ui.inputName": {
    "en": "Input name:",
    "ja": "入力データの名前："
  },
  "ui.savedNameForThisAnalysis": {
    "en": "Saved name for this analysis",
    "ja": "この解析に保存された名前"
  },
  "ui.usePreviousName": {
    "en": "Use previous name:",
    "ja": "過去の名前を使う："
  },
  "ui.exactFullSequenceMatchOnThisDeviceConfirmProteinIdentityBeforeSaving": {
    "en": "Exact full-sequence match on this device. Confirm protein identity before saving.",
    "ja": "この端末の記録と全長配列が一致しています。保存前に、意図したタンパク質の名前か確認してください。"
  },
  "ui.ensembleAnalysis": {
    "en": "Ensemble Analysis",
    "ja": "モデル比較"
  },
  "ui.closeEnsembleAnalysis": {
    "en": "Close Ensemble Analysis",
    "ja": "モデル比較を閉じる"
  },
  "ui.waitingForCurrentConditions": {
    "en": "Waiting for current conditions",
    "ja": "現在の条件で計算中"
  },
  "ui.inputRecordsPredictionProvenance": {
    "en": "Input records & prediction provenance",
    "ja": "入力データと予測の由来"
  },
  "ui.inputRecordsAndPredictionProvenance": {
    "en": "Input records and prediction provenance",
    "ja": "入力データと予測の由来"
  },
  "ui.noIdenticalLoadedOutputContentsDetected": {
    "en": "No identical loaded output contents detected.",
    "ja": "読み込んだ構造と信頼度データに同一の内容は見つかりませんでした。"
  },
  "ui.contactsAndVariabilityIncludeEveryInputRecord": {
    "en": "Contacts and variability include every input record.",
    "ja": "接触と位置のばらつきには、すべての入力レコードを含めています。"
  },
  "ui.structuralEquivalenceAfterRotationTranslationIsNotCountedHereSeedLabelsDoNotIdentifyI": {
    "en": "Structural equivalence after rotation/translation is not counted here. Seed labels do not identify independent runs or experimental evidence; a sample number is not a seed.",
    "ja": "回転・平行移動後の構造の同一性は、この件数に含めていません。シードのラベルは、独立した予測実行や実験的な根拠を示しません。サンプル番号と乱数シードは別の情報です。"
  },
  "ui.seed": {
    "en": "Seed",
    "ja": "乱数シード"
  },
  "ui.sample": {
    "en": "Sample",
    "ja": "サンプル"
  },
  "ui.alignBy": {
    "en": "Align by",
    "ja": "重ね合わせの基準"
  },
  "ui.alignBy.542f4d": {
    "en": "Align by:",
    "ja": "重ね合わせの基準："
  },
  "ui.wholeStructure": {
    "en": "Whole structure",
    "ja": "構造全体"
  },
  "ui.currentSelection": {
    "en": "Current selection",
    "ja": "現在の選択範囲"
  },
  "ui.useCurrentSelectionAgain": {
    "en": "Use current selection again",
    "ja": "現在の選択範囲を基準に設定"
  },
  "ui.interface": {
    "en": "Interface",
    "ja": "界面"
  },
  "ui.selectInterface": {
    "en": "Select interface…",
    "ja": "界面を選択…"
  },
  "ui.inspectAlignedDifferences": {
    "en": "Inspect aligned differences",
    "ja": "重ね合わせ後の違いを確認"
  },
  "ui.nextInspectDifferences": {
    "en": "Next: inspect differences",
    "ja": "モデル間の違いを確認"
  },
  "ui.inspectChain": {
    "en": "Inspect chain",
    "ja": "確認する鎖"
  },
  "ui.differenceInspectionChain": {
    "en": "Difference inspection chain",
    "ja": "違いを確認する鎖"
  },
  "ui.inspectHighestVariabilityRegion": {
    "en": "Inspect highest-variability region",
    "ja": "位置のばらつきが最も大きい領域を確認"
  },
  "ui.noRankedRegionAvailableInspectIndividualResiduesBelow": {
    "en": "No ranked region available. Inspect individual residues below.",
    "ja": "領域の順位を付けられません。下の項目から残基を確認してください。"
  },
  "ui.selected": {
    "en": "Selected:",
    "ja": "選択範囲："
  },
  "ui.inspectContactsInSelectedRegion": {
    "en": "Inspect contacts in selected region",
    "ja": "選択領域の接触を確認"
  },
  "ui.inspectAllInterfaceContacts": {
    "en": "Inspect all interface contacts",
    "ja": "界面全体の接触候補を確認"
  },
  "ui.showAllStructures": {
    "en": "Show all structures",
    "ja": "すべての構造を表示"
  },
  "ui.hideAllComparisons": {
    "en": "Hide all comparisons",
    "ja": "比較モデルをすべて非表示"
  },
  "ui.summary": {
    "en": "Summary",
    "ja": "概要"
  },
  "ui.medianAnchorRMSD": {
    "en": "Median anchor RMSD",
    "ja": "重ね合わせに使った領域のRMSD中央値"
  },
  "ui.medianGlobalRMSD": {
    "en": "Median global RMSD",
    "ja": "全体RMSDの中央値"
  },
  "ui.medianInterfaceRMSD": {
    "en": "Median interface RMSD",
    "ja": "界面RMSDの中央値"
  },
  "ui.medianContactOverlap": {
    "en": "Median contact overlap",
    "ja": "接触一致率の中央値"
  },
  "ui.differenceWithinTheResiduesUsedForTheFit": {
    "en": "Difference within the residues used for the fit",
    "ja": "重ね合わせに使った残基の範囲内での違い"
  },
  "ui.overallStructuralDifferenceAfterTheChosenAlignment": {
    "en": "Overall structural difference after the chosen alignment",
    "ja": "選択した基準で重ね合わせた後の構造全体の違い"
  },
  "ui.differenceAtTheSelectedChainInterfaceNoAdditionalFit": {
    "en": "Difference at the selected chain interface; no additional fit",
    "ja": "選択した界面の違い・追加の重ね合わせなし"
  },
  "ui.mediansCompareEachAssessablePredictionWithTheReferenceFitAndEvaluationUseMatchingRepr": {
    "en": "Medians compare each assessable prediction with the reference. Fit and evaluation use matching representative atoms (protein Cα; nucleic acid P/C4′).",
    "ja": "評価可能な各モデルを基準モデルと比較した値の中央値です。重ね合わせと評価には、対応する代表原子（タンパク質のCα、核酸のPまたはC4′）を使用します。"
  },
  "ui.interpretAlongsideTheReferenceModelSIpTMPAEAndPLDDTAgreementAloneDoesNotEstablishBind": {
    "en": "Interpret alongside the reference model’s ipTM, PAE and pLDDT. Agreement alone does not establish binding.",
    "ja": "基準モデルのipTM・PAE・pLDDTも併せて確認してください。一致だけでは結合を確定できません。"
  },
  "ui.rmsdMatrix": {
    "en": "RMSD matrix",
    "ja": "モデル間RMSD"
  },
  "ui.predictionVariability": {
    "en": "Prediction variability",
    "ja": "モデル間の位置のばらつき"
  },
  "ui.predictionVariability.3dc3db": {
    "en": "Prediction variability (Å)",
    "ja": "モデル間の位置のばらつき（Å）"
  },
  "ui.colorStructureByPredictionVariability": {
    "en": "Color structure by Prediction variability",
    "ja": "モデル間の位置のばらつきで色分け"
  },
  "ui.interfaceContacts": {
    "en": "Interface contacts",
    "ja": "界面の接触"
  },
  "ui.showAllContacts": {
    "en": "Show all contacts",
    "ja": "すべての接触を表示"
  },
  "ui.atLeastTwoPolymerChainsAreRequired": {
    "en": "At least two polymer chains are required.",
    "ja": "ポリマー鎖が2本以上必要です。"
  },
  "ui.predictionVariabilityDescribesDisagreementAmongTheLoadedSamplesNotMolecularDynamicsId": {
    "en": "Prediction variability describes disagreement among the loaded samples, not molecular dynamics. Identical coordinates may be repeated inputs. Contact persistence is a descriptive count, not independent experimental evidence.",
    "ja": "位置のばらつきは、読み込んだモデル間の違いを表します。分子運動の測定値ではありません。同じ座標のモデルは重複した入力の場合があります。接触が見られるモデル数も、独立した実験的根拠の数ではありません。"
  },
  "ui.metric": {
    "en": "Metric",
    "ja": "指標"
  },
  "ui.globalRMSD": {
    "en": "Global RMSD",
    "ja": "全体RMSD"
  },
  "ui.anchorRMSD": {
    "en": "Anchor RMSD",
    "ja": "重ね合わせに使った領域のRMSD"
  },
  "ui.interfaceRMSD": {
    "en": "Interface RMSD",
    "ja": "界面RMSD"
  },
  "ui.eachPairIsFittedUsingTheChosenAnchorSelectACellToViewThatPair": {
    "en": "Each pair is fitted using the chosen anchor. Select a cell to view that pair.",
    "ja": "各モデル対を、選択した基準で重ね合わせています。セルを選ぶと、そのモデル対を表示します。"
  },
  "ui.pairwiseRMSDTable": {
    "en": "Pairwise RMSD table",
    "ja": "モデル間RMSDの表"
  },
  "ui.samePrediction": {
    "en": "Same prediction",
    "ja": "同じモデル"
  },
  "ui.interfaceRMSDEvaluatesTheUnionOfContactingResiduesInThePairWithoutASecondFitNAMeansUn": {
    "en": "Interface RMSD evaluates the union of contacting residues in the pair, without a second fit. N/A means unavailable, not zero.",
    "ja": "界面RMSDは、両モデルのいずれかで接触している残基を、追加で重ね合わせずに評価した値です。評価不可は0を意味しません。"
  },
  "ui.chain": {
    "en": "Chain",
    "ja": "鎖"
  },
  "ui.residue": {
    "en": "Residue",
    "ja": "残基"
  },
  "ui.atom": {
    "en": "Atom",
    "ja": "原子"
  },
  "ui.chains": {
    "en": "Chains",
    "ja": "鎖"
  },
  "ui.ligands": {
    "en": "Ligands",
    "ja": "リガンド"
  },
  "ui.ligandInstance": {
    "en": "Ligand instance",
    "ja": "リガンド分子"
  },
  "ui.molecules": {
    "en": "Molecules",
    "ja": "分子"
  },
  "ui.residues": {
    "en": "Residues",
    "ja": "残基"
  },
  "ui.contacts": {
    "en": "Contacts",
    "ja": "接触"
  },
  "ui.residueNumber": {
    "en": "Residue number",
    "ja": "残基番号"
  },
  "ui.inspectResidue": {
    "en": "Inspect residue",
    "ja": "残基を確認"
  },
  "ui.selectResidue": {
    "en": "Select residue…",
    "ja": "残基を選択…"
  },
  "ui.variabilityChain": {
    "en": "Variability chain",
    "ja": "ばらつきを確認する鎖"
  },
  "ui.inspectVariabilityResidue": {
    "en": "Inspect variability residue",
    "ja": "ばらつきを確認する残基"
  },
  "ui.residueLevelDisagreementAcrossAlignedPredictionsThisIsNotAMeasureOfMolecularDynamics": {
    "en": "Residue-level disagreement across aligned predictions. This is not a measure of molecular dynamics.",
    "ja": "重ね合わせたモデル間の残基ごとの位置の違いです。分子運動の測定値ではありません。"
  },
  "ui.variabilityUnavailableAtLeastTwoAlignedCoordinatesPerResidueAreRequired": {
    "en": "Variability unavailable: at least two aligned coordinates per residue are required.",
    "ja": "ばらつきを計算できません。各残基に、重ね合わせ済みの座標が2つ以上必要です。"
  },
  "ui.rmsDistanceToTheMeanPositionIncludingTheReferenceNMayDifferPerResidue": {
    "en": "RMS distance to the mean position, including the reference; n may differ per residue.",
    "ja": "基準モデルを含む平均位置からの距離の二乗平均平方根です。モデル数nは残基によって異なります。"
  },
  "ui.findResidue": {
    "en": "Find residue",
    "ja": "残基を検索"
  },
  "ui.findContactResidue": {
    "en": "Find contact residue",
    "ja": "接触する残基を検索"
  },
  "ui.observed": {
    "en": "Observed",
    "ja": "接触が見られるモデル数"
  },
  "ui.observedInNNAssessablePredictionsNExcludesMissingResiduesOrUnavailableCorrespondenceT": {
    "en": "Observed in n/N assessable predictions. N excludes missing residues or unavailable correspondence. This is not experimental validation or physical stability.",
    "ja": "評価可能なNモデル中nモデルで接触が見られます。残基や対応付けの情報がないモデルは分母から除きます。実験的な検証や物理的な安定性を表す値ではありません。"
  },
  "ui.howToReadThisContactCount": {
    "en": "How to read this contact count",
    "ja": "接触が見られるモデル数の読み方"
  },
  "ui.referenceResidueIdentities": {
    "en": "Reference residue identities:",
    "ja": "基準モデルでの残基の対応："
  },
  "ui.presentMeansAtLeastOnePolymerHeavyAtomPairMeetsThe5ContactCriterionAbsentMeansTheMapp": {
    "en": "Present means at least one polymer heavy-atom pair meets the ≤5 Å contact criterion. Absent means the mapped residues were assessed but did not meet it. Missing residues or correspondence are not counted as absent.",
    "ja": "接触ありは、少なくとも1組のポリマー重原子間距離が5 Å以下であることを示します。接触なしは、対応する残基を評価した上で基準を満たさなかった状態です。残基や対応付けがないモデルは、接触なしに含めません。"
  },
  "ui.thisIsRecurrenceAcrossLoadedPredictionsNotBindingProbabilityBondStrengthOrPhysicalSta": {
    "en": "This is recurrence across loaded predictions, not binding probability, bond strength or physical stability. Repeated coordinates do not provide independent support.",
    "ja": "読み込んだモデル間での接触の一致を表します。結合確率、結合の強さ、物理的安定性ではありません。同じ座標の繰り返しは独立した支持になりません。"
  },
  "ui.nextUseShowContactPresentAbsentBelowToInspectPlacementThenReviewPAEAndPLDDTOnTheRefer": {
    "en": "Next: use Show contact present / absent below to inspect placement, then review PAE and pLDDT on the reference model.",
    "ja": "下のボタンで接触があるモデルとないモデルの配置を確認し、基準モデルのPAE・pLDDTを併せて確認してください。"
  },
  "ui.noMappedContactsInThisRegionOrFilterThisDoesNotEstablishAbsenceOfBindingTryAllContact": {
    "en": "No mapped contacts in this region or filter. This does not establish absence of binding. Try all contacts.",
    "ja": "この領域または検索条件に該当する、対応付け済みの接触はありません。結合がないという意味ではありません。すべての接触を確認してください。"
  },
  "ui.contactsDifferingAcrossAssessablePredictionsAppearFirstSelectACountToInspectModels": {
    "en": "Contacts differing across assessable predictions appear first. Select a count to inspect models.",
    "ja": "評価可能なモデル間で異なる接触を先に表示します。件数を選ぶと該当するモデルを確認できます。"
  },
  "ui.contactModelGroups": {
    "en": "Contact model groups",
    "ja": "接触状態ごとのモデル"
  },
  "ui.perModelDistanceConfidence": {
    "en": "Per-model distance & confidence",
    "ja": "各モデルの距離と信頼度"
  },
  "ui.definitionsMissingData": {
    "en": "Definitions & missing data",
    "ja": "計算条件と不足データ"
  },
  "ui.allLoadedModelsIncludingHiddenModelsMinimumPolymerHeavyAtomDistanceContact5NearCutoff": {
    "en": "All loaded models, including hidden models. Minimum polymer heavy-atom distance; contact ≤5 Å. Near cutoff: 4.5–5.5 Å, a display aid only.",
    "ja": "非表示のモデルを含む、読み込んだすべてのモデルを対象とします。距離はポリマー重原子間の最短距離、接触は5 Å以下です。4.5–5.5 Åを境界付近と表示しますが、これは確認を助ける目安です。"
  },
  "ui.endpoints12": {
    "en": "Endpoints 1 / 2:",
    "ja": "対象1／2："
  },
  "ui.selectedPairAcrossModels": {
    "en": "Selected pair across models",
    "ja": "選択した残基対のモデル間比較"
  },
  "ui.modelMappedPair": {
    "en": "Model / mapped pair",
    "ja": "モデル／対応する残基対"
  },
  "ui.stateDistance": {
    "en": "State / distance (Å)",
    "ja": "接触状態／距離（Å）"
  },
  "ui.2On11On2": {
    "en": "2 on 1 / 1 on 2",
    "ja": "1を基準にした2／2を基準にした1"
  },
  "ui.mappingUnavailable": {
    "en": "Mapping unavailable",
    "ja": "対応付けの情報なし"
  },
  "ui.nearCutoff": {
    "en": "Near cutoff",
    "ja": "接触判定の境界付近"
  },
  "ui.detailsNotCapturedInThisSession": {
    "en": "Details not captured in this session.",
    "ja": "この保存データには詳細が記録されていません。"
  },
  "ui.contactPairs": {
    "en": "Contact pairs ·",
    "ja": "接触する残基対・"
  },
  "ui.inspectContactingResidues": {
    "en": "Inspect contacting residues",
    "ja": "接触する残基を確認"
  },
  "ui.closeContactInspection": {
    "en": "Close contact inspection",
    "ja": "接触の確認を閉じる"
  },
  "ui.referenceModelOnlyHeavyAtoms5GeometricContactDoesNotProveBinding": {
    "en": "Reference model only · heavy atoms ≤5 Å. Geometric contact does not prove binding.",
    "ja": "基準モデルのみ・重原子間距離5 Å以下。座標上の近接は、結合の証明ではありません。"
  },
  "ui.contactPair": {
    "en": "Contact pair",
    "ja": "接触する残基対"
  },
  "ui.chooseAResiduePair": {
    "en": "Choose a residue pair",
    "ja": "残基対を選択"
  },
  "ui.selectedPair": {
    "en": "Selected pair",
    "ja": "選択した残基対"
  },
  "ui.selectedPairDisplay": {
    "en": "Selected pair display",
    "ja": "選択した残基対の表示"
  },
  "ui.previous": {
    "en": "Previous",
    "ja": "前の残基対"
  },
  "ui.next": {
    "en": "Next",
    "ja": "次の残基対"
  },
  "ui.viewPairInPAE": {
    "en": "View pair in PAE",
    "ja": "この残基対をPAEで確認"
  },
  "ui.spaceFillingVDWRadiiElementColorsCGrayNBlueORedSYellow": {
    "en": "Space-filling · VDW radii. Element colors: C gray, N blue, O red, S yellow.",
    "ja": "ファンデルワールス半径による空間充填表示。元素の色：炭素は灰、窒素は青、酸素は赤、硫黄は黄です。"
  },
  "ui.vdwSurfaceOfTheSelectedResiduesOnly": {
    "en": "VDW surface of the selected residues only.",
    "ja": "選択した残基のみのファンデルワールス表面です。"
  },
  "ui.noSafelyMappedResiduePairsWithin5": {
    "en": "No safely mapped residue pairs within 5 Å.",
    "ja": "5 Å以内で接触する、対応付けを確認できた残基対はありません。"
  },
  "ui.contactDataUnavailableForThisPair": {
    "en": "Contact data unavailable for this pair.",
    "ja": "この鎖ペアの接触データを評価できません。"
  },
  "ui.ranking": {
    "en": "Ranking",
    "ja": "ランキングスコア"
  },
  "ui.globalIpTM": {
    "en": "Global ipTM",
    "ja": "全体ipTM"
  },
  "ui.globalPTM": {
    "en": "Global pTM",
    "ja": "全体pTM"
  },
  "ui.clashes": {
    "en": "Clashes —",
    "ja": "衝突判定：データなし"
  },
  "ui.clashesDetected": {
    "en": "Clashes detected",
    "ja": "重大な立体衝突の報告あり"
  },
  "ui.noClashes": {
    "en": "No significant clashes reported",
    "ja": "重大な立体衝突の報告なし"
  },
  "ui.representations": {
    "en": "Representations",
    "ja": "表示形式"
  },
  "ui.cartoon": {
    "en": "Cartoon",
    "ja": "リボン"
  },
  "ui.stick": {
    "en": "Stick",
    "ja": "スティック"
  },
  "ui.sphere": {
    "en": "Sphere",
    "ja": "球"
  },
  "ui.surface": {
    "en": "Surface",
    "ja": "分子表面"
  },
  "ui.color": {
    "en": "Color",
    "ja": "色分け"
  },
  "ui.custom": {
    "en": "Custom",
    "ja": "指定色"
  },
  "ui.confidence": {
    "en": "Confidence",
    "ja": "pLDDT"
  },
  "ui.element": {
    "en": "Element",
    "ja": "元素ごと"
  },
  "ui.customColor": {
    "en": "Custom color",
    "ja": "指定色"
  },
  "ui.customLayerColor": {
    "en": "Custom layer color",
    "ja": "レイヤーの指定色"
  },
  "ui.layerColorMode": {
    "en": "Layer color mode",
    "ja": "レイヤーの色分け"
  },
  "ui.layerOpacity": {
    "en": "Layer opacity",
    "ja": "レイヤーの不透明度"
  },
  "ui.missingSelection": {
    "en": "Missing selection",
    "ja": "選択範囲の情報なし"
  },
  "ui.contactCutoff": {
    "en": "Contact cutoff",
    "ja": "接触と判定する距離"
  },
  "ui.atoms": {
    "en": "Atoms",
    "ja": "原子"
  },
  "ui.heavyAtoms": {
    "en": "Heavy atoms",
    "ja": "重原子（水素を除く）"
  },
  "ui.allAtoms": {
    "en": "All atoms",
    "ja": "すべての原子"
  },
  "ui.altLocations": {
    "en": "Alt locations",
    "ja": "代替位置"
  },
  "ui.primaryOnly": {
    "en": "Primary only",
    "ja": "主な位置のみ"
  },
  "ui.includeLigands": {
    "en": "Include ligands",
    "ja": "リガンドを含める"
  },
  "ui.includeWater": {
    "en": "Include water",
    "ja": "水を含める"
  },
  "ui.atomDistance": {
    "en": "Atom distance",
    "ja": "原子間距離"
  },
  "ui.minimumDistance": {
    "en": "Minimum distance",
    "ja": "最短距離"
  },
  "ui.atomsEvaluated": {
    "en": "Atoms evaluated",
    "ja": "評価した原子数"
  },
  "ui.residueContacts": {
    "en": "Residue contacts",
    "ja": "接触する残基対数"
  },
  "ui.closestResidueContacts": {
    "en": "Closest residue contacts",
    "ja": "距離が短い残基対"
  },
  "ui.noEligibleAtomPairExistsUnderThisCalculationDefinition": {
    "en": "No eligible atom pair exists under this calculation definition.",
    "ja": "現在の計算条件を満たす原子対がありません。"
  },
  "ui.setBothEndpointsToCalculateADistanceAndContactResidues": {
    "en": "Set both endpoints to calculate a distance and contact residues.",
    "ja": "測定対象AとBを設定すると、距離と接触する残基を計算できます。"
  },
  "ui.structure": {
    "en": "Structure",
    "ja": "構造"
  },
  "ui.measure": {
    "en": "Measure",
    "ja": "測定"
  },
  "ui.structureSelection": {
    "en": "Structure selection",
    "ja": "構造上の選択範囲"
  },
  "ui.structureNavigator": {
    "en": "Structure navigator",
    "ja": "構造の選択"
  },
  "ui.residueAndAtomSelection": {
    "en": "Residue and atom selection",
    "ja": "残基と原子の選択"
  },
  "ui.residueAtom": {
    "en": "Residue / atom",
    "ja": "残基／原子"
  },
  "ui.residueChain": {
    "en": "Residue chain",
    "ja": "残基を選ぶ鎖"
  },
  "ui.fromResidue": {
    "en": "From residue",
    "ja": "開始残基"
  },
  "ui.toResidue": {
    "en": "To residue",
    "ja": "終了残基"
  },
  "ui.from": {
    "en": "From",
    "ja": "開始"
  },
  "ui.to": {
    "en": "To",
    "ja": "終了"
  },
  "ui.chainPair": {
    "en": "Chain pair",
    "ja": "鎖ペア"
  },
  "ui.chainPairSelection": {
    "en": "Chain pair selection",
    "ja": "鎖ペアの選択"
  },
  "ui.domainMap": {
    "en": "Domain map",
    "ja": "構造領域"
  },
  "ui.selectToIsolate": {
    "en": "Select to isolate",
    "ja": "選択してこの領域のみ表示"
  },
  "ui.showAll": {
    "en": "Show all",
    "ja": "すべて表示"
  },
  "ui.paeRegionsDescribeStructuralCoherenceNotBiologicalFunction": {
    "en": "PAE regions describe structural coherence, not biological function.",
    "ja": "PAEに基づく領域は構造上のまとまりを表します。生物学的な機能の注釈ではありません。"
  },
  "ui.namedBoundariesComeFromTheLoadedAnnotation": {
    "en": "Named boundaries come from the loaded annotation.",
    "ja": "名前付きの領域の境界は、読み込んだ注釈に基づきます。"
  },
  "ui.superposedStructures": {
    "en": "Superposed structures",
    "ja": "構造の重ね合わせ"
  },
  "ui.alignedModels": {
    "en": "Aligned models",
    "ja": "重ね合わせ済みモデル数"
  },
  "ui.contactOverlap": {
    "en": "Contact overlap",
    "ja": "接触一致率"
  },
  "ui.viewerOverlay": {
    "en": "Viewer overlay",
    "ja": "重ねて表示するモデル"
  },
  "ui.openEnsembleAnalysis": {
    "en": "Open Ensemble Analysis",
    "ja": "モデル比較を開く"
  },
  "ui.representativeAtomAlignment": {
    "en": "Representative-atom alignment",
    "ja": "代表原子による重ね合わせ"
  },
  "ui.unalignedCoordinateOverlay": {
    "en": "Unaligned coordinate overlay",
    "ja": "未重ね合わせの座標の重ね表示"
  },
  "ui.alignedRMSD": {
    "en": "Aligned RMSD",
    "ja": "重ね合わせ後のRMSD"
  },
  "ui.matchedAtoms": {
    "en": "Matched atoms",
    "ja": "対応する原子数"
  },
  "ui.chainMapping": {
    "en": "Chain mapping",
    "ja": "鎖の対応"
  },
  "ui.selectedMedianPAE": {
    "en": "Selected median PAE",
    "ja": "選択範囲のPAE中央値"
  },
  "ui.clearOverlay": {
    "en": "Clear overlay",
    "ja": "重ね表示を解除"
  },
  "ui.chainPairIpTM": {
    "en": "Chain-pair ipTM",
    "ja": "鎖ペアのipTM"
  },
  "ui.reciprocalMedianPAE": {
    "en": "Reciprocal median PAE",
    "ja": "双方向PAEの中央値"
  },
  "ui.relativePlacementConfidenceForThisChainPairOnA01ScaleHigherIndicatesMoreConfidenceThi": {
    "en": "Relative placement confidence for this chain pair, on a 0–1 scale; higher indicates more confidence. This is not the global ipTM or a score for the selected residues.",
    "ja": "この鎖ペアの相対配置に関する予測信頼度です。0–1で表され、大きいほど信頼度が高いことを示します。全体ipTMや、選択した残基だけのスコアとは異なります。"
  },
  "ui.noChainPairIpTMIsAvailableInTheLoadedSummaryMissingDoesNotMeanZeroGlobalIpTMIsNotSubs": {
    "en": "No chain-pair ipTM is available in the loaded summary. Missing does not mean zero; global ipTM is not substituted.",
    "ja": "読み込んだサマリーに、この鎖ペアのipTMはありません。未取得は0を意味しません。全体ipTMによる代用も行いません。"
  },
  "ui.nextInspectThePairSPAEPatternAndTheLocalPLDDTBeforeInterpretingItsPlacement": {
    "en": "Next: inspect the pair’s PAE pattern and the local pLDDT before interpreting its placement.",
    "ja": "配置を解釈する前に、この鎖ペアのPAEの分布と局所pLDDTを確認してください。"
  },
  "ui.predictedRelativePositionErrorInLowerIndicatesMoreConfidentPlacementPAEIsNotTheDistan": {
    "en": "Predicted relative-position error in Å; lower indicates more confident placement. PAE is not the distance between residues.",
    "ja": "相対位置の予測誤差をÅで表した値です。小さいほど配置の予測信頼度が高いことを示します。残基間の距離ではありません。"
  },
  "ui.thisMedianPoolsSampledPAECellsInBothDirectionsForTheStatedScopeLargeRangesUseAtMost64": {
    "en": "This median pools sampled PAE cells in both directions for the stated scope. Large ranges use at most 64 positions per axis; a median can hide uncertain subregions.",
    "ja": "対象範囲から両方向に抽出したPAE値をまとめた中央値です。大きな範囲では各軸から最大64位置を抽出します。中央値だけでは、範囲内の不確かな部分が分からない場合があります。"
  },
  "ui.noFinitePAESummaryIsAvailableForThisScopeMissingDoesNotMeanZeroOpenTheMatchingConfide": {
    "en": "No finite PAE summary is available for this scope. Missing does not mean zero; open the matching confidence JSON or select a mapped range.",
    "ja": "この範囲を評価できるPAE値がありません。未取得は0を意味しません。対応する信頼度JSONを開くか、対応付けられた範囲を選択してください。"
  },
  "ui.forwardAndReverseAreDirectionalMeansNotMediansThe5PercentageCountsSampledPAEValuesNot": {
    "en": "Forward and reverse are directional means, not medians. The ≤5 Å percentage counts sampled PAE values, not geometric contacts. Next: compare both directions and inspect the same residues in 3D.",
    "ja": "順方向・逆方向の値は、それぞれの平均値です。中央値ではありません。5 Å以下の割合は抽出したPAE値の割合で、座標上の接触の割合ではありません。両方向を比較し、同じ残基を3Dでも確認してください。"
  },
  "ui.confidenceAloneDoesNotEstablishExperimentalBindingOrFunction": {
    "en": "Confidence alone does not establish experimental binding or function.",
    "ja": "予測信頼度だけでは、実験的な結合や機能を確定できません。"
  },
  "ui.alphafold3MetricDefinitions": {
    "en": "AlphaFold 3 metric definitions",
    "ja": "AlphaFold 3の指標の定義"
  },
  "ui.alphafold3OutputDefinitions": {
    "en": "AlphaFold 3 output definitions",
    "ja": "AlphaFold 3の出力データの定義"
  },
  "ui.forward": {
    "en": "Forward",
    "ja": "順方向の平均"
  },
  "ui.scored": {
    "en": "Scored",
    "ja": "評価対象"
  },
  "ui.scoredChain": {
    "en": "Scored chain",
    "ja": "位置を評価する鎖"
  },
  "ui.alignedChain": {
    "en": "Aligned chain",
    "ja": "重ね合わせの基準となる鎖"
  },
  "ui.scoredResidue": {
    "en": "Scored residue",
    "ja": "位置を評価する残基"
  },
  "ui.alignmentReference": {
    "en": "Alignment reference",
    "ja": "重ね合わせの基準となる残基"
  },
  "ui.alignmentReference.d467a2": {
    "en": "alignment reference",
    "ja": "重ね合わせの基準"
  },
  "ui.scored.59f216": {
    "en": "scored",
    "ja": "評価対象"
  },
  "ui.aligned": {
    "en": "aligned",
    "ja": "重ね合わせの基準"
  },
  "ui.openPAE": {
    "en": "Open PAE",
    "ja": "PAEを開く"
  },
  "ui.lowerConfidence": {
    "en": "Lower confidence",
    "ja": "予測信頼度が低い"
  },
  "ui.higher": {
    "en": "Higher",
    "ja": "高い"
  },
  "ui.reciprocalPAE": {
    "en": "Reciprocal PAE",
    "ja": "双方向PAE"
  },
  "ui.crossModelContacts": {
    "en": "Cross-model contacts",
    "ja": "モデル間の接触の一致"
  },
  "ui.noRegionsAreAvailableForThisMetric": {
    "en": "No regions are available for this metric.",
    "ja": "この指標で確認できる領域はありません。"
  },
  "ui.uncertainty": {
    "en": "Uncertainty",
    "ja": "不確かな点"
  },
  "ui.measured": {
    "en": "Measured",
    "ja": "計算済み"
  },
  "ui.blocked": {
    "en": "Blocked",
    "ja": "評価不可"
  },
  "ui.caution": {
    "en": "Caution",
    "ja": "注意点"
  },
  "ui.noMeasuredEvidenceIsAvailableForThisCategory": {
    "en": "No measured evidence is available for this category.",
    "ja": "この項目の評価に使える計算値はありません。"
  },
  "ui.whereShouldWeBegin": {
    "en": "Where should we begin?",
    "ja": "何を確認しますか？"
  },
  "ui.clearQuestion": {
    "en": "Clear question",
    "ja": "質問を消去"
  },
  "ui.investigate": {
    "en": "Investigate",
    "ja": "解析する"
  },
  "ui.investigating": {
    "en": "Investigating",
    "ja": "解析中"
  },
  "ui.analysisInProgress": {
    "en": "Analysis in progress",
    "ja": "解析中"
  },
  "ui.investigationInProgress": {
    "en": "Investigation in progress",
    "ja": "解析中"
  },
  "ui.activeSpecialistAgent": {
    "en": "Active specialist agent",
    "ja": "使用中の解析担当"
  },
  "ui.specialistBot": {
    "en": "Specialist Bot",
    "ja": "専門解析"
  },
  "ui.interfaceInvestigator": {
    "en": "Interface Investigator",
    "ja": "界面の解析"
  },
  "ui.interfaceInvestigatorPath": {
    "en": "Interface Investigator path",
    "ja": "界面の解析手順"
  },
  "ui.checksIpTMReciprocalPAEResidueContactsAndCrossPredictionConsistency": {
    "en": "Checks ipTM, reciprocal PAE, residue contacts, and cross-prediction consistency.",
    "ja": "ipTM、双方向PAE、残基間接触、モデル間の一致を調べます。"
  },
  "ui.ready": {
    "en": "Ready",
    "ja": "準備完了"
  },
  "ui.researchPath": {
    "en": "Research path",
    "ja": "回答までの解析手順"
  },
  "ui.liveAgentInvestigation": {
    "en": "Live agent investigation",
    "ja": "AIによる解析"
  },
  "ui.deterministicFallback": {
    "en": "Deterministic fallback",
    "ja": "ローカル解析による回答"
  },
  "ui.chooseYourGoal": {
    "en": "Choose your goal",
    "ja": "解析の目的"
  },
  "ui.chooseAnAnalysisGoal": {
    "en": "Choose an analysis goal",
    "ja": "解析の目的を選択"
  },
  "ui.analysisGoals": {
    "en": "Analysis goals",
    "ja": "解析の目的"
  },
  "ui.noProteinChainPairIsAvailable": {
    "en": "No protein chain pair is available",
    "ja": "表示対象のタンパク質鎖ペアがありません"
  },
  "ui.openMoreThanOnePredictionToCompare": {
    "en": "Open more than one prediction to compare",
    "ja": "比較するにはモデルを2件以上開いてください"
  },
  "ui.noLocalPLDDTOrPAEDerivedUncertaintyRegionIsAvailable": {
    "en": "No local pLDDT or PAE-derived uncertainty region is available",
    "ja": "選択中の指標で、優先して確認する領域が見つかりません"
  },
  "ui.interpretingYourGoal": {
    "en": "Interpreting your goal",
    "ja": "目的を確認中"
  },
  "ui.selectingTheMinimumDeterministicToolsNeededForThisDecision": {
    "en": "Selecting the minimum deterministic tools needed for this decision.",
    "ja": "質問への回答に必要な計算を選んでいます。"
  },
  "ui.choosingTheNextEvidenceCheck": {
    "en": "Choosing the next evidence check",
    "ja": "次に確認する根拠を選択中"
  },
  "ui.theNextActionDependsOnTheObservationsAbove": {
    "en": "The next action depends on the observations above.",
    "ja": "ここまでの計算結果に基づいて、次の確認項目を選びます。"
  },
  "ui.theVisibleConclusionIsAMeasuredLocalBaselineUntilTheInvestigationCompletes": {
    "en": "The visible conclusion is a measured local baseline until the investigation completes.",
    "ja": "解析が完了するまでは、読み込んだ指標に基づくローカル解析の概要を表示しています。"
  },
  "ui.thisConclusionWasComputedOnlyFromLoadedDeterministicEvidence": {
    "en": "This conclusion was computed only from loaded deterministic evidence.",
    "ja": "この回答は、読み込んだデータの計算結果に基づきます。"
  },
  "ui.overlay": {
    "en": "Overlay",
    "ja": "構造に重ねて表示"
  },
  "ui.surfaceOnly": {
    "en": "Surface only",
    "ja": "分子表面のみ"
  },
  "ui.surfaceDisplayMode": {
    "en": "Surface display mode",
    "ja": "分子表面の表示方法"
  },
  "ui.comparisonResidueDisplayOnly": {
    "en": "Comparison residue · display only",
    "ja": "比較モデルの残基（表示のみ）"
  },
  "ui.pinnedComparisonResidue": {
    "en": "Pinned comparison residue",
    "ja": "表示を固定した比較モデルの残基"
  },
  "ui.clearResidueLabel": {
    "en": "Clear residue label",
    "ja": "残基ラベルを解除"
  },
  "ui.inputStructureNumbering": {
    "en": "Input structure numbering ·",
    "ja": "入力構造の残基番号・"
  },
  "ui.inputStructureNumberingClickToKeepResidueInformation": {
    "en": "Input structure numbering · click to keep residue information",
    "ja": "入力構造の残基番号・クリックで残基情報を固定"
  },
  "ui.inputStructureNumberingPAEAndMeasurementsAreNotSelectedReferenceRemains": {
    "en": "Input structure numbering. PAE and measurements are not selected. Reference remains",
    "ja": "入力構造の残基番号です。PAEと測定の対象は変更していません。基準モデル："
  },
  "ui.veryHigh": {
    "en": "Very high",
    "ja": "非常に高い"
  },
  "ui.confident": {
    "en": "Confident",
    "ja": "高い"
  },
  "ui.low": {
    "en": "Low",
    "ja": "低い"
  },
  "ui.veryLow": {
    "en": "Very low",
    "ja": "非常に低い"
  },
  "ui.plddtConfidence": {
    "en": "pLDDT confidence",
    "ja": "pLDDTの予測信頼度"
  },
  "ui.plddtConfidenceColorLegendConfidenceIsNotExperimentalValidation": {
    "en": "pLDDT confidence color legend. Confidence is not experimental validation.",
    "ja": "pLDDTの予測信頼度の色分け。予測信頼度は実験による検証とは異なります。"
  },
  "ui.predictionVariabilityColorLegend": {
    "en": "Prediction variability color legend",
    "ja": "モデル間の位置のばらつきの色分け"
  },
  "ui.variationAcrossAlignedAF3PredictionsThisIsNotAMeasureOfMolecularDynamics": {
    "en": "Variation across aligned AF3 predictions. This is not a measure of molecular dynamics.",
    "ja": "重ね合わせたAF3モデル間の位置の違いです。分子運動の測定値ではありません。"
  },
  "ui.unavailableFewerThanTwoAlignedPredictions": {
    "en": "Unavailable: fewer than two aligned predictions",
    "ja": "計算不可：重ね合わせ済みモデルが2件未満"
  },
  "ui.referenceColoredGrayUnavailableAmberSelection": {
    "en": "Reference colored · gray = unavailable · amber = selection",
    "ja": "基準モデルを色分け・灰色は評価不可・黄橙色は選択範囲"
  },
  "ui.atomToMeasure": {
    "en": "Atom to measure",
    "ja": "測定する原子"
  },
  "ui.notAssessable": {
    "en": "Not assessable",
    "ja": "評価不可"
  },
  "ui.backToHome": {
    "en": "Back to home",
    "ja": "ホームに戻る"
  },
  "ui.zipFolderCIFOrJSON": {
    "en": "ZIP, folder, CIF, or JSON",
    "ja": "ZIP、フォルダ、CIF、JSON"
  },
  "ui.research": {
    "en": "Research",
    "ja": "研究ノート"
  },
  "ui.currentModel": {
    "en": "Current model",
    "ja": "現在のモデル"
  },
  "ui.comparisonModel": {
    "en": "Comparison model",
    "ja": "比較モデル"
  },
  "ui.opacity": {
    "en": "Opacity ·",
    "ja": "不透明度・"
  },
  "ui.ensembleContext": {
    "en": "Ensemble context:",
    "ja": "モデル比較の条件："
  },
  "ui.contactPairInspection": {
    "en": "Contact pair inspection",
    "ja": "残基対の接触の確認"
  },
  "ui.3dClickSelects": {
    "en": "3D click selects",
    "ja": "3Dのクリックで選択する対象"
  },
  "ui.residueLevelUncertainty": {
    "en": "Residue-level uncertainty",
    "ja": "領域ごとの不確かさ"
  },
  "model.alignmentNote": {
    "en": "Align by: {alignment}. PAE and selections use the reference.",
    "ja": "重ね合わせの基準：{alignment}。PAEと選択操作の対象は基準モデルです。"
  },
  "model.alignedCount": {
    "en": "{n}/{total} predictions aligned",
    "ja": "{total}モデル中{n}モデルを重ね合わせ"
  },
  "model.provenance": {
    "en": "{n} input records · {seeds} known seed labels · {unknown} records with unknown seed · {samples} records with sample metadata",
    "ja": "入力{n}件・記録された乱数シード{seeds}種類・シード不明{unknown}件・サンプル情報あり{samples}件"
  },
  "model.duplicates": {
    "en": "{n} groups have matching loaded structure and confidence contents (possible copies).",
    "ja": "構造と信頼度データが同一のグループが{n}組あります。コピーの場合があります。"
  },
  "model.capturedSelection": {
    "en": "{alignment}. Selection changes do not silently change the anchor.",
    "ja": "重ね合わせの基準：{alignment}。現在の選択範囲を変えても、この基準は自動では変更されません。"
  },
  "model.region": {
    "en": "{chain}:{start}–{end} · {mean} Å mean · n≥{n}. Descriptive ranking within this chain, not confidence.",
    "ja": "鎖{chain}の残基{start}–{end}・平均{mean} Å・モデル数n≥{n}。この鎖内での位置のばらつきの順位であり、予測信頼度ではありません。"
  },
  "contact.filteredRegion": {
    "en": "Contacts touching the captured region ({n} residues).",
    "ja": "保存した選択範囲（{n}残基）と接する残基対を表示しています。"
  },
  "contact.counts": {
    "en": "{n}/{total}: {n} contact present; {absent} contact absent; {unknown} not assessable (excluded from the denominator).",
    "ja": "{total}モデル中{n}モデルで接触あり。接触なし：{absent}モデル。評価不可：{unknown}モデル（分母から除外）。"
  },
  "contact.referenceNote": {
    "en": "Reference {reference} stays visible as alignment context ({state}). The PAE heatmap and 3D confidence colors remain on this reference; the table below reports each model’s own values.",
    "ja": "基準モデル{reference}は重ね合わせの基準として表示し続けます（{state}）。PAEと3Dの信頼度による色分けは基準モデルの値、下の表は各モデル自身の値です。"
  },
  "contact.present": {
    "en": "Show contact present ({n})",
    "ja": "接触があるモデルを表示（{n}）"
  },
  "contact.absent": {
    "en": "Show contact absent ({n})",
    "ja": "接触がないモデルを表示（{n}）"
  },
  "contact.unassessable": {
    "en": "Not assessable ({n})",
    "ja": "評価不可（{n}）"
  },
  "contact.more": {
    "en": "Show more contacts ({n} remaining)",
    "ja": "接触をさらに表示（残り{n}件）"
  },
  "contact.description": {
    "en": "{pair} · observed in {n}/{total} assessable predictions",
    "ja": "{pair}・評価可能な{total}モデル中{n}モデルで接触あり"
  },
  "contact.inspect": {
    "en": "Inspect contact {pair}: {n}/{total}",
    "ja": "残基対{pair}の接触を確認：{total}モデル中{n}モデル"
  },
  "contact.endpoints": {
    "en": "PAE 2 on 1 scores endpoint 2 in the frame of endpoint 1; the reverse is separate. Values belong to each model.",
    "ja": "1を基準にした2のPAEは、対象1に重ね合わせたときの対象2の位置の予測誤差です。逆方向の値とは区別します。各値はそれぞれのモデルのものです。"
  },
  "contact.unmapped": {
    "en": "{n} pairs cannot be mapped safely; not selectable.",
    "ja": "対応付けを確認できない{n}組は選択できません。"
  },
  "metric.iptmBand": {
    "en": "This value falls in FoldLens’s {band} display band. These are review guides, not a probability of binding.",
    "ja": "この値はFoldLensの表示区分では「{band}」です。確認の目安であり、結合確率ではありません。"
  },
  "metric.high": {
    "en": "High (≥0.8)",
    "ja": "高い（0.8以上）"
  },
  "metric.medium": {
    "en": "Medium (0.6–<0.8)",
    "ja": "中程度（0.6以上0.8未満）"
  },
  "metric.low": {
    "en": "Low (<0.6)",
    "ja": "低い（0.6未満）"
  },
  "domain.nearest": {
    "en": "Nearest placement: {label} · PAE {value} Å",
    "ja": "最も近い相対配置の比較対象：{label}・PAE {value} Å"
  },
  "structure.count": {
    "en": "{chains} chains · {ligands} ligand instances",
    "ja": "鎖{chains}本・リガンド{ligands}個"
  },
  "structure.selectChain": {
    "en": "Select chain {id}",
    "ja": "鎖{id}を選択"
  },
  "structure.selectLigand": {
    "en": "Select ligand {id}",
    "ja": "リガンド{id}を選択"
  },
  "structure.visibility": {
    "en": "{action} {kind} {id}",
    "ja": "{kind}{id}を{action}"
  },
  "structure.proteinName": {
    "en": "Protein name for chain {id}",
    "ja": "鎖{id}のタンパク質名"
  },
  "pae.scope": {
    "en": "{model} · {range}",
    "ja": "{model}・{range}"
  },
  "pae.hover": {
    "en": "Scored {scored} · aligned on {aligned} · {value}",
    "ja": "評価対象：{scored}・重ね合わせの基準：{aligned}・{value}"
  },
  "ui.consistency": {
    "en": "Consistency",
    "ja": "一致の程度"
  },
  "ui.readTheseTogetherIpTMSummarizesThePairPAEShowsWherePlacementIsUncertainAgreementBetwe": {
    "en": "Read these together: ipTM summarizes the pair; PAE shows where placement is uncertain. Agreement between metrics still requires inspection of the structure.",
    "ja": "ipTMは鎖ペアの信頼度を要約し、PAEは配置が不確かな部分を示します。指標が一致していても、構造を併せて確認してください。"
  },
  "ui.consistency.extra": {
    "en": "Consistency (",
    "ja": "一致の程度（"
  },
  "ui.countsSimilarContactPatternsUsingFoldLensSExistingOverlapCriterionItIsDifferentFromTh": {
    "en": ") counts similar contact patterns using FoldLens’s existing overlap criterion. It is different from the per-residue contact frequency in Ensemble Analysis. Neither count measures binding probability.",
    "ja": "）は、FoldLensの接触一致率の基準を満たすモデル数です。モデル比較の残基ごとの接触頻度とは異なります。どちらも結合確率ではありません。"
  },
  "ui.consensus": {
    "en": "Consensus",
    "ja": "共通する配置"
  },
  "ui.compare": {
    "en": "Compare",
    "ja": "比較"
  },
  "ui.style": {
    "en": "Style",
    "ja": "表示スタイル"
  },
  "ui.chains.extra": {
    "en": "chains",
    "ja": "本の鎖"
  },
  "ui.instance": {
    "en": "instance",
    "ja": "個目"
  },
  "ui.chainPairEvidence": {
    "en": "Chain-pair evidence",
    "ja": "鎖ペアの根拠"
  },
  "ui.contactResidues": {
    "en": "contact residues",
    "ja": "接触する残基"
  },
  "ui.5Geometry": {
    "en": "≤5 Å geometry",
    "ja": "重原子間距離5 Å以下"
  },
  "ui.custom.extra": {
    "en": "Custom ·",
    "ja": "カスタム範囲・"
  },
  "ui.reciprocalMedian": {
    "en": "· Reciprocal median",
    "ja": "・双方向PAEの中央値"
  },
  "ui.reverse": {
    "en": "· Reverse",
    "ja": "・逆方向の平均"
  },
  "ui.paeDisplaysAbsoluteCellWiseDifferencesBetweenTheirPAEMatricesNotStructuralDisplacemen": {
    "en": "· |ΔPAE| displays absolute cell-wise differences between their PAE matrices, not structural displacement.",
    "ja": "・|ΔPAE|はPAE行列の各セルの差の絶対値です。構造の変位を示すものではありません。"
  },
  "ui.aSmallDifferenceCanOccurWhenBothModelsHaveHighPredictedErrorInspectEachModelSPAEBefor": {
    "en": "A small difference can occur when both models have high predicted error. Inspect each model’s PAE before judging confidence. The signed Δ below compares reciprocal medians, not the median of this difference map.",
    "ja": "両方のモデルで予測誤差が大きい場合も、差が小さくなることがあります。各モデルのPAEを確認してから信頼度を解釈してください。下の符号付きΔは双方向PAEの中央値同士の差で、この差分図の中央値ではありません。"
  },
  "ui.ranking.extra": {
    "en": "· Ranking",
    "ja": "・ランキングスコア"
  },
  "ui.offset": {
    "en": "· offset",
    "ja": "・原文の位置"
  },
  "ui.rankBy": {
    "en": "Rank by",
    "ja": "並べ替えの基準"
  },
  "ui.noUncertainRegionsAreAvailableForThisMetric": {
    "en": "No uncertain regions are available for this metric.",
    "ja": "この指標で確認できる不確かな領域はありません。"
  },
  "ui.structureBrightness": {
    "en": "Structure brightness",
    "ja": "構造の明るさ"
  },
  "ui.noMappedRangeSelected": {
    "en": "No mapped range selected",
    "ja": "対応付けられた範囲は未選択"
  },
  "ui.rmsdMetric": {
    "en": "RMSD metric",
    "ja": "RMSDの指標"
  },
  "ui.alternateLocationPolicy": {
    "en": "Alternate location policy",
    "ja": "代替位置の扱い"
  },
  "ui.measurementAtoms": {
    "en": "Measurement atoms",
    "ja": "測定する原子"
  },
  "ui.structureComponents": {
    "en": "Structure components",
    "ja": "構造の構成要素"
  },
  "ui.howToReadPAE": {
    "en": "How to read PAE",
    "ja": "PAEの読み方"
  },
  "ui.predictionDisagreement": {
    "en": "Prediction disagreement",
    "ja": "モデル間の配置の不一致"
  },
  "ui.strongSupport": {
    "en": "Strong support",
    "ja": "支持が強い"
  },
  "ui.mixedSupport": {
    "en": "Mixed support",
    "ja": "判断が分かれる"
  },
  "ui.lowSupport": {
    "en": "Low support",
    "ja": "支持が弱い"
  },
  "ui.notAssessed": {
    "en": "Not assessed",
    "ja": "未評価"
  }
} as const;
export type UiMessageKey = keyof typeof UI_MESSAGES;
export function copy(locale: UiLocale, key: UiMessageKey, values?: Record<string, string | number>): string {
  const text: string = UI_MESSAGES[key][locale];
  return values ? text.replace(/\{(\w+)\}/g, (match, name: string) => String(values[name] ?? match)) : text;
}

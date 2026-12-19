# BizSC Handover Phase

更新日: 2026-12-20  
確認したGitHubソースのコミット（本更新前）: [`rule-create-4`](https://github.com/eswm223-oss/bizsc/commit/299adf5d38a4184a35837492837c04f7827bc011)

## 1. この資料の目的／次のチャットへの引継ぎ

BizSCは日本株向けの株式スクリーニングアプリ。J-Quantsのキャッシュ実行・管理に加え、**グループ管理と評価ルールの取得・一括登録を画面から行える段階**。採点、結果キャッシュ実行、ランキングは未実装。

重要: 「コード実装の完了」と「全条件での長期間バッチ稼働検証済み」は区別する。GitHubソースを基準に記述し、今回の資料更新ではDB・API結合実行やブラウザ操作をしていない。利用者から2026-11-04のFrontendビルド成功、および2026-11-07のScreening Alembic適用成功ログの報告あり。CASCADEの実動作・Screening CRUDは未検証、採点処理は未実装。今回の検証範囲は5.3参照。

GitHub: <https://github.com/eswm223-oss/bizsc>  
Workspace: `D:\Development\apps\bizsc`

## 2. 既存基盤

- Docker Compose: backend/FastAPI（8000）、frontend/React+Vite（5173）、db/PostgreSQL17（5432）。
- Python 3.12、SQLAlchemy、Alembic、Pydantic、httpx、pytest。
- User CRUD / 検索・フィルタ・ページングのUI実装済み。ホーム・ユーザー画面はMantine版へ切替済み（サンプル）。
- EDINETの棚卸し実装・テーブルはLegacyとして保持。新しい主データソースはJ-Quants。
- WindowsのローカルPostgreSQLとDocker PostgreSQLの5432番競合に注意。

## 3. J-Quants実装済み範囲

| Dataset | Client | Model / DB |
|---|---|---|
| 上場銘柄 | `fetch_listed_issues` | `JQuantsListedIssue` / `jq_listed_issues` |
| 日足株価 | `fetch_bars_daily` | `JQuantsDailyQuote` / `jq_daily_quotes` |
| バリュエーション | `fetch_valuation` | `JQuantsValuation` / `jq_valuations` |
| 財務サマリー | `fetch_summary` | `JQuantsFinancialSummary` / `jq_financial_summaries` |
| ジョブ管理 | ― | `CacheMgmt` / `cache_mgmt` |

- 主キー: ListedIssueは`code`、DailyQuote/Valuationは`code-YYYYMMDD`、FinancialSummaryは`code-期間終了日-期間種別-書類種別`。
- `db.merge()`で同一キーの登録・更新を共通化。J-Quants本体のRepositoryには行ごとのcommitを置かず、`SessionLocal.begin()`で確定。
- 銘柄マスタは最新を取得し、既存レコードより古いレコードでは上書きしない。
- J-Quantsの数値・日付変換は共通モジュールを使用。財務項目の空文字列はNULLへ変換。
- API呼び出し前の`time.sleep(1)`は、日足株価・バリュエーション・財務サマリーに存在。

## 4. キャッシュ起動・管理API

Backendの起動APIは`backend/app/api/cache_batch.py`の **`POST /batches/jquants/cache/start`**。HTTP 202を返し、FastAPIの`BackgroundTasks`から`run_cache(mgmtId)`を起動する。

新規起動JSON例:

```json
{
  "fromDate": "2026-11-01",
  "toDate": "2026-11-03",
  "code": "13010"
}
```

- `fromDate`/`toDate`は必須の日付（`YYYY-MM-DD`）、`code`は省略・空文字で全銘柄。
- `mgmtId`を省略・null・空文字にすると管理IDを新規発行。既存の`mgmtId`指定では保存済みの対象期間・銘柄コードを使用して再実行する。
- 202受付の応答例: `{"message":"バッチ起動を受け付けました","mgmtId":"20261105-123000"}`（IDは形式例であり実データではない）。

管理API（`backend/app/api/cache_mgmt.py`）:

| HTTP | Endpoint | 内容 |
|---|---|---|
| GET | `/cachemgmt/list` | 管理ID部分一致`keyword`、対象日`date`、`page`、`limit` |
| GET | `/cachemgmt/{mgmt_id}` | 管理詳細。不存在は404 |
| DELETE | `/cachemgmt/{mgmt_id}` | 管理レコード削除。204。実行中も削除制限なし |

データ参照API: `GET /jquants/master`、`GET /jquants/dailyquote`、`GET /jquants/valuation`、`GET /jquants/summary`（キーワード・日付検索、ページング）。

## 5. 画面とバッチ実行経路

`frontend/src/routes/AppRoutes.tsx`は現行画面すべてを`MainLayoutMantine`配下に接続。

| 画面 | URL | 主な操作 |
|---|---|---|
| 管理一覧 | `/jquants/cache` | ID検索、対象日検索、ページング、Dataset別ステータス |
| 新規キャッシュ | `/jquants/cache/detail` | 日付範囲・銘柄を指定し起動 |
| 管理詳細 | `/jquants/cache/detail/:mgmtId` | 保存条件・状態・備考を確認、再実行、削除 |
| データ一覧 | `/jquants/master`、`/jquants/dailyquote`、`/jquants/valuation`、`/jquants/summary` | 検索・ページング |

```text
CacheBatch / CacheDetail → frontend/src/api/cache.ts
  → POST /batches/jquants/cache/start
  → BackgroundTasks.add_task(run_cache, mgmtId)
  → services/batches/jquants_sync.py
  → services/jquants/cache/jquants_cache.py
  → J-Quants Client / CacheMgmtService / Repository → PostgreSQL
```

`cache_mgmt`のDataset別ステータスは`Waiting`、`Running`、`Complete`、`Error`（対象外はNULL）。`remarks`にはエラーを最大300文字保存。完了済みDatasetは再実行時スキップし、未完了部分を処理する。

バッチ本体は実行開始時に`Running`または4つとも`Complete`を検出すれば拒否する。ただし判定はAPIの202応答後であり、厳密なDB排他制御は未実装（限定的な競合は許容する方針）。管理レコードの実行中削除も許容する。

FrontendはMantine 9、TanStack Query、Mantine Notificationsを利用。キャッシュ管理一覧・詳細に自動ポーリングは未実装であり、進捗は画面再表示等で確認する。

## 5.1 Screeningテーブル設計の確定（2026-11-07）

対象コミット: [`screening_table_fix3`](https://github.com/eswm223-oss/bizsc/commit/03dd9288d526cbc814696d5da4912121bd9dd4b5)。

| テーブル | 用途 | 主な設計 |
|---|---|---|
| `screening_group` | グループ名とキャッシュ管理 | `id`自動採番、`name`、状態・備考・開始・最終キャッシュ日時 |
| `screening_rule` | 利用者が選ぶ指標・条件・点数 | `id`自動採番、`group_id`、`metric_code`、`params` JSONB、`points` Integer |
| `screening_result` | 1銘柄×1ルールの採点結果 | `id` (`ruleid-company_code`)、`group_id`、`rule_id`（FKなし）、`company_code`、`score` Integer、`UNIQUE(rule_id, company_code)` |

- `screening_rule.group_id`と`screening_result.group_id`は`screening_group.id`を参照し、いずれも`ON DELETE CASCADE`。グループ削除は関連ルール・結果の全件削除とする。
- `screening_result.rule_id`には外部キーを設定しない。ルール単体の編集・削除を許容し、古い結果は後続のグループ単位キャッシュ刷新で置換する。
- `group_id`は全銘柄結果のグループ単位取得・削除を速く簡単にするため結果テーブルにも保持。`rule.group_id`との不一致防止はアプリケーション実装上の課題。
- `params`は指標ごとに構造が異なるので`JSONB`。更新時はPydantic検証後に新しい辞書全体を再代入する方針（MutableDictは必須ではない）。
- 総合スコアは対象`group_id`の結果を`company_code`で集計して`SUM(score)`し、得点順に表示する設計。
- キャッシュは**計算→グループ単位で旧結果削除＋新結果登録（同一トランザクション）**を設計案とする。今回のRepositoryは操作単位でcommitする実装のため、刷新時のトランザクション境界は利用者が運用方法を検討中。ルール編集・削除時の無効化とバッチからの状態更新は未実装。
- Alembic: `backend/alembic/versions/6f4a06038265_add_screening_cascade_delete.py`。利用者の`alembic upgrade head`ログはエラーなし。DB上のCASCADE削除テストはまだ行っていない。
## 5.2 Screening DB処理・条件検証の実装（2026-11-14）

以下は11月時点の履歴。現行のRule登録・トランザクション・画面については5.3を参照。

対象コミット: [`screening_db`](https://github.com/eswm223-oss/bizsc/commit/947dc252a6c487953dee23e946a6b24fc5d4cc2b) → [`screening_db_fix1`](https://github.com/eswm223-oss/bizsc/commit/496a43443d658db4f9e48b26b9a48dc2153074d1) → [`screening_db_fix2`](https://github.com/eswm223-oss/bizsc/commit/c433d418bf92981981b1fa5453c642d40abef966)。

| 実装箇所 | 現在地 |
|---|---|
| `backend/app/repositories/screening_{group,rule,result}.py` | 基本DB操作、検索・件数、merge後のcommit→refresh（戻り値を対象） |
| `backend/app/services/screening/db/screening_{group,rule,result}.py` | Group・Rule・Resultの基本処理、Result ID生成、Ruleの検証・新規／更新分岐 |
| `backend/app/screening/metric_registry.py` / `params.py` / `params_convert.py` | Registry、Pydantic型、検証・変換。営業利益率の連続上昇（count≧1）、高値からの株価下落率（lookback=1y/3y/5y、threshold_pct=0〜100） |
| `backend/app/schemas/screening.py` | GroupData/List、RuleData/List、ResultData/List |
| `backend/app/api/screening.py` | Group一覧、登録／名前更新のみ。main.pyでRouter登録済み |

- Rule登録前に指標コードとparamsを検証。余分な項目は拒否し、検証後のモデルを `model_dump(mode="json")` してDBへ保存。更新時はIDの存在チェックを行い、所属group_idを変更しない。
- Result主キーはServiceで `f"{rule_id}-{company_code}"` を生成。取得・削除のID型はstr。採点処理でgroup_idとrule_idの対応を保証する必要がある。
- Groupの状態更新: Runningで開始時刻と備考クリア、Completeで最終完了時刻更新、Errorで前回完了時刻維持。cache_statusを設定し、日時はUTC、備考は最大300文字。
- `GET /screening/group`: keyword（name部分一致）・page・limit、id降順固定、dataとtotal。sort_by/sort_orderは未使用。
- `POST /screening/group/merge?name=...&id=...`: nameは1〜100文字、idは省略可（指定時1以上）。新規・既存の名前更新を扱い、不存在IDは404。現状は新規・更新ともHTTP 201。
- 当時の所属チェックに関する指摘は、5.3の一括登録APIで既存IDの指定を禁止して対応。

## 5.3 グループ管理・評価ルール設定（2026-12-20）

`rule-create-1` から [`rule-create-4`](https://github.com/eswm223-oss/bizsc/commit/299adf5d38a4184a35837492837c04f7827bc011) までの変更。API一覧とリクエスト例は [architecture.md](architecture.md) の第11節を参照。

- グループ一覧で検索・追加し、IDから詳細へ移動する。詳細での削除対象はグループ全体。名称編集とルール一括登録は別操作。
- `ScreeningRule.tsx` は営業利益率の連続上昇と高値からの株価下落率を1フォームで管理する。評価項目を追加する場合は、バックエンドのRegistry・条件モデルと、フロントの型・初期値・入力コンポーネントを合わせて更新する。
- 刷新登録はグループID不一致と既存ルールID指定を削除前に拒否する。削除と再登録を同一トランザクションで行い、全件成功後にコミットする。
- 「キャッシュ開始」はボタンのみ。ルール再登録でIDが変わるため、旧IDを参照する採点結果の扱いを再計算処理の実装時に決める。

**確認済みの範囲**：静的レビューと、対象関数を抽出してDB操作をモック化した簡易テスト。正常2件の登録処理と、グループID不一致・既存ID指定（0を含む）で削除前に422となる分岐を確認。実DB・HTTP結合テスト、画面操作、今回のビルドは未確認。

**テスト用グループでの確認手順**

1. 2項目に異なる点数を付けて保存し、一覧から開き直して値を確認する。名称変更も一覧に反映されることを確認する。
2. 保存済みの内容を控え、APIで1件目を正常、2件目の下落率を101として送信する。422の後に再取得し、元の2件のID・条件・点数がすべて保持されることを確認する。
3. 別グループの設定に影響がないことを確認する。空配列・同一コードの重複を許容するかは未決定。

## 6. 主な変更履歴（概要）

- `jquants_service_2` 系: J-Quants 4種類のModel / Repository / Service / Cacheを整理。`db.merge`、日付範囲・企業名検索を実装。
- `jquants_cache_process`: `cache_mgmt`、キャッシュ起動API、BackgroundTasks、バッチServiceを導入。
- `jquants_chche_process_fix` ～ `fix_3`: Router登録、`SessionLocal()`利用、引数順、ステータス表記、銘柄絞り込み、日付条件、リトライとエラー処理を修正。
- **`jquants_chche_process_fix_4`**: ClientのHTTPエラー時にレスポンス本文の`message`を例外へ反映。Cache内の処理状態変数を整理し、日足株価・Valuation・財務サマリーAPI前に1秒間隔を追加。API側で空の`mgmtId`も新規扱い。
- **Mantine UI移行（2026-11-05確認）**: ホーム・ユーザーCRUDに加えてJ-Quants管理／一覧画面もMantine版へ切替。`jquants_front作成`〜`fix3`で画面連携と型を修正し、`jquants_cache_front`で旧レイアウト・`/test`画面を整理。
- **Screeningテーブル（2026-11-07）**: `screening_table` → `fix` → `fix2` → `fix3`でモデルを整理、CASCADE設定とAlembic初回作成まで完了。
- **Screening DB処理（2026-11-14）**: `screening_db` → `screening_db_fix1` → `screening_db_fix2`でRepository / Service、Registry・条件検証、Group APIを追加・修正。
- **Screening設定画面（2026-12-20）**: `rule-create-1` ～ `rule-create-4` でGroup管理・Rule一括登録のAPIと画面を実装。

### UI移行後の確認事項（2026-11-05）

- `frontend/src/main.tsx`: Mantine CSS・theme、QueryClientProvider、Notifications、BrowserRouterを設定。
- `AppRoutes.tsx`: ユーザーCRUDとJ-Quantsの4種データ一覧・キャッシュ管理をMantineレイアウトへ接続。旧`MainLayout.tsx`と`/test`ルートは削除済み。
- 管理一覧は画面固有のTanStack Query queryKey、Mantine Table/Pagination、検索適用・リセットを使用。
- 利用者が2026-11-04に`docker compose exec frontend npm run build`の成功を報告。JS 727.69 kB（gzip 220.08 kB）、500 kB超警告のみ。資料更新時にはビルド未実行。

## 7. 次の作業候補（再開時の優先順位）

### Step 1: 小範囲の取得・保存結果を確認

推奨: 1銘柄（例: `13010`）、数営業日の範囲。キャッシュ新規画面またはSwagger UIから起動し、管理一覧・詳細画面で状態を確認する。

```sql
SELECT id, from_date, to_date, company_code,
       status_master, "status_dailyBar", status_valuation,
       status_summary, remarks, updated_at
FROM cache_mgmt
ORDER BY id DESC
LIMIT 20;
```

注意: `status_dailyBar`はModelの識別子に大文字Bを含むため、実DB上のカラム名・引用符の必要性はAlembic生成結果を確認すること。

各DBテーブルでも指定銘柄のデータ件数、日付範囲、キー重複、数値NULLの扱いを確認する。最新コミット確認以外の結合動作検証は本資料では未実施。

### Step 2: ルール一括登録の結合確認・採点設計

5.3の手順で保存と失敗時の復元を確認する。Registry・Pydantic条件検証は実装済み。まず登録済み2指標（営業利益率の連続上昇、高値からの株価下落率）の計算式、対象期間・データ取得方法、欠損時の扱いを整理し、採点処理を小さく実装する。

### Step 3: Screeningキャッシュ実行・API / Frontend

ルール別スコア計算とResultの整合性、ルール変更時のキャッシュ無効化、グループ単位の結果一括刷新を段階実装する。トランザクション管理は運用方法を検討して決める。結果一覧（銘柄別SUM(score)、ページング）は後半フェーズで実装する。

## 8. 未決定事項／意図的に保留するもの

- **ページネーション自動取得:** Postmanの大きな範囲で全件取得できたとのユーザー確認により、現時点では未実装・保留。
- **管理IDの同秒重複:** 発生頻度が低いため対策しない判断。これを繰り返し指摘しない。
- **上場廃止対応:** 現在のListedIssueマスタから不要銘柄を除去する処理は将来検討。
- **実行停止・排他・中断後の再開:** FastAPI `BackgroundTasks`は同一アプリプロセス内。Docker停止で中断する可能性があり、自動継続はしない。厳密な排他は頻度が限定的として現状保留。
- **長時間の全銘柄取得:** 各Datasetで銘柄単位のAPI呼び出し＋約1秒の間隔がある。全件処理時間・API制限・コンテナ停止時の復旧は別途評価。
- **状態管理API:** J-Quantsの管理一覧・詳細GETと削除DELETEは実装済み。自動更新やリアルタイム通知は未実装。
- **Screeningの運用詳細:** ルール変更後のキャッシュ無効化、0点の保存方針、再計算の同時実行、FKのない`rule_id`とgroup_idの整合性チェックは今後実装時に決める。
- **結果キャッシュのトランザクション管理:** Result Repositoryは個別にコミットする。旧結果削除・新結果登録をまとめる方式は未決定。Ruleの一括登録は5.3のとおり。
- **Screening Group一覧API:** sort_by/sort_orderの実装・削除、page/limitの入力制限はFrontend構成検討後に対応。
- **Group登録API:** 現行画面はクエリパラメータで登録・名称変更を行う。
- **Screening Result一覧:** 表示は後半フェーズ予定。Serviceのpage/limit受け渡し、銘柄別合計点の取得・ランキングはその段階で対応。
- **入力バリデーション・ID照合:** 新規起動画面では`fromDate <= toDate`を検証。管理詳細GETは不存在で404。起動API側の追加検証・存在事前確認は今後必要に応じて検討。

## 9. GitHubとDBの確認コマンド

```powershell
cd D:\Development\apps\bizsc
docker compose up -d
docker compose ps
docker compose exec backend alembic current
docker compose exec backend alembic heads
# Frontend（UI変更時）
docker compose exec frontend npm run build
# マイグレーション内容を確認してから実行
docker compose exec backend alembic upgrade head
# 必要な場合のみ
docker compose exec backend pytest -v
```

※ 直近の開発レビューではテストコード実装をスキップする方針だった。今後もユーザーの希望を確認してから追加する。

## 10. 新チャットへの申し送り

1. `docs/architecture.md`、`docs/handover_phase.md`、`docs/project-overview.md` を参照。
2. **GitHub最新コードを再確認**してから説明・変更案を出す。
3. EDINET解析の続きではなく、J-Quantsキャッシュ後のスクリーニング設計を主軸とする。
4. 実装済みと動作検証済みを混同しない。根拠のない成功宣言は避ける。
5. 開発は小さいStep単位で進め、不要なLibrary・別サービスを追加しない。
6. 新しいUIはMantine標準コンポーネントを優先。現在のJ-Quants管理・一覧画面はMantineレイアウトに統合済み。

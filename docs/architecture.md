# BizSC Architecture

更新日: 2026-12-20  
確認したGitHubソースのコミット（本更新前）: [`rule-create-4`](https://github.com/eswm223-oss/bizsc/commit/299adf5d38a4184a35837492837c04f7827bc011)

## 1. 目的と読み方

この資料は、BizSC の**現在の実装構成、データモデル、責務分離、トランザクション方針**を説明する基準資料です。個別の進捗・未確認事項・作業再開手順は `handover_phase.md`、プロジェクト全体の目的・ロードマップは `project-overview.md` に記載します。

- ここでいう「実装済み」は**GitHub上にコードが存在する**ことを指し、本資料作成時に全件実行や結合テストを実施したことを意味しません。
- 新しいチャットや変更作業では、まずGitHub上の最新コミットを確認してください。

## 2. システム概要

BizSCは、日本株を対象とする個人用の株式スクリーニングWebアプリです。J-Quants APIを主たるデータソースとして、企業情報、日足株価、バリュエーション、財務サマリーをPostgreSQLに保存し、後続の検索・指標計算で利用します。

```text
【Web / User】
Browser → React / TypeScript / Vite → Axios → FastAPI
                                             ↓
                                     Router → Service
                                                ↓
                                           Repository
                                                ↓
                                          PostgreSQL

【J-Quants バッチ】
POST /batches/jquants/cache/start
  ↓ 202 Accepted + mgmtId
FastAPI BackgroundTasks（同じアプリケーションプロセス内）
  ↓
run_cache(mgmtId)
  ↓
jquants_cache(mgmtId) ← cache_mgmt（対象・期間・実行状態）
  ├─ J-Quants Client → J-Quants API
  ├─ キャッシュ用Service → Repository → jq_* テーブル
  └─ CacheMgmtService → CacheMgmtRepository → cache_mgmt
```

`202 Accepted` は**処理受付**を表します。キャッシュ処理が完了したことを保証するレスポンスではありません。

## 3. 技術スタック・実行環境

| 分野 | 採用技術 |
|---|---|
| Backend | Python 3.12、FastAPI、SQLAlchemy、Pydantic、httpx、Alembic |
| Database | PostgreSQL 17、psycopg |
| Frontend | React 19、TypeScript、Vite、React Router、Axios、Mantine 9（UI）、TanStack Table v9（一部一覧） |
| 開発環境 | Windows、Cursor、GitHub Desktop、Docker Desktop、Docker Compose、TablePlus |
| Backendテスト基盤 | pytest |

- Workspace: `D:\Development\apps\bizsc`
- GitHub: <https://github.com/eswm223-oss/bizsc>
- Compose: `backend` (8000)、`frontend` (5173)、`db` (5432)
- Windows上の別PostgreSQLサービスが5432番ポートを占有すると、Docker側との競合が発生し得ます。

### 3.1 Frontend UI（2026-11-05 時点）

- **Mantine 9を現行UIに採用。** `frontend/src/main.tsx`では`MantineProvider`、独自theme、`QueryClientProvider`、Mantine Notificationsを設定。
- `frontend/src/routes/AppRoutes.tsx`からホーム、ユーザーCRUD、J-Quantsの4種データ一覧、キャッシュ管理画面をすべて`MainLayoutMantine`に接続。旧`MainLayout.tsx`と`/test`ルートは2026-11-05のコミットで削除。
- キャッシュ管理画面: `/jquants/cache`（管理一覧・検索・ページング）、`/jquants/cache/detail`（新規起動）、`/jquants/cache/detail/:mgmtId`（管理詳細・再実行・削除）。
- データ一覧: `/jquants/master`、`/jquants/dailyquote`、`/jquants/valuation`、`/jquants/summary`。Mantine Table/PaginationとTanStack Queryを利用。Table v9の依存はあるが、これらの現行一覧がTanStack Tableを使用しているわけではない。
- 利用者が2026-11-04に`docker compose exec frontend npm run build`の成功を報告（Vite v8.1.4、JS 727.69 kB／gzip 220.08 kB）。500 kB超のチャンク警告はエラーではない。今回の資料更新ではビルド・画面操作は再実行していない。

## 4. Backendディレクトリ・役割

```text
backend/
├─ alembic/versions/                     # DBマイグレーション
├─ app/
│  ├─ main.py                             # FastAPIのアプリ・Router登録
│  ├─ api/
│  │  ├─ cache_batch.py                   # キャッシュ起動API
│  │  ├─ cache_mgmt.py                    # キャッシュ管理API
│  │  ├─ jquants.py                       # 4種のデータ一覧API
│  │  └─ screening.py                    # Group管理・Rule取得／一括登録API
│  ├─ schemas/
│  │  ├─ cache_batch.py                   # CacheBatchRequest
│  │  └─ screening.py                    # Group / Rule / Result のデータ・一覧型
│  ├─ clients/
│  │  └─ jquants.py                       # J-Quants HTTP API
│  ├─ common/
│  │  ├─ cmm_date.py
│  │  ├─ cmm_number.py
│  │  └─ cmm_string.py
│  ├─ services/
│  │  ├─ batches/jquants_sync.py          # run_cache: バッチ入口
│  │  ├─ screening/db/                   # Group / Rule / Result のService
│  │  ├─ screening/services_rule.py       # ルールの一括刷新・辞書形式の取得
│  │  └─ jquants/
│  │     ├─ cache/jquants_cache.py        # キャッシュ全体と各Dataset処理
│  │     └─ db/
│  │        ├─ cache_manage.py            # 進捗管理Service
│  │        ├─ equities_master.py         # 上場銘柄Service
│  │        ├─ daily_quote.py             # 日足株価Service
│  │        ├─ valuation.py               # Valuation Service
│  │        └─ financial_summary.py       # 財務Summary Service
│  ├─ repositories/
│  │  ├─ cache_mgmt.py
│  │  ├─ equities_master.py
│  │  ├─ daily_quote.py
│  │  ├─ valuation.py
│  │  ├─ financial_summary.py
│  │  ├─ screening_group.py
│  │  ├─ screening_rule.py
│  │  └─ screening_result.py
│  ├─ screening/                        # metric_registry.py / params.py / params_convert.py
│  ├─ models/
│  │  ├─ cache_mgmt.py
│  │  ├─ jquants_listed_issue.py
│  │  ├─ jquants_daily_quote.py
│  │  ├─ jquants_valuation.py
│  │  ├─ jquants_financial_summary.py
│  │  ├─ screening_group.py              # グループ・キャッシュ管理
│  │  ├─ screening_rule.py               # ルール・JSONB条件・点数
│  │  └─ screening_result.py             # ルール別・銘柄別スコア
│  └─ db/database.py                      # SessionLocal / get_db
└─ tests/
```

主な責務分離:

- **Router / Schema:** HTTP入力の受理、入力型、バックグラウンド処理の登録、HTTPレスポンス。
- **Batch:** 管理IDを引き渡してキャッシュ処理を起動し、ログを記録。
- **Cache:** 進捗状態に従ったDatasetの実行、JSONからModelへの変換、API呼び出し順序。
- **Client:** APIキー、エンドポイント、HTTP通信、タイムアウト、APIエラー本文の解析。
- **Service:** 業務ルール・主キー生成・銘柄マスタの新旧判定・ステータス更新。
- **Repository:** SQLAlchemyによるDB操作。J-Quantsデータ保存では通常`db.merge()`を利用。
- **Model / Alembic:** カラム定義とスキーマ変更。

## 5. J-Quants接続

`backend/app/clients/jquants.py` に実装済み。基底URLは `https://api.jquants.com/v2`、認証ヘッダは `x-api-key`。APIキーは環境設定から参照し、ソースコードや共有資料には記載しません。

| Dataset | Client関数 | APIエンドポイント |
|---|---|---|
| 上場銘柄マスタ | `fetch_listed_issues` | `/equities/master` |
| 日足株価 | `fetch_bars_daily` | `/equities/bars/daily` |
| バリュエーション | `fetch_valuation` | `/equities/valuation` |
| 財務サマリー | `fetch_summary` | `/fins/summary` |

- 上場銘柄マスタは`date`を指定せず最新情報を取得し、`code`指定は可能。
- 他の3 Datasetは銘柄コードおよび`from`/`to`の日付範囲を使用。
- タイムアウトはHTTPリクエストごとに30秒。
- HTTP非200の場合はレスポンスJSONに文字列の`message`があればそれを例外メッセージとして取り出し、なければHTTPステータスで表現。
- JSON解析エラー、タイムアウト、APIキー未設定等を例外として扱う。
- 2026-10-25のコードでは、日足株価・Valuation・財務サマリーの各銘柄API呼び出し前に`time.sleep(1)`がある。
- **ページネーションへの自動追従は未実装**。現時点ではユーザーのPostmanによる取得確認を踏まえ、対応を保留する判断。

## 6. 保存テーブルと識別子

| テーブル | SQLAlchemy Model | キー・保存方針 |
|---|---|---|
| `jq_listed_issues` | `JQuantsListedIssue` | 主キー`id=code`。既存行より取得データの日付が古ければ更新をスキップ。最新の銘柄情報を保持。 |
| `jq_daily_quotes` | `JQuantsDailyQuote` | 主キー`code-YYYYMMDD`。銘柄・取引日ごとに保存、既存行は`merge()`で上書き。 |
| `jq_valuations` | `JQuantsValuation` | 主キー`code-YYYYMMDD`。銘柄・日付ごとに保存、既存行は上書き。 |
| `jq_financial_summaries` | `JQuantsFinancialSummary` | 主キー`code-current_period_end-current_period_type-document_type`。同一期間・種別は上書き。 |
| `cache_mgmt` | `CacheMgmt` | キャッシュ起動単位の管理レコード。日時文字列の主キーとDataset別ステータスを保持。 |

J-Quantsのデータをすべて生JSON保存するのではなく、スクリーニングに使う列を選別して正規化しています。証券コードは文字列、金額等は`Numeric`/`Decimal`、日付は`Date`を用います。財務APIの空文字列は`to_decimal()`/`to_date()`で`None`に変換し、欠損値と0を区別します。

既存Modelには主キーとは別に銘柄コード・日付等のUniqueConstraintが定義されています。Schema変更はAlembicのrevisionを確認してから適用します。

## 7. cache_mgmt：進捗管理

主なカラム:

```text
id                YYYYMMDD-HHMMSS（15文字）
from_date         開始日
to_date           終了日
company_code      個別取得時の銘柄コード（省略可）
status_master     上場銘柄
status_dailyBar   日足株価
status_valuation  バリュエーション
status_summary    財務サマリー
remarks           直近のエラーメッセージ等（最大300文字）
updated_at        DB更新日時
```

Datasetステータスは`Waiting`、`Running`、`Complete`、`Error`（実行対象外は`NULL`）です。

- 作成時に対象Datasetのステータスを`Waiting`に設定。
- 個々のDataset開始前に`Running`、正常終了で`Complete`。
- 例外時に対象Datasetを`Error`にし、例外文字列を`remarks`に最大300文字で保存。
- キャッシュ制御は管理レコードの`from_date`、`to_date`、`company_code`を使用。
- `Waiting`/`Running`/`Error`のDatasetは、同じ管理IDで再度起動した際に処理対象となる。`Complete`はスキップする。
- 管理レコードの`create`/`update`/`delete`は現状、Repository内部で`commit()`を実行する設計。

**留意:** バッチ本体は開始時に`Running`または4つとも`Complete`なら処理を拒否する。ただし確認はBackgroundTasks側で行うため、APIは先に202を返す。DBロック等を使った厳密な排他制御は未実装で、限定的な競合は運用上許容する方針。Docker強制終了で`Running`が残ることがある。

## 8. 起動APIと実行フロー

Router: `backend/app/api/cache_batch.py`  
Endpoint: **`POST /batches/jquants/cache/start`**  
HTTP Status: **202 Accepted**

リクエストSchema (`CacheBatchRequest`):

```json
{
  "fromDate": "2026-10-01",
  "toDate": "2026-10-24",
  "code": "13010",
  "mgmtId": null
}
```

- `fromDate`/`toDate`は必須。
- `code`は省略時`""`（全銘柄）。
- `mgmtId`は省略・`null`・空文字列の場合、API受付側で新規管理レコードを作成。
- 既存`mgmtId`指定では、その管理レコードに保存済みの条件で再実行する。

レスポンス例:

```json
{
  "message": "バッチ起動を受け付けました",
  "mgmtId": "20261025-195000"
}
```

ここでの管理IDは形式例であり、実際に発行した値ではありません。

```text
FastAPI Router
  ├─ 新規管理IDが必要ならCacheMgmtService.create()
  ├─ BackgroundTasks.add_task(run_cache, mgmtId)
  └─ 202 + mgmtIdを返却
            ↓（レスポンス送信後）
         run_cache()
            ↓
       jquants_cache()
         1. 管理レコード取得
         2. 上場銘柄マスタ更新（対象ステータスのみ）
          3. 上場銘柄マスタは最新情報を取得
         4. 日足株価キャッシュ
         5. バリュエーションキャッシュ
         6. 財務サマリーキャッシュ
         7. Dataset単位でComplete/Errorを記録
```

### 8.1 管理・データ一覧API

| 操作 | HTTP | Endpoint | 備考 |
|---|---|---|---|
| キャッシュ管理一覧 | GET | `/cachemgmt/list` | `keyword`（管理ID部分一致）、`date`（管理対象期間に含む日付）、`page`、`limit` |
| キャッシュ管理詳細 | GET | `/cachemgmt/{mgmt_id}` | 不存在は404 |
| キャッシュ管理削除 | DELETE | `/cachemgmt/{mgmt_id}` | 204。実行中も削除可能 |
| 上場銘柄 | GET | `/jquants/master` | 検索・ソート・ページング |
| 株価四本値 | GET | `/jquants/dailyquote` | 同上 |
| バリュエーション | GET | `/jquants/valuation` | 同上 |
| 財務サマリー | GET | `/jquants/summary` | 同上 |

APIの日付はJSONでは文字列（`YYYY-MM-DD`またはISO日時）。Frontendの`CacheMgmtRecord`も`string`で定義し、新規キャッシュ起動の`fromDate`/`toDate`は`YYYY-MM-DD`で送る。

## 9. Transaction・Error設計

- 各Datasetの銘柄ごとの取得処理では`with SessionLocal.begin() as db:`を使い、**その銘柄に対するDatasetの登録処理が成功した場合にcommit**。例外ではそのブロック内の処理をrollback。
- `db.merge()`のみではcommitしない。J-QuantsのRepositoryに毎行`commit()`は置かない。
- 進捗管理テーブルは別Session/別commitなので、処理本体が失敗してもErrorの状態を残せる設計。
- **全バッチ一括トランザクションではない**。既に処理を終えた別銘柄・別Datasetの確定データは、後続の失敗では取り消されない。
- `jquants_cache()`は`{status: success|error, message}`を返し、`run_cache()`はerror時に例外を送出してログを記録する。
- `BackgroundTasks`はアプリケーション内のバックグラウンドタスクであり、Dockerコンテナ停止・再起動後に処理の継続・自動再開を保証しない。

## 10. マイグレーションと動作確認

関連するAlembic revisionはGitHubの`backend/alembic/versions/`を確認。J-Quantsキャッシュ管理テーブルの導入・修正のrevisionとして`70d536cc789d`、`1659bc942177`、`c9a27d03baec`、`3b15924e084c`が存在し、`29992610a0a9`は空のupgrade/downgradeです。Screening 3テーブルの初回作成は`6f4a06038265_add_screening_cascade_delete.py`（down_revision: `29992610a0a9`）。利用者の2026-11-07の`alembic upgrade head`ログはエラーなく終了。CASCADEの削除実テストは未確認。

実装変更後の基本確認:

```powershell
docker compose up -d
docker compose exec backend alembic current
docker compose exec backend alembic heads
docker compose exec backend alembic upgrade head
docker compose ps
```

起動APIは`http://localhost:8000/docs`のSwagger UIでも確認できます。管理テーブルと保存結果の確認にはTablePlusを利用します。

## 11. Screeningデータモデル・設定API・画面（2026-12-20時点）

GitHubコミット [`screening_table_fix3`](https://github.com/eswm223-oss/bizsc/commit/03dd9288d526cbc814696d5da4912121bd9dd4b5) でモデルとAlembic生成ファイルを確認。**DBテーブル定義とマイグレーションは作成済み**。[`screening_db_fix2`](https://github.com/eswm223-oss/bizsc/commit/c433d418bf92981981b1fa5453c642d40abef966) までに3テーブルのRepository / Service、評価項目Registry・パラメータ検証、Group一覧・登録／名前更新APIを追加した。[`rule-create-4`](https://github.com/eswm223-oss/bizsc/commit/299adf5d38a4184a35837492837c04f7827bc011) までにGroup管理とRule設定のAPI・画面を実装した。採点・結果キャッシュ実行とResult公開APIは未実装。

| テーブル | 主要カラム | 役割 |
|---|---|---|
| `screening_group` | `id` (BigInteger PK)、`name`、`cache_status`、`cache_remarks`、`cache_started_at`、`cached_at`、`updated_at` | 評価グループのヘッダーとキャッシュ管理 |
| `screening_rule` | `id` (BigInteger PK)、`group_id`、`metric_code`、`params` (JSONB)、`points` (Integer)、`updated_at` | 評価項目ごとの条件と加点・減点 |
| `screening_result` | `id` (String PK, `ruleid-company_code`)、`group_id`、`rule_id`、`company_code`、`score` (Integer)、`updated_at` | 1銘柄 × 1ルールの採点キャッシュ |

### 関連と削除時の動作

- `screening_rule.group_id → screening_group.id` は `ON DELETE CASCADE`。
- `screening_result.group_id → screening_group.id` も `ON DELETE CASCADE`。グループ削除時は両テーブルの該当データをDBが連動削除する。
- `screening_result.rule_id` は **外部キーなし**（数値列のみ）。ルール単体の削除・編集を妨げない。結果に削除済み`rule_id`が残る可能性はあり、キャッシュ無効化・刷新で対応する方針。
- `screening_result`には`UNIQUE(rule_id, company_code)`。結果取得・刷新用に`(group_id, rule_id, company_code)`と`(group_id, company_code)`のインデックスなどを保持。インデックス削減・性能測定は必要になった段階で行う。
- `screening_result.group_id` はJOINなしでグループ単位の全銘柄結果を抽出・削除するため意図的に保持している。ルールの`group_id`との一致はDB上の複合外部キーでは保証されない。

### 評価項目Registry・パラメータ処理（実装済み）

- `backend/app/screening/metric_registry.py` の `METRICS` が指標コードをキーに `MetricDefinition(label, params_model)` を管理する。定義内でコードを重複保持しない。
- `params.py` のPydanticモデルは指標ごとに異なる。現時点の登録指標:

| metric_code | label | params_model / 条件 |
|---|---|---|
| `operating_margin_streak` | 営業利益率の連続上昇 | `OperatingMarginStreakParams`: `count: int`（1以上） |
| `price_drawdown` | 高値からの株価下落率 | `PriceDrawdownParams`: `lookback`（`1y` / `3y` / `5y`）、`threshold_pct: float`（0〜100） |

- どちらのパラメータ型も `ConfigDict(extra="forbid")` を指定。`ParamsConvert.params_validate(params, metric_code)` はRegistryから型を取得し、`model_validate` で検証する。未対応コードはValueError、検証失敗は `ParamsResponse(result=False, error=...)`。 `params_convert(params, model_type)` は指定型への変換を行い、失敗時はValueError。
- `ScreeningRuleService.create_or_update` は検証結果が成功し、paramsが存在する場合のみ `result.params.model_dump(mode="json")` をJSONBへ保存する（入力時の型変換結果・デフォルト値を反映）。DB取得時のparamsは辞書であり、評価処理で必要な型へ再変換する。

### Repository / Service / API（実装済み範囲）

| 対象 | 現在の実装 |
|---|---|
| Group | 取得・検索・件数、登録／更新、削除、状態更新。名前更新は既存モデルを取得してnameのみ変更 |
| Rule | ID・グループ別取得、登録／更新、削除。新規はID自動採番、更新は既存IDを取得（不存在はValueError）。更新時にgroup_idは変更しない |
| Result | ID・グループ別取得、件数、登録／更新、削除、Repositoryでグループ別削除。Serviceが `f"{rule_id}-{company_code}"` を主キーとして生成。IDは文字列 |
| Schema | `GroupData / GroupList`、`RuleData / RuleDict / NewRule / CreateRule`、`ResultData / ResultList`。ORM変換は `from_attributes=True`、paramsは辞書、points・scoreは整数 |

Group・Resultの書き込みはRepositoryで個別にコミットする。Ruleの一括登録は `ServicesRule.create_rule` がトランザクションを管理する。

Groupの状態更新は `cache_status` に `Running / Complete / Error / None` を代入する。Runningで `cache_started_at` をUTC現在時刻に更新して備考をクリア、Completeで `cached_at` を更新、Errorでは前回完了時刻を維持する。備考は最大300文字。状態更新メソッドは実装済みだが、キャッシュ実行処理からの呼び出し・ルール変更時の無効化は未実装。

| HTTP | Endpoint | 現在の仕様 |
|---|---|---|
| GET | `/screening/group` | keyword（名前部分一致）、page、limit。id降順固定。GroupList（data, total） |
| POST | `/screening/group/merge` | クエリパラメータname（1〜100文字）、id（省略可、指定時1以上）。id省略で新規、既存idで名前更新、不存在は404。現在は新規・更新ともHTTP 201 |
| GET | `/screening/group/{group_id}` | グループ名・キャッシュ状態・日時・備考を取得 |
| DELETE | `/screening/{group_id}` | グループを削除。関連ルールと結果はDBのCASCADE対象。HTTP 204 |
| GET | `/screening/rule/get/{group_id}` | `metric_code` をキーとする `RuleDict`。各値にRegistryのラベルを `metric_name` として付与。未登録時は `{}` |
| POST | `/screening/rule/create/{group_id}` | グループのルールを全件置換。成功時はHTTP 201、検証時のValueErrorはHTTP 422（detailは文字列） |

Routerは `app/main.py` に登録済み。Group一覧のGETのsort_by/sort_orderは受け取るが未使用で、page/limitの範囲検証も未追加。Result Serviceのグループ別取得はRepositoryのデフォルト50件を利用し、ページ指定は未公開。

### ルール一括登録の流れ

`POST /screening/rule/create/7` のリクエスト例。外側の `params` はルールの配列、各要素の `params` は評価条件を表す。

```json
{
  "params": [
    {"group_id": 7, "metric_code": "operating_margin_streak", "points": 10, "params": {"count": 3}},
    {"group_id": 7, "metric_code": "price_drawdown", "points": 5, "params": {"lookback": "1y", "threshold_pct": 30}}
  ]
}
```

1. 全要素の `group_id` がURLと一致し、既存ルールの `id` が未指定またはnullであることを削除前に確認する。
2. 対象グループのルールを削除し、各要素の条件を検証して新規登録する。Rule Repositoryは `merge → flush → refresh` を行う。ルールIDは再採番される。
3. 全件成功時のみServiceが1回コミットする。途中で例外が発生した場合は、リクエスト終了時に `get_db()` がセッションを閉じ、未確定の変更を破棄する。

現状は空配列で全件削除される。同じコードを複数登録すると取得時に辞書の同じキーが上書きされる。どちらを許容するかは未決定。

### 設定画面とデータ取得

- `/screening/group`（ScreeningGroupList）で検索・ページ切替・追加を行う。「追加」は「新しいルール」というグループを先に作成し、詳細へ遷移する。
- `/screening/rule/:groupId`（ScreeningGroup）で名称変更・グループ削除・ルール設定を行う。GroupとRuleの取得後、`key={groupId}` でScreeningRuleを描画する。
- Mantineの `ScreeningFormProvider` で各評価項目の入力を共有する。入力UIはフロント側で明示的に定義し、2項目を一括送信する。未登録時は連続上昇3期、対象期間1年、下落率30%、各0点。型の対応は `RuleParamsMap` で管理する。
- TanStack Queryはグループ追加・名称変更・削除時に `["groupList"]`、ルール保存時に `["rule", groupId]` を無効化する。これは画面の取得データの更新であり、DBの採点結果は更新しない。

### スコア計算・キャッシュの設計方針（未実装）

- `metric_code`に対応する評価条件をPydanticで検証し、`params`は辞書全体を新しい辞書で置換する。SQLAlchemyの通常のJSONBはネストした辞書のインプレース変更を自動検知しないため。
- 各銘柄×各ルールの`score`を保存し、`WHERE group_id = ... GROUP BY company_code`の`SUM(score)`を合計点として降順表示する。
- キャッシュの再計算は、結果を用意した後に**対象グループの古い結果削除＋新規結果登録を同一DBトランザクション**で行う設計案。現状のResult Repositoryは操作ごとにcommitするため、そのまま組み合わせると旧結果削除後の失敗で部分更新が残り得る。運用方法と実装方法は検討中。成功時の状態・完了日時の更新も刷新処理と整合させる。
- ルール追加・変更・削除時はキャッシュを無効状態にして、刷新前の古い結果を最新として表示しない制御が必要。無効化時の`cache_status`の扱い、競合処理、0点の結果登録方針は実装時に整理する。

## 12. 既存機能と将来の責務

- **User Domain:** CRUD、検索、フィルタ、ソート、ページングを維持。ホーム・ユーザー系はMantine版へ切替済み（サンプル機能）。
- **EDINET Legacy:** CSV取得可能書類の棚卸し、日付範囲Refresh、DB保存、CLI Batchを実装済み。2026-09-26以降の主データソースはJ-Quantsへ移行。EDINETのコード・テーブルは維持し、財務解析拡張は行わない方針。
- **Screening:** グループ管理と評価ルール設定は実装済み。指標計算、採点、結果キャッシュ実行、合計点ランキングと結果表示は今後実装。

## 13. 現時点で保留する事項・制約

- ページネーション対応：ユーザーの取得確認により現時点では保留。API仕様で将来分割が発生しない保証を確認したものではない。
- 管理IDの同一秒衝突対策：発生頻度が低いとして意図的に保留。
- 上場廃止銘柄をマスタから除外する仕組み：別途検討。
- 新規起動画面では`fromDate <= toDate`を検証。起動API自体での追加検証、厳密なジョブ排他・中断・復旧、自動状態更新は保留。
- 管理情報のREST GET（一覧・詳細）とDELETEは実装済み。実行中の管理レコード削除も許容する方針。
- J-Quantsキャッシュ機能は実装済み。全銘柄・長期間の稼働性能や障害復旧まで本資料作成時に検証したものではない。

---

ドキュメントの役割: `architecture.md`＝構成・実装方針、`handover_phase.md`＝引継ぎ・直近作業、`project-overview.md`＝目的・進捗・ロードマップ。

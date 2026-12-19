// ==============
// Group
// ==============
export type CacheStatus = "Complete" | "Running" | "Error";

export type GroupRecord = {
  id: number;
  name: string;
  cache_status: CacheStatus | null;
  cache_remarks: string | null;
  cache_started_at: Date | null;
  cached_at: Date | null;
  updated_at: Date | null;
};

export type GroupList = {
  data: GroupRecord[];
  total: number;
};

export type GroupSearchRequest = {
  keyword: string | undefined;
};

// 評価項目コード
export type MetricCode = keyof RuleParamsMap;

// ==============
// Rule
// ==============

// 評価ルール（共通）
export type RuleRecord<K extends MetricCode> = {
  id: number | null;
  group_id: number;
  metric_name: string;
  metric_code: K;
  points: number;
  params: RuleParamsMap[K];
};

// 評価ルール一覧
export type RuleDict = {
  [K in MetricCode]?: RuleRecord<K>;
};

// 評価ルール作成
export type CreateRuleRecord = {
  [K in MetricCode]: {
    group_id: string;
    metric_code: K;
    points: number;
    params: RuleParamsMap[K];
  };
}[MetricCode];

export type CreateRule = {
  params: CreateRuleRecord[];
};

// *****************************
// 評価項目とパラメータの対応
// *****************************
export type RuleParamsMap = {
  operating_margin_streak: {
    count: number;
  };
  price_drawdown: {
    lookback: string;
    threshold_pct: number;
  };
};

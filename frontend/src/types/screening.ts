// Group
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

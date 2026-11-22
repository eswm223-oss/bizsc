import type { GroupRecord, GroupList } from "../types/screening";
import apiClient from "./client";

//***************************** */
// /screening
//***************************** */

// group
export async function getGroup(
  keyword?: string | null,
  sortBy?: string,
  sortOrder?: string,
  page?: number,
  limit?: number,
): Promise<GroupList> {
  const response = await apiClient.get<GroupList>("/screening/group", {
    params: {
      keyword: keyword,
      sort_by: sortBy,
      sort_order: sortOrder,
      page: page,
      limit: limit,
    },
  });
  return response.data;
}

export async function getGroupById(groupId?: number): Promise<GroupRecord> {
  const response = await apiClient.get<GroupRecord>(
    `/screening/group/${groupId}`,
    {},
  );
  return response.data;
}

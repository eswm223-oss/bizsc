import type {
  GroupRecord,
  GroupList,
  RuleDict,
  CreateRule,
} from "../types/screening";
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

export async function getGroupById(groupId?: string): Promise<GroupRecord> {
  const response = await apiClient.get<GroupRecord>(
    `/screening/group/${groupId}`,
    {},
  );
  return response.data;
}

export async function mergeGroup(name: string, groupId?: string) {
  const response = await apiClient.post<GroupRecord>(
    `/screening/group/merge?name=${name}${groupId ? "&id=" + groupId : ""}`,
    {},
  );
  return response.data;
}

export async function deleteGroup(groupId: string) {
  const response = await apiClient.delete(`/screening/${groupId}`, {});
  return response.statusText;
}

// rule
export async function getRules(groupId: string) {
  const response = await apiClient.get<RuleDict>(
    `/screening/rule/get/${groupId}`,
  );
  return response.data;
}

export async function createRules(groupId: string, request: CreateRule) {
  const response = await apiClient.post(
    `/screening/rule/create/${groupId}`,
    request,
  );
  return response.statusText;
}

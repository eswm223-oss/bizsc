import { useQuery } from "@tanstack/react-query";
import React, { useState } from "react";
import {
  Alert,
  Button,
  Card,
  Group,
  LoadingOverlay,
  Pagination,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
  ScrollArea,
  Box,
  Grid,
  Badge,
  Flex,
} from "@mantine/core";
import { useNavigate } from "react-router-dom";
import type {
  CacheStatus,
  GroupRecord,
  GroupSearchRequest,
} from "../../types/screening";
import { getGroup, mergeGroup } from "../../api/screening";
import classes from "../TableScrollArea.module.css";
import { useQueryClient } from "@tanstack/react-query";

const ScreeningGroupList = () => {
  const [searchRequest, setSearchRequest] = useState<GroupSearchRequest>({
    keyword: undefined,
  });
  const navigate = useNavigate();
  const [searchAppliedRequest, setSearchAppliedRequest] =
    useState<GroupSearchRequest>({ keyword: undefined });
  const [sortBy] = useState("id");
  const [sortOrder] = useState("asc");
  const [page, setPage] = useState(1);
  const [limit] = useState(50);
  const [scrolled, setScrolled] = useState(false);
  const queryClient = useQueryClient();

  function formatDateTime(value: string | undefined) {
    if (!value) return "";
    return new Date(value).toLocaleString("ja-JP");
  }

  // ステータス
  function getBadgeColor(status: CacheStatus | null) {
    switch (status) {
      case "Complete":
        return "lime.6";
      case "Running":
        return "cyan.6";
      case "Error":
        return "red.9";
      default:
        return "gray";
    }
  }

  //「検索」ボタン処理
  const handleSearch = (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPage(1);
    setSearchAppliedRequest(searchRequest);
  };

  //「リセット」ボタン処理
  const handleReset = () => {
    const resetRequest = {
      keyword: "",
      date: null,
    };
    setPage(1);
    setSearchRequest(resetRequest);
    setSearchAppliedRequest(resetRequest);
  };

  // ページネーション処理
  const handlePageChange = (nextPage: number) => {
    setPage(nextPage);
  };

  //=========================
  // create
  //=========================
  const cretaGroup = async () => {
    const result = await mergeGroup("新しいルール");
    // groupListのキャッシュを無効
    await queryClient.invalidateQueries({
      queryKey: ["groupList", result.id],
    });
    navigate(`/screening/rule/${result.id}`);
  };

  //=========================
  // fetch
  //=========================
  const {
    data: response,
    isLoading,
    error,
  } = useQuery({
    queryKey: [
      "groupList",
      searchAppliedRequest,
      sortBy,
      sortOrder,
      page,
      limit,
    ],
    queryFn: () => fetchData(),
  });

  // fetch処理
  const fetchData = async () => {
    const result = await getGroup(
      searchAppliedRequest.keyword,
      sortBy,
      sortOrder,
      page,
      limit,
    );
    return result;
  };

  // fetch後アサイン
  const data: GroupRecord[] = response?.data ?? [];
  const total = response?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / limit));

  //=========================
  // リストデータ
  //=========================
  const rows = data.map((row) => (
    <Table.Tr key={row.id}>
      <Table.Td>
        <Text
          c="blue"
          td="underline"
          style={{ cursor: "pointer" }}
          onClick={() => navigate(`/screening/rule/${row.id}`)}
        >
          {row.id}
        </Text>
      </Table.Td>
      <Table.Td>{row.name}</Table.Td>
      <Table.Td>
        <Badge color={getBadgeColor(row.cache_status)}>
          {row.cache_status || "未処理"}
        </Badge>
      </Table.Td>
      <Table.Td>{formatDateTime(row.cached_at?.toString())}</Table.Td>
      <Table.Td>{formatDateTime(row.cache_started_at?.toString())}</Table.Td>
      <Table.Td>{row.cache_remarks}</Table.Td>
      <Table.Td>{formatDateTime(row.updated_at?.toString())}</Table.Td>
    </Table.Tr>
  ));

  //=========================
  // 画面
  //=========================
  return (
    <Stack gap="lg">
      <div>
        <Title order={2}>グループ一覧</Title>
        <Grid>
          <Grid.Col span={6}>
            <Flex justify="flex-start">
              <Text c="dimmed" size="sm" mt={4}>
                {total} 件
              </Text>
            </Flex>
          </Grid.Col>
          <Grid.Col span={6}>
            <Flex justify="flex-end">
              <Button mt={4} onClick={cretaGroup}>
                追加
              </Button>
            </Flex>
          </Grid.Col>
        </Grid>
      </div>

      <Card withBorder padding="md" radius="md">
        <form onSubmit={handleSearch}>
          <Grid>
            <Grid.Col span={{ base: 12, md: 5, lg: 3 }} align="flex-end">
              <TextInput
                label="キーワード"
                placeholder="キーワードで検索"
                value={searchRequest.keyword}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  setSearchRequest((prev) => ({
                    ...prev,
                    keyword: value,
                  }));
                }}
                style={{ flex: "1 1 220px" }}
              />
            </Grid.Col>
            <Grid.Col span={{ base: 12, md: 5, lg: 3 }} align="flex-end">
              <Group justify="left">
                <Button type="submit">検索</Button>
                <Button onClick={handleReset} variant="light">
                  リセット
                </Button>
              </Group>
            </Grid.Col>
          </Grid>
        </form>
      </Card>

      {error && (
        <Alert color="red" title="エラー">
          {error.message}
        </Alert>
      )}

      <Card withBorder padding={0} radius="md" pos="relative">
        <LoadingOverlay visible={isLoading} />

        <ScrollArea
          h={700}
          onScrollPositionChange={({ y }) => setScrolled(y !== 0)}
        >
          <Box w={1800}>
            <Table striped highlightOnHover verticalSpacing="sm">
              <Table.Thead
                className={`${classes.header} ${scrolled ? classes.scrolled : ""}`}
              >
                <Table.Tr>
                  <Table.Th>ID</Table.Th>
                  <Table.Th>名前</Table.Th>
                  <Table.Th>キャッシュ状況</Table.Th>
                  <Table.Th>キャッシュ日</Table.Th>
                  <Table.Th>キャッシュ開始日</Table.Th>
                  <Table.Th>備考</Table.Th>
                  <Table.Th>DB更新日時</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>{rows}</Table.Tbody>
            </Table>
          </Box>
        </ScrollArea>
      </Card>

      <Group justify="center">
        <Pagination
          total={totalPages}
          value={page}
          onChange={handlePageChange}
        />
      </Group>
    </Stack>
  );
};

export default ScreeningGroupList;

import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router-dom";
import {
  deleteGroup,
  getGroupById,
  getRules,
  mergeGroup,
} from "../../api/screening";
import {
  Loader,
  Text,
  Title,
  Stack,
  Card,
  Badge,
  Grid,
  Box,
  Flex,
  Button,
  Modal,
  TextInput,
  Space,
} from "@mantine/core";
import ScreeningRule from "./ScreeningRule";
import type { CacheStatus } from "../../types/screening";
import { notifications } from "@mantine/notifications";
import { useNavigate } from "react-router-dom";
import { IconEdit } from "@tabler/icons-react";
import { useDisclosure } from "@mantine/hooks";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";

export default function ScreeningGroup() {
  const { groupId } = useParams();
  const [groupName, setGroupName] = useState("");
  const [prevGroupName, setPrevGroupName] = useState<string | undefined>(
    undefined,
  );
  const queryClient = useQueryClient();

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
  function formatDateTime(value: string | undefined) {
    if (!value) return "";
    return new Date(value).toLocaleString("ja-JP");
  }
  const navigate = useNavigate();
  const [opened, { open, close }] = useDisclosure(false);
  const [openedDelete, { open: openDelete, close: closeDelete }] =
    useDisclosure(false);

  //=========================
  // delete
  //=========================
  const deleteHandle = async () => {
    if (!groupId) return;
    try {
      await deleteGroup(groupId);
      notifications.show({
        title: "削除完了",
        message: "データを削除しました。",
        color: "green",
        autoClose: 3000,
      });
      // groupListのキャッシュを無効
      await queryClient.invalidateQueries({
        queryKey: ["groupList", groupId],
      });
      navigate("/screening/group");
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "不明なエラーが発生しました";
      notifications.show({
        title: "削除エラー",
        message: errorMessage,
        color: "red",
        autoClose: 5000,
      });
    }
  };
  //=========================
  // fetch
  //=========================
  const {
    data: ruleData,
    isLoading: isRuleLoading,
    error: ruleError,
  } = useQuery({
    queryKey: ["rule", groupId],
    queryFn: () => getRules(groupId!),
    enabled: !!groupId,
  });

  const {
    data: groupData,
    isLoading: isGroupLoading,
    error: groupError,
    refetch,
  } = useQuery({
    queryKey: ["group", groupId],
    queryFn: () => getGroupById(groupId!),
    enabled: !!groupId,
  });

  if (groupData?.name !== undefined && groupData.name !== prevGroupName) {
    setPrevGroupName(groupData.name);
    setGroupName(groupData.name);
  }

  //=========================
  // merge
  //=========================
  const mergeHandel = async () => {
    if (!groupName) return;
    try {
      await mergeGroup(groupName, groupId);
      notifications.show({
        title: "登録完了",
        message: "データを更新しました。",
        color: "green",
        autoClose: 3000,
      });
      close();
      refetch();
      await queryClient.invalidateQueries({
        queryKey: ["groupList", groupId],
      });
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "不明なエラーが発生しました";
      notifications.show({
        title: "登録エラー",
        message: errorMessage,
        color: "red",
        autoClose: 5000,
      });
    }
  };

  if (isRuleLoading || isGroupLoading) return <Loader />;
  if (ruleError || groupError) return <Text>取得エラー</Text>;
  if (!ruleData || !groupData) return null;

  return (
    <>
      <Stack gap="lg">
        <Title order={2} onClick={open}>
          {groupData.name} <IconEdit size={16} stroke={1} />
        </Title>
        <Card withBorder padding="lg" radius="md">
          <Box>
            <Grid gap="sm">
              <Grid.Col span={2}>
                <Stack>
                  <Text size="sm" c="dimmed">
                    キャッシュ状況
                  </Text>
                  <Badge color={getBadgeColor(groupData.cache_status)}>
                    {groupData.cache_status || "未処理"}
                  </Badge>
                </Stack>
              </Grid.Col>
              <Grid.Col span={2}>
                <Stack>
                  <Text size="sm" c="dimmed">
                    キャッシュ日
                  </Text>
                  <Text>{formatDateTime(groupData.cached_at?.toString())}</Text>
                </Stack>
              </Grid.Col>
              <Grid.Col span={2}>
                <Stack>
                  <Text size="sm" c="dimmed">
                    キャッシュ開始日
                  </Text>
                  <Text>
                    {formatDateTime(groupData.cache_started_at?.toString())}
                  </Text>
                </Stack>
              </Grid.Col>
              <Grid.Col span={2}>
                <Stack>
                  <Text size="sm" c="dimmed">
                    DB更新日時
                  </Text>
                  <Text>
                    {formatDateTime(groupData.updated_at?.toString())}
                  </Text>
                </Stack>
              </Grid.Col>
              <Grid.Col span={4}>
                <Stack>
                  <Text size="sm" c="dimmed">
                    備考
                  </Text>
                  <Text>{groupData.cache_remarks}</Text>
                </Stack>
              </Grid.Col>
            </Grid>
          </Box>
          <Box
            mt={8}
            pt={8}
            style={{ borderTop: "1px solid var(--paper-border-color)" }}
          >
            <Flex justify="flex-end">
              <Button mt={4} mx={4} onClick={() => {}}>
                キャッシュ開始
              </Button>
              <Button mt={4} mx={4} color="red" onClick={openDelete}>
                削除
              </Button>
            </Flex>
          </Box>
        </Card>

        <ScreeningRule key={groupId} groupId={groupId} data={ruleData} />
      </Stack>
      <Modal opened={opened} onClose={close} centered>
        <Stack gap="lg">
          <Box>
            <TextInput
              label="グループ名"
              value={groupName}
              onChange={(event) => {
                const value = event.currentTarget.value;
                setGroupName(value);
              }}
            />
          </Box>
          <Box>
            <Flex justify="flex-end">
              <Button onClick={mergeHandel}>登録</Button>
            </Flex>
          </Box>
        </Stack>
      </Modal>

      <Modal opened={openedDelete} onClose={closeDelete} centered>
        <Stack gap="lg">
          <Box>
            <Flex justify="center">
              <Text>ルールを削除しますか？</Text>
            </Flex>
          </Box>
          <Space h="xs" />
          <Box>
            <Flex justify="center">
              <Button onClick={deleteHandle} color={"red"}>
                OK
              </Button>
            </Flex>
          </Box>
        </Stack>
      </Modal>
    </>
  );
}

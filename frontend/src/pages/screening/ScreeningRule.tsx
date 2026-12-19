import type {
  CreateRule,
  RuleDict,
  CreateRuleRecord,
  MetricCode,
} from "../../types/screening";
import { createRules } from "../../api/screening";
import { notifications } from "@mantine/notifications";
import { Stack, Box, SimpleGrid, Button } from "@mantine/core";
import { OperatingMarginStreakForm } from "../../components/Form/OperatingMarginStreakForm";
import {
  ScreeningFormProvider,
  useScreeningForm,
} from "../../formContext/screening";
import type { ScreeningFormValues } from "../../types/screeningForm";
import { PriceDrawdownForm } from "../../components/Form/PriceDrawdownForm";
import { useQueryClient } from "@tanstack/react-query";

type Props = {
  groupId: string | undefined;
  data: RuleDict;
};

export default function ScreeningRule({ groupId, data }: Props) {
  const queryClient = useQueryClient();
  //=========================
  // create
  //=========================
  // 登録処理
  const handleSubmit = async (values: ScreeningFormValues) => {
    if (!groupId) return;

    const params: CreateRule = {
      params: [],
    };

    for (const key of Object.keys(values) as MetricCode[]) {
      const record = {
        group_id: groupId,
        metric_code: key,
        points: values[key].points,
        params: values[key].params,
      } as CreateRuleRecord;
      params.params.push(record);
    }

    // API登録処理
    try {
      await createRules(groupId, params);
      notifications.show({
        title: "登録完了",
        message: "データを更新しました。",
        color: "green",
        autoClose: 3000,
      });
      await queryClient.invalidateQueries({
        queryKey: ["rule", groupId],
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

  //=========================
  // form
  //=========================

  const form = useScreeningForm({
    mode: "controlled",

    initialValues: {
      operating_margin_streak: {
        points: data.operating_margin_streak?.points ?? 0,
        params: {
          count: data.operating_margin_streak?.params?.count ?? 3,
        },
      },
      price_drawdown: {
        points: data.price_drawdown?.points ?? 0,
        params: {
          lookback: data.price_drawdown?.params?.lookback ?? "1y",
          threshold_pct: data.price_drawdown?.params?.threshold_pct ?? 30,
        },
      },
    },
  });

  //=========================
  // 画面
  //=========================

  return (
    <ScreeningFormProvider form={form}>
      <form onSubmit={form.onSubmit(handleSubmit)}>
        <Stack>
          <Box>
            <SimpleGrid cols={5}>
              {/* Form */}
              <OperatingMarginStreakForm />
              <PriceDrawdownForm />
            </SimpleGrid>
          </Box>

          <Button w={150} type="submit">
            一括登録
          </Button>
        </Stack>
      </form>
    </ScreeningFormProvider>
  );
}

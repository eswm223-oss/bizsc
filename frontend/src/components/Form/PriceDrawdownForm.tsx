import { Card, Stack, NumberInput, Select } from "@mantine/core";
import { useScreeningFormContext } from "../../formContext/screening";

export function PriceDrawdownForm() {
  const form = useScreeningFormContext();

  return (
    <Card withBorder shadow="sm" padding="lg">
      <Stack>
        高値からの株価下落率
        <Select
          label="対象期間"
          data={[
            { value: "1y", label: "1年" },
            { value: "3y", label: "3年" },
            { value: "5y", label: "5年" },
          ]}
          {...form.getInputProps("price_drawdown.params.lookback")}
        />
        <NumberInput
          label="下落率（%）"
          min={0}
          max={100}
          {...form.getInputProps("price_drawdown.params.threshold_pct")}
        />
        <NumberInput
          label="加算点数"
          allowDecimal={false}
          {...form.getInputProps("price_drawdown.points")}
        />
      </Stack>
    </Card>
  );
}
